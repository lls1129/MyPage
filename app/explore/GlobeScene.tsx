"use client";

// The 3D part of /explore: three.js + react-three-fiber. Loaded as its own
// chunk (next/dynamic, no SSR) so the page shell, pin list and controls
// render and respond before the 3D code has downloaded and parsed.
//
// The picture itself is in globe/ (bodies, Sky, shaders). Pins, windows and
// buttons are ordinary page elements above it; globe/stage.ts keeps them on
// their spots.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Pin, PinBody } from "@/lib/supabase/pins";
import type { PinDisplayMode } from "@/lib/supabase/settings";
import { sunOverEarth, sunOverMoon } from "@/lib/astronomy/overhead";
import { latLonOf, pinPositionAt, positionOf, type PinPosition } from "@/lib/pin-position";
import { Borders } from "./globe/Borders";
import { Earth, Glow, Moon, Touch, type Light } from "./globe/bodies";
import { Names, loadNames } from "./globe/names";
import { approach } from "./globe/pictures";
import { Beside, Pins } from "./globe/pins";
import { Rig } from "./globe/Rig";
import { Companion, Sky, starsOver, toward } from "./globe/Sky";
import { Stage } from "./globe/stage";
import { VIEW_ANGLE, ease, focal, middleOf, unit } from "./globe/view";
import { Icon } from "../components/Icon";

export type GlobePin = { pin: Pin; selected: boolean; isDraft: boolean; thumbUrl: string | null };

export type GlobeProps = {
  body: PinBody;
  onBodyClick: (point: [number, number, number]) => void;
  pins: GlobePin[];
  display: PinDisplayMode;
  /** Null: pins can't be tapped now, the ground below them can. */
  onSelectPin: ((id: string | null) => void) | null;
  /** Panel floated over the selected pin (popup mode). */
  popup: { pin: Pin; content: ReactNode } | null;
  autoRotate: boolean;
  dragSpeed: number;
  focusPin: Pin | null;
};

/** Where to look at first: the Earth where the pins are, the Moon as we know it. */
function homeOf(body: PinBody, pins: GlobePin[]): PinPosition {
  if (body === "moon") return pinPositionAt(4, 0);
  const spots = pins.filter((p) => p.pin.body === body && !p.isDraft).map((p) => unit(positionOf(p.pin)));
  if (!spots.length) return pinPositionAt(22, -40);
  const { lat, lon } = latLonOf(middleOf(spots));
  return pinPositionAt(Math.max(-30, Math.min(35, lat)), lon);
}

