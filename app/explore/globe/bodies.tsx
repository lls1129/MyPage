import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { DARK, DUST, EVEN, FILTER, Fading, SEA, approach, useSharper } from "./pictures";
import { BALL, CLOUDS, EARTH, GLOW, MOON } from "./shaders";
import { MAPS, SURFACES, tilePicture } from "../surfaces";

/** What lights everything: shared by all shaders, kept up to date by the scene. */
export type Light = { sun: { value: THREE.Vector3 }; real: { value: number } };

export type BodyProps = {
  light: Light;
  /** Whether its pictures are needed (now or before). */
  wanted: boolean;
  /** Whether this screen shows more than the middle-sized pictures have. */
  sharp: boolean;
  /** Closer than this, the sharpest pictures are worth it. */
  close: number;
  /** How far away the camera is. */
  distance: { current: number };
};

const nothing = () => null;

/** An exact, invisible ball for taps: a tap on it says where. */
export function Touch({ onTap }: { onTap: (point: [number, number, number]) => void }) {
  const mesh = useRef<THREE.Mesh>(null);
  useEffect(() => {
    const ball = new THREE.Sphere(new THREE.Vector3(), 1);
    const point = new THREE.Vector3();
    const object = mesh.current!;
    object.raycast = (raycaster, hits) => {
      if (raycaster.ray.intersectSphere(ball, point)) {
        hits.push({ distance: raycaster.ray.origin.distanceTo(point), point: point.clone(), object });
      }
    };
  }, []);
  return (
    <mesh
      ref={mesh}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        onTap([e.point.x, e.point.y, e.point.z]);
      }}
    >
      <bufferGeometry />
      <meshBasicMaterial visible={false} />
    </mesh>
  );
}

// The Earth is made of eight pieces, so that each can get a sharper picture
// of its own when somebody looks at it from close by.
const PIECES = [0, 1, 2, 3].flatMap((column) => [0, 1].map((row) => ({ column, row })));

export function Earth({ light, wanted, sharp, close, distance }: BodyProps) {
  const [small, middle, large] = SURFACES.earth;
  const ground = useSharper(sharp ? [small, middle, large] : [small, middle], "picture", wanted);
  const night = useSharper(sharp ? [MAPS.night, MAPS.nightLarge] : [MAPS.night], "values", wanted);
  const clouds = useSharper(sharp ? [MAPS.clouds, MAPS.cloudsLarge] : [MAPS.clouds], "values", wanted);

  const shared = useMemo(() => {
    const fading = new Fading(SEA);
    return {
      fading,
      before: fading.before,
      now: fading.now,
      fade: fading.fade,
      night: { value: DARK as THREE.Texture },
      nightAmount: { value: 0 },
      clouds: { value: DARK as THREE.Texture },
      cloudAmount: { value: 0 },
      cloudShift: { value: 0 },
      near: { value: 0 },
    };
  }, []);
  useEffect(() => {
    if (ground) shared.fading.show(ground);
  }, [ground, shared]);
  useEffect(() => {
    if (night) shared.night.value = night;
    if (clouds) shared.clouds.value = clouds;
  }, [night, clouds, shared]);

  useFrame((_, seconds) => {
    const step = Math.min(seconds, 0.2);
    shared.fading.step(step);
    shared.cloudShift.value = (shared.cloudShift.value + step * 0.00012) % 1;
    approach(shared.nightAmount, night ? 1 : 0, step);
    // Up close the clouds make way for what is below them.
    shared.near.value = 1 - THREE.MathUtils.smoothstep(distance.current, 1.45, Math.max(2, close));
    approach(shared.cloudAmount, clouds ? 0.82 - 0.72 * shared.near.value : 0, step);
  });

  const cloudUniforms = useMemo(
    () => ({ clouds: shared.clouds, cloudAmount: shared.cloudAmount, cloudShift: shared.cloudShift, ...light }),
    [shared, light]
  );
  if (!wanted) return null;
  return (
    <>
      {PIECES.map((piece) => (
        <Piece key={`${piece.column}${piece.row}`} {...piece} shared={shared} light={light} close={close} distance={distance} />
      ))}
      <mesh raycast={nothing} renderOrder={2}>
        <sphereGeometry args={[1.006, 96, 64]} />
        <shaderMaterial args={[{ uniforms: cloudUniforms, vertexShader: BALL, fragmentShader: CLOUDS }]} transparent depthWrite={false} />
      </mesh>
    </>
  );
}

