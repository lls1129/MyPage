"use client";

// The 3D part of /explore: three.js + react-three-fiber. Loaded as its own
// chunk (next/dynamic, no SSR) so the page shell, pin list and controls
// render and respond before ~1 MB of 3D code has downloaded and parsed.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls, Stars } from "@react-three/drei";
import * as THREE from "three";
import type { Pin, PinBody } from "@/lib/supabase/pins";
import type { PinDisplayMode } from "@/lib/supabase/settings";
import { optimizedSrc } from "@/lib/image-url";
import { positionOf } from "@/lib/pin-position";
import { TYPE_COLORS, TYPE_GLYPHS } from "./pin-style";
import { SURFACES } from "./surfaces";

export type GlobePin = { pin: Pin; selected: boolean; isDraft: boolean; thumbUrl: string | null };

export type GlobeProps = {
  body: PinBody;
  onBodyClick: (point: [number, number, number]) => void;
  pins: GlobePin[];
  display: PinDisplayMode;
  /** Null: pins can't be tapped now, the ground below them can. */
  onSelectPin: ((id: string) => void) | null;
  /** Panel floated over the selected pin (popup mode). */
  popup: { pin: Pin; content: ReactNode } | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  controlsRef: React.MutableRefObject<any>;
  autoRotate: boolean;
  dragSpeed: number;
  focusPin: Pin | null;
};