export default function GlobeScene({ body, onBodyClick, pins, display, onSelectPin, popup, autoRotate, dragSpeed, focusPin }: GlobeProps) {
  const [stage] = useState(() => new Stage());
  const box = useRef<HTMLDivElement>(null);
  const [gap, setGap] = useState(0);
  const [start] = useState(() => homeOf(body, pins));
  const calm = useCalm();
  const onScreen = useOnScreen(box);
  const [daylight, setDaylight] = useDaylight();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [dpr, setDpr] = useState<number | [number, number]>([1, 2]);
  const above = useRef<HTMLDivElement>(null);
  useEffect(() => zoomThrough(above.current!, stage), [stage, body]);
  useEffect(() => {
    stage.calm = calm;
    stage.onGap = setGap;
  }, [stage, calm]);

  // A pin that was chosen comes to the front, high enough for its window.
  const chosen = pins.find((p) => p.selected);
  const target = chosen ? positionOf(chosen.pin).join() : "";
  const popupRoom = () => stage.sizeOf("popup") + 16;
  useEffect(() => {
    if (chosen) stage.flyTo(positionOf(chosen.pin), { room: popup ? popupRoom() : 0, ifNeeded: chosen.isDraft });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, chosen?.pin.id, target]);
  const focus = focusPin ? positionOf(focusPin).join() : "";
  const first = useRef(true);
  useEffect(() => {
    if (focusPin) stage.flyTo(positionOf(focusPin), { room: popup ? popupRoom() : 0, nearer: first.current ? 0.8 : 1 });
    first.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, focus]);

  const shown = useRef(body);
  useEffect(() => {
    if (shown.current === body) return;
    shown.current = body;
    if (!chosen) stage.flyTo(homeOf(body, pins), { whole: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, body]);

  return (
    <div
      ref={box}
      // (A button that is clicked doesn't take the keyboard in Safari. This does.)
      tabIndex={-1}
      className="absolute inset-0"
      onKeyDown={(e) => {
        if (e.key === "Escape" && openGroup) {
          setOpenGroup(null);
          e.nativeEvent.stopImmediatePropagation(); // that was it for this time
        }
        const turn = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }[e.key];
        if (!turn || e.target !== e.currentTarget.querySelector("[data-globe]")) return;
        e.preventDefault();
        stage.turnBy(turn[0], turn[1]);
      }}
    >
      <div data-globe tabIndex={0} role="application" aria-label={`the ${body === "moon" ? "moon" : "earth"} as a globe. arrow keys turn it.`} className="absolute inset-0 cursor-grab outline-offset-[-4px]! active:cursor-grabbing">
        <Canvas
          flat
          camera={{ position: [0, 0, 2.8], fov: VIEW_ANGLE, near: 0.05, far: 100 }}
          dpr={dpr}
          gl={{ antialias: true, alpha: false }}
          frameloop={onScreen ? "always" : "never"}
        >
          <Rig stage={stage} start={start} turning={autoRotate} speed={dragSpeed} onCoarser={setDpr} />
          <Scene body={body} stage={stage} daylight={daylight} calm={calm} onTap={(at) => (openGroup ? setOpenGroup(null) : onBodyClick(at))} />
        </Canvas>
      </div>
      <PlaceNames key={`names-${body}`} stage={stage} body={body} close={body === "moon" || gap < 34 / 600} />
      <div key={body} ref={above} className="globe-pins pointer-events-none absolute inset-0 overflow-hidden">
        <Pins
          stage={stage}
          pins={pins}
          display={display}
          gap={gap}
          openGroup={openGroup}
          setOpenGroup={setOpenGroup}
          onSelectPin={onSelectPin}
          // A note doesn't stay behind, away from its pin.
          onGroup={() => popup && onSelectPin?.(null)}
        />
      </div>
      {popup ? (
        <div className="pointer-events-none absolute inset-0 z-[100]">
          <Beside key={popup.pin.id} stage={stage} id="popup" at={unit(positionOf(popup.pin))} className="w-[290px]">
            {popup.content}
          </Beside>
        </div>
      ) : null}
      <Buttons
        aside={Boolean(popup)}
        whole={() => stage.flyTo(homeOf(body, pins), { whole: true })}
        zoom={(factor) => stage.zoomBy(factor)}
        daylight={daylight}
        onDaylight={() => setDaylight(!daylight)}
      />
    </div>
  );
}

/** Names of places, once they are worth their download. */
function PlaceNames({ stage, body, close }: { stage: Stage; body: PinBody; close: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(close);
  if (close && !wanted) setWanted(true);
  useEffect(() => {
    if (!wanted) return;
    const names = new Names(box.current!);
    stage.names = names;
    let stopped = false;
    loadNames(body).then((list) => stopped || names.use(list));
    return () => {
      stopped = true;
      names.clear();
      stage.names = null;
    };
  }, [stage, body, wanted]);
  return <div ref={box} aria-hidden data-names className="globe-pins pointer-events-none absolute inset-0 select-none overflow-hidden" />;
}

/** Both globes, the light on them and the sky behind. */
function Scene({ body, stage, daylight, calm, onTap }: { body: PinBody; stage: Stage; daylight: boolean; calm: boolean; onTap: (p: [number, number, number]) => void }) {
  const [seen, setSeen] = useState<PinBody[]>([body]);
  if (!seen.includes(body)) setSeen([...seen, body]);

  const lights = useMemo(() => {
    const real = { value: 1 };
    const light = (): Light => ({ sun: { value: new THREE.Vector3(1, 0, 0) }, real });
    return { real, earth: light(), moon: light(), sky: light() };
  }, []);
  const stars = useRef(starsOver(body, new Date()));
  const groups = { earth: useRef<THREE.Group>(null), moon: useRef<THREE.Group>(null) };
  // Going from one globe to the other: one leaves to the side, the other comes in.
  const swap = useRef({ body, began: -Infinity });
  useEffect(() => {
    if (swap.current.body !== body) swap.current = { body, began: performance.now() };
  }, [body]);

  const overhead = useRef({ at: 0, earth: new THREE.Vector3(1, 0, 0), moon: new THREE.Vector3(1, 0, 0), stars: { earth: new THREE.Quaternion(), moon: new THREE.Quaternion() } });
  useFrame(({ camera }, seconds) => {
    const now = Date.now();
    const o = overhead.current;
    if (now - o.at > 20_000) {
      const at = new Date(now);
      Object.assign(o, { at: now, earth: toward(sunOverEarth(at)), moon: toward(sunOverMoon(at)), stars: { earth: starsOver("earth", at), moon: starsOver("moon", at) } });
    }
    approach(lights.real, daylight ? 0 : 1, calm ? 9 : Math.min(seconds, 0.2), 4);

    // Daylight everywhere comes from behind the left shoulder.
    RIGHT.setFromMatrixColumn(camera.matrixWorld, 0);
    UP.setFromMatrixColumn(camera.matrixWorld, 1);
    LAMP.copy(camera.position).normalize().addScaledVector(RIGHT, -0.65).addScaledVector(UP, 0.55).normalize();
    for (const which of ["earth", "moon"] as const) {
      lights[which].sun.value.copy(LAMP).lerp(o[which], lights.real.value).normalize();
    }

    const t = calm ? 1 : Math.min(1, (performance.now() - swap.current.began) / 950);
    const e = ease(t);
    const step = 1 - Math.exp(-7 * Math.min(seconds, 0.2));
    lights.sky.sun.value.lerp(o[body], t < 1 ? step : 1).normalize();
    if (t < 1) stars.current.slerp(o.stars[body], step);
    else stars.current.copy(o.stars[body]);
    for (const which of ["earth", "moon"] as const) {
      const group = groups[which].current;
      if (!group) continue;
      const here = which === body;
      const side = which === "moon" ? 1 : -1;
      const aside = here ? 1 - e : e;
      group.visible = here || t < 1;
      group.position.copy(RIGHT).multiplyScalar(side * aside * 4.2);
      group.scale.setScalar(1 - 0.35 * aside);
    }
  });

  // Whether this screen shows more than the middle-sized maps have.
  const [size, setSize] = useState({ sharp: false, close: 2.2 });
  useFrame(({ gl, size: { width, height } }) => {
    const dpr = gl.getPixelRatio();
    // (Once it has the sharp ones, it keeps them.)
    const sharp = size.sharp || (Math.min(width, height) * dpr > 1000 && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData);
    const close = Math.round((1 + (focal(height) * dpr) / ((sharp ? 652 : 326) * 2.2)) * 10) / 10;
    if (sharp !== size.sharp || close !== size.close) setSize({ sharp, close });
  });
  const props = { sharp: size.sharp, close: size.close, distance: stage.distance };
  return (
    <>
      <Sky light={lights.sky} turn={stars} calm={calm} />
      <Companion key={body} of={body} light={lights[body]} />
      <group ref={groups.earth}>
        <Earth light={lights.earth} wanted={seen.includes("earth")} {...props} />
        <Borders distance={stage.distance} close={size.close} />
        {seen.includes("earth") ? <Glow light={lights.earth} /> : null}
      </group>
      <group ref={groups.moon} visible={false}>
        <Moon light={lights.moon} wanted={seen.includes("moon")} {...props} />
        {seen.includes("moon") ? <Glow light={lights.moon} moon strength={0.8} /> : null}
      </group>
      <Touch onTap={onTap} />
    </>
  );
}
const [RIGHT, UP, LAMP] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

function Buttons({ aside, whole, zoom, daylight, onDaylight }: { aside: boolean; whole: () => void; zoom: (factor: number) => void; daylight: boolean; onDaylight: () => void }) {
  const look =
    "flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-skynavy-900/55 text-[17px] leading-none text-cream backdrop-blur-sm transition-colors hover:bg-skynavy-500 pointer-coarse:h-10 pointer-coarse:w-10";
  return (
    // On a phone an open window needs their place.
    <div className={"theme-keep absolute bottom-3 right-3 z-[90] flex flex-col gap-1.5 transition-opacity " + (aside ? "max-sm:pointer-events-none max-sm:opacity-0" : "")}>
      <button type="button" className={look} onClick={onDaylight} aria-pressed={daylight} title={daylight ? "daylight everywhere · tap for day and night as they are now" : "day and night as they are now · tap for daylight everywhere"} aria-label="daylight everywhere">
        <Icon name={daylight ? "sun" : "moon"} />
      </button>
      <button type="button" className={look} onClick={whole} title="the whole globe" aria-label="the whole globe">
        ◎
      </button>
      <button type="button" className={look} onClick={() => zoom(0.6)} title="closer" aria-label="closer">
        +
      </button>
      <button type="button" className={look} onClick={() => zoom(1 / 0.6)} title="further away" aria-label="further away">
        −
      </button>
    </div>
  );
}

/** Pins lie above the picture, and yet one can zoom over them. (Not over an
 *  open list, which scrolls.) React's own `onWheel` couldn't keep the page
 *  from scrolling along. */
function zoomThrough(pins: HTMLElement, stage: Stage) {
  const pass = (e: WheelEvent) => {
    if ((e.target as Element).closest("[data-testid=pin-group]")) return;
    e.preventDefault();
    const { clientX, clientY, deltaX, deltaY, deltaMode, ctrlKey } = e;
    stage.canvas?.dispatchEvent(new WheelEvent("wheel", { cancelable: true, clientX, clientY, deltaX, deltaY, deltaMode, ctrlKey }));
  };
  pins.addEventListener("wheel", pass, { passive: false });
  return () => pins.removeEventListener("wheel", pass);
}

/** Somebody who asked their device for less motion. */
function useCalm(): boolean {
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setCalm(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);
  return calm;
}

/** Nothing is drawn while the globe is scrolled out of view. */
function useOnScreen(box: React.RefObject<HTMLElement | null>): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => setOn(entry.isIntersecting), { rootMargin: "80px" });
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, [box]);
  return on;
}

/** Each device remembers whether it wants to see the night. */
function useDaylight(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      setOn(localStorage.getItem("explore:daylight") === "1");
    } catch {} // private window
  }, []);
  return [
    on,
    (next) => {
      setOn(next);
      try {
        localStorage.setItem("explore:daylight", next ? "1" : "0");
      } catch {}
    },
  ];
}