function Piece({
  column,
  row,
  shared,
  light,
  close,
  distance,
}: {
  column: number;
  row: number;
  shared: Record<"before" | "now" | "fade" | "night" | "nightAmount" | "clouds" | "cloudAmount" | "cloudShift" | "near", { value: unknown }>;
  light: Light;
  close: number;
  distance: { current: number };
}) {
  const uniforms = useMemo(() => {
    const { before, now, fade, night, nightAmount, clouds, cloudAmount, cloudShift, near } = shared;
    return {
      before, now, fade, night, nightAmount, clouds, cloudAmount, cloudShift, near,
      ...light,
      tile: { value: DARK as THREE.Texture },
      tileAmount: { value: 0 },
      part: { value: new THREE.Vector4(column / 4, (1 - row) / 2, 1 / 4, 1 / 2) },
    };
  }, [shared, light, column, row]);
  const middle = useMemo(() => {
    const [lat, lon] = [45 - row * 90, -135 + column * 90].map((d) => (d * Math.PI) / 180);
    return new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
  }, [column, row]);

  // Its own picture, once somebody has looked at it from close by for a moment.
  const looked = useRef(0);
  const loading = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (uniforms.tile.value !== DARK) uniforms.tile.value.dispose();
    };
  }, [uniforms]);
  useFrame(({ camera }, seconds) => {
    const inView = distance.current < close && middle.angleTo(camera.position) < 0.95;
    looked.current = inView ? looked.current + seconds : 0;
    if (looked.current > 0.35 && !loading.current) {
      loading.current = true;
      const image = new Image();
      image.src = tilePicture(column, row);
      image.decode().then(
        () => {
          if (!mounted.current) return;
          const texture = new THREE.Texture(image);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = FILTER.finest;
          texture.needsUpdate = true;
          uniforms.tile.value = texture;
        },
        () => (loading.current = false) // tried again the next time
      );
    }
    if (uniforms.tile.value !== DARK) approach(uniforms.tileAmount, distance.current < close + 0.2 ? 1 : 0, Math.min(seconds, 0.2));
  });

  return (
    <mesh raycast={nothing}>
      <sphereGeometry args={[1, 32, 48, (column * Math.PI) / 2, Math.PI / 2, (row * Math.PI) / 2, Math.PI / 2]} />
      <shaderMaterial args={[{ uniforms, vertexShader: BALL, fragmentShader: EARTH }]} />
    </mesh>
  );
}

export function Moon({ light, wanted, sharp }: BodyProps) {
  const [small, middle, large] = SURFACES.moon;
  const ground = useSharper(sharp ? [small, middle, large] : [small, middle], "picture", wanted);
  const relief = useSharper([MAPS.relief], "values", wanted);
  const uniforms = useMemo(() => {
    const fading = new Fading(DUST);
    return { fading, all: { before: fading.before, now: fading.now, fade: fading.fade, relief: { value: EVEN as THREE.Texture }, reliefAmount: { value: 0 }, ...light } };
  }, [light]);
  useEffect(() => {
    if (ground) uniforms.fading.show(ground);
  }, [ground, uniforms]);
  useEffect(() => {
    if (relief) uniforms.all.relief.value = relief;
  }, [relief, uniforms]);
  useFrame((_, seconds) => {
    uniforms.fading.step(Math.min(seconds, 0.2));
    approach(uniforms.all.reliefAmount, relief ? 0.8 : 0, Math.min(seconds, 0.2));
  });
  if (!wanted) return null;
  return (
    <mesh raycast={nothing}>
      <sphereGeometry args={[1, 128, 96]} />
      <shaderMaterial args={[{ uniforms: uniforms.all, vertexShader: BALL, fragmentShader: MOON }]} />
    </mesh>
  );
}

/** The shine around a globe. */
export function Glow({ light, moon = false, strength = 1 }: { light: Light; moon?: boolean; strength?: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(
    () => ({ ...light, moon: { value: moon ? 1 : 0 }, strength: { value: strength }, centre: { value: new THREE.Vector3() }, size: { value: 1 } }),
    [light, moon, strength]
  );
  useFrame(() => {
    if (!mesh.current) return;
    mesh.current.getWorldPosition(uniforms.centre.value);
    uniforms.size.value = mesh.current.getWorldScale(SCALE).x;
  });
  return (
    <mesh ref={mesh} raycast={nothing} renderOrder={3}>
      <sphereGeometry args={[1.36, 48, 32]} />
      <shaderMaterial
        args={[{ uniforms, vertexShader: BALL, fragmentShader: GLOW }]}
        side={THREE.BackSide}
        blending={THREE.AdditiveBlending}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
const SCALE = new THREE.Vector3();