export default function GlobeScene({
  body,
  onBodyClick,
  pins,
  display,
  onSelectPin,
  popup,
  controlsRef,
  autoRotate,
  dragSpeed,
  focusPin,
}: GlobeProps) {
  return (
    <Canvas
      flat
      camera={{ position: [0, 0, 2.8], fov: 45 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
    >
      {/* `flat` disables R3F's ACES Filmic tone mapping which crushes
          brightness for our LDR textures. Light intensities here are tuned
          for Three's modern physically-correct defaults. */}
      <ambientLight intensity={1.0} />
      <directionalLight position={[5, 2, 5]} intensity={3.0} />
      <Stars radius={50} depth={20} count={1500} factor={3} saturation={0} fade speed={0.5} />
      <BodySphere body="earth" visible={body === "earth"} onSurfaceClick={onBodyClick} />
      <BodySphere body="moon" visible={body === "moon"} onSurfaceClick={onBodyClick} />
      {pins.map(({ pin, selected, isDraft, thumbUrl }) =>
        display === "card" ? (
          <PinCard
            key={pin.id}
            pin={pin}
            selected={selected}
            isDraft={isDraft}
            photoThumbUrl={thumbUrl}
            onClick={() => onSelectPin?.(pin.id)}
          />
        ) : (
          <PinMesh
            key={pin.id}
            pin={pin}
            selected={selected}
            isDraft={isDraft}
            onClick={onSelectPin ? () => onSelectPin(pin.id) : undefined}
          />
        )
      )}
      {popup ? <PinPopupAnchor pin={popup.pin}>{popup.content}</PinPopupAnchor> : null}
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={1.3}
        maxDistance={8}
        autoRotate={autoRotate}
        autoRotateSpeed={0.35}
        rotateSpeed={dragSpeed}
        zoomSpeed={0.7}
      />
      <DragSpeedDriver controlsRef={controlsRef} baseSpeed={dragSpeed} />
      {focusPin ? <FocusPinOnce key={positionOf(focusPin).join()} pin={focusPin} controlsRef={controlsRef} /> : null}
    </Canvas>
  );
}

async function loadTexture(src: string): Promise<THREE.Texture> {
  const image = new Image();
  image.src = src;
  await image.decode(); // off the main thread, so the page doesn't stutter
  const texture = new THREE.Texture(image);
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** What a body looks like: its small built-in map at first, then the real
 *  one. That is fetched when the body is first shown, and tried a few times
 *  because a phone's connection comes and goes. */
function useSurface(body: PinBody, visible: boolean): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [complete, setComplete] = useState(false);
  useEffect(() => {
    if (!visible || complete) return;
    let stopped = false;
    (async () => {
      const small = await loadTexture(SURFACES[body].small);
      if (stopped) return;
      setTexture(small);
      for (const seconds of [0, 5, 30]) {
        await new Promise((r) => setTimeout(r, seconds * 1000));
        if (stopped) return;
        const full = await loadTexture(SURFACES[body].full).catch(() => null);
        if (stopped) return;
        if (full) {
          setTexture(full);
          setComplete(true);
          return;
        }
      }
    })();
    return () => {
      stopped = true;
    };
  }, [body, visible, complete]);
  return texture;
}

function BodySphere({
  body,
  visible,
  onSurfaceClick,
}: {
  body: PinBody;
  visible: boolean;
  onSurfaceClick: (point: [number, number, number]) => void;
}) {
  const texture = useSurface(body, visible);
  if (!texture) return null;
  return (
    <mesh
      visible={visible}
      onClick={(e) => {
        if (!visible) return;
        e.stopPropagation();
        onSurfaceClick([e.point.x, e.point.y, e.point.z]);
      }}
    >
      <sphereGeometry args={[1, 96, 96]} />
      <meshPhongMaterial map={texture} shininess={6} specular={"#222233"} />
    </mesh>
  );
}

// Distance at which a pin renders at "natural" size. Past this (zoomed out),
// dots/cards get smaller naturally (perspective for dots, computed for cards).
// Closer than this (zoomed in), we shrink the mesh / clamp the card scale so
// apparent size is capped — matters when two pins are close to each other.
const REF_DISTANCE = 2.5;
const SCALE_FLOOR = 0.5;

function PinMesh({
  pin,
  selected,
  isDraft,
  onClick,
}: {
  pin: Pin;
  selected: boolean;
  isDraft: boolean;
  onClick?: () => void;
}) {
  const pos = useMemo(
    () =>
      new THREE.Vector3(pin.position_x, pin.position_y, pin.position_z)
        .normalize()
        .multiplyScalar(1.015)
        .toArray() as [number, number, number],
    [pin.position_x, pin.position_y, pin.position_z]
  );
  const meshRef = useRef<THREE.Mesh>(null);
  const baseScale = selected ? 1.7 : 1;

  useFrame(({ camera }) => {
    if (!meshRef.current) return;
    const dist = camera.position.distanceTo(meshRef.current.position);
    // distScale = min(1, dist/REF) means: at far zoom no change, at close zoom
    // shrink mesh proportionally so apparent screen size stops growing.
    const distScale = Math.max(SCALE_FLOOR, Math.min(1, dist / REF_DISTANCE));
    meshRef.current.scale.setScalar(baseScale * distScale);
  });

  return (
    <mesh
      ref={meshRef}
      position={pos}
      onClick={
        onClick &&
        ((e) => {
          e.stopPropagation();
          onClick();
        })
      }
    >
      <sphereGeometry args={[0.025, 16, 16]} />
      <meshBasicMaterial
        color={TYPE_COLORS[pin.type]}
        transparent={isDraft}
        opacity={isDraft ? 0.45 : 1}
      />
    </mesh>
  );
}

function DragSpeedDriver({
  controlsRef,
  baseSpeed,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  controlsRef: React.MutableRefObject<any>;
  baseSpeed: number;
}) {
  // Each frame: rotateSpeed = baseSpeed × (camera_distance / REF_DISTANCE),
  // capped at 1× the base. So at far zoom the slider's value is what you get;
  // at close zoom rotation slows proportionally so a small drag isn't a 90°
  // sweep across the screen.
  useFrame(({ camera }) => {
    if (!controlsRef.current) return;
    const dist = camera.position.length();
    const compensation = Math.min(1, dist / REF_DISTANCE);
    controlsRef.current.rotateSpeed = baseSpeed * compensation;
  });
  return null;
}

function PinCard({
  pin,
  selected,
  isDraft,
  photoThumbUrl,
  onClick,
}: {
  pin: Pin;
  selected: boolean;
  isDraft: boolean;
  photoThumbUrl: string | null;
  onClick: () => void;
}) {
  // Lift the card well clear of the sphere so it's not visually swallowed
  // by the surface or hidden behind it through the texture.
  const dir = useMemo(
    () =>
      new THREE.Vector3(
        pin.position_x,
        pin.position_y,
        pin.position_z
      ).normalize(),
    [pin.position_x, pin.position_y, pin.position_z]
  );
  const pos = useMemo(
    () => dir.clone().multiplyScalar(1.08).toArray() as [number, number, number],
    [dir]
  );
  const borderColor = TYPE_COLORS[pin.type];
  const ring = selected ? `0 0 0 2px ${borderColor}55` : "none";

  // Front/back fade + camera-distance-clamped scale. Done in useFrame so the
  // wrapper div tracks the camera each frame; the inner button keeps its
  // hover transform via Tailwind, which composes naturally with the wrapper
  // scale (parent · child).
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useFrame(({ camera }) => {
    if (!buttonRef.current || !wrapperRef.current) return;
    const camDir = camera.position.clone().normalize();
    const dot = dir.dot(camDir);
    const front = dot > 0.1;
    buttonRef.current.style.opacity = front ? "1" : "0.3";
    buttonRef.current.style.filter = front
      ? "saturate(1)"
      : "saturate(0.5) blur(0.3px)";

    const dist = camera.position.distanceTo(new THREE.Vector3(...pos));
    // Variable scale capped at MAX so very-close zoom doesn't make the card
    // huge (which is bad UX when two pins are nearby).
    const MAX = 1.3;
    const raw = REF_DISTANCE / dist;
    const scale = Math.max(SCALE_FLOOR, Math.min(MAX, raw));
    wrapperRef.current.style.transform = `scale(${scale.toFixed(3)})`;
  });

  return (
    <Html position={pos} center zIndexRange={[20, 0]}>
      <div
        ref={wrapperRef}
        style={{ transformOrigin: "center", willChange: "transform" }}
      >
        <button
          ref={buttonRef}
          type="button"
          onClick={onClick}
          title={pin.note || `${pin.type} pin`}
          style={{
            borderColor,
            boxShadow: ring,
            opacity: isDraft ? 0.65 : 1,
          }}
          className="block w-6 h-6 sm:w-8 sm:h-8 rounded-md border-[1.5px] overflow-hidden bg-cream hover:scale-110 transition-transform shadow-soft cursor-pointer"
        >
        {photoThumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={optimizedSrc(photoThumbUrl, 128)}
            alt=""
            className="w-full h-full object-cover"
          />
        ) : pin.note ? (
          <div className="w-full h-full flex items-center justify-center p-0.5 text-[7px] leading-[1.05] font-semibold text-ink overflow-hidden text-center break-words">
            {pin.note.slice(0, 16)}
          </div>
        ) : (
          <div
            className="w-full h-full flex items-center justify-center text-sm font-bold"
            style={{ color: borderColor }}
          >
            {TYPE_GLYPHS[pin.type]}
          </div>
        )}
      </button>
      </div>
    </Html>
  );
}

function PinPopupAnchor({
  pin,
  children,
}: {
  pin: Pin;
  children: React.ReactNode;
}) {
  // Anchor point is the pin position lifted slightly off the sphere so the
  // popup floats above the marker.
  const pos = new THREE.Vector3(pin.position_x, pin.position_y, pin.position_z)
    .normalize()
    .multiplyScalar(1.05)
    .toArray() as [number, number, number];
  return (
    <Html
      position={pos}
      center
      zIndexRange={[100, 0]}
      // No distanceFactor → popup stays at a constant screen size regardless
      // of zoom. That's the closest "max size cap" we get without writing a
      // useFrame loop to clamp scale.
      style={{ pointerEvents: "auto" }}
    >
      <div className="w-[280px] max-w-[80vw]">{children}</div>
    </Html>
  );
}

// Deep-link helper: on first frame, swing the camera so the linked pin
// faces the viewer (same distance), instead of possibly sitting on the
// far side of the globe.
function FocusPinOnce({
  pin,
  controlsRef,
}: {
  pin: Pin | null;
  controlsRef: React.RefObject<unknown>;
}) {
  const done = useRef(false);
  useFrame(({ camera }) => {
    if (done.current || !pin) return;
    done.current = true;
    const dir = new THREE.Vector3(pin.position_x, pin.position_y, pin.position_z).normalize();
    const dist = camera.position.length() || 2.8;
    camera.position.copy(dir.multiplyScalar(dist));
    camera.lookAt(0, 0, 0);
    const c = controlsRef.current as { update?: () => void } | null;
    c?.update?.();
  });
  return null;
}
