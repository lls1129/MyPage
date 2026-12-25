import { useEffect, useRef, useSyncExternalStore, type PointerEvent, type RefObject } from "react";
import { flushSync } from "react-dom";

const FAR = 0.2; // let go this far away (as a share of the screen's width), …
const FAST = 0.4; // … or while moving this fast (pixels per millisecond), it goes on

function onZoom(tell: () => void) {
  window.visualViewport?.addEventListener("resize", tell);
  return () => window.visualViewport?.removeEventListener("resize", tell);
}
const isZoomedIn = () => (window.visualViewport?.scale ?? 1) > 1.02;

/** Browsing with a finger: `picture` follows it sideways. Gone far or fast
 *  enough, it leaves, and `go` brings the next one (1) or the one before (-1).
 *  Up and down stays scrolling, and two fingers zoom; zoomed in, one finger
 *  moves the page around. The result belongs on the place to swipe on. */
export function useSwipe(picture: RefObject<HTMLElement | null>, go: ((step: 1 | -1) => void) | null) {
  const zoomedIn = useSyncExternalStore(onZoom, isZoomedIn, () => false);
  const finger = useRef<{ id: number; x: number; y: number; at: number; by: number; moving: boolean } | null>(null);
  const flight = useRef<Animation | null>(null);
  const leaving = useRef(false);
  useEffect(() => () => flight.current?.cancel(), []);

  function fly(frames: Keyframe[], duration: number, then?: () => void) {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    leaving.current = Boolean(then);
    flight.current = picture.current!.animate(frames, { duration: calm ? 0 : duration, easing: "ease-out" });
    flight.current.onfinish = () => {
      leaving.current = false;
      then?.();
    };
  }

  /** Without `e` it goes back to its place. */
  function letGo(e?: PointerEvent) {
    const f = finger.current;
    if (e && e.pointerId !== f?.id) return;
    finger.current = null;
    if (!f?.moving || !picture.current) return;
    picture.current.style.transform = "";
    const from = { transform: `translateX(${f.by}px)` };
    const far = Math.abs(f.by);
    if (!e || !go || (far < window.innerWidth * FAR && (far < 24 || far / (e.timeStamp - f.at) < FAST))) {
      fly([from, { transform: "none" }], 200);
      return;
    }
    const step = f.by < 0 ? 1 : -1;
    fly([from, { transform: `translateX(${-step * window.innerWidth}px)` }], 160, () => {
      flushSync(() => go(step));
      fly([{ transform: `translateX(${step * 25}vw)`, opacity: 0 }, { transform: "none" }], 220);
    });
  }

  return {
    style: { touchAction: zoomedIn ? undefined : "pan-y pinch-zoom" },
    onPointerDown(e: PointerEvent) {
      if (e.pointerType !== "touch" || !go || leaving.current) return;
      // (The buttons of a film need the finger themselves.)
      if (!e.isPrimary || zoomedIn || (e.target instanceof HTMLVideoElement && e.target.controls)) return letGo();
      flight.current?.cancel(); // somebody in a hurry
      finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, by: 0, moving: false };
    },
    onPointerMove(e: PointerEvent) {
      const f = finger.current;
      if (e.pointerId !== f?.id || !picture.current) return;
      f.by = e.clientX - f.x;
      if (!f.moving) {
        const down = Math.abs(e.clientY - f.y);
        if (Math.max(down, Math.abs(f.by)) < 10) return;
        if (down > Math.abs(f.by)) {
          finger.current = null;
          return;
        }
        f.moving = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      picture.current.style.transform = `translateX(${f.by}px)`;
    },
    onPointerUp: letGo,
    onPointerCancel: () => letGo(),
  };
}
