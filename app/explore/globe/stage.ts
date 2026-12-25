import type * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { PinPosition } from "@/lib/pin-position";
import type { Names } from "./names";
import { angleBetween, angleOf, distanceToFit, ease, focal, lookFrom, unit } from "./view";

/** Something that sticks to a spot on the globe, above the picture. */
type Marker = { at: PinPosition; node: HTMLElement; front: boolean };
/** A window that belongs to a spot: beside it, but always inside the picture. */
type Window_ = { at: PinPosition; node: HTMLElement; tip: HTMLElement; width: number; height: number };

export type FlyOptions = {
  distance?: number;
  /** Closer to the ground by this factor. */
  nearer?: number;
  /** So far away that the whole globe is in view. */
  whole?: boolean;
  /** How much space a window below the spot needs. */
  room?: number;
  /** Only if the spot isn't well in view already. */
  ifNeeded?: boolean;
};

type Flight = {
  from: PinPosition;
  to: PinPosition;
  fromDistance: number;
  toDistance: number;
  began: number;
  lasts: number;
  /** On long ways the camera steps back in between. */
  hop: number;
};

/** Pins closer together than this (in pixels) become one. */
export const TOO_CLOSE = 34;

const EDGE = 12; // px between a window and the edge of the picture

/**
 * What the 3D picture and the buttons and windows above it know about each
 * other. The picture calls `step` before each frame; nothing in here makes
 * React render, so pins stay on their spots while the globe turns.
 */
export class Stage {
  width = 1;
  height = 1;
  camera: THREE.PerspectiveCamera | null = null;
  controls: OrbitControls | null = null;
  canvas: HTMLCanvasElement | null = null;
  distance = { current: 2.8 };
  /** The whole globe in view. */
  fit = 2.8;
  /** Somebody prefers less motion. */
  calm = false;
  flight: Flight | null = null;
  touched = 0; // when somebody last turned the globe by hand
  nearest = 1.3;
  names: Names | null = null;
  /** Called when pins come noticeably closer together or further apart: the
   *  angle on the globe that is `TOO_CLOSE` pixels wide now. */
  onGap: (gap: number) => void = () => {};
  private told = 0;
  private wish: [PinPosition, FlyOptions] | null = null;
  private markers = new Map<string, Marker>();
  private windows = new Map<string, Window_>();

  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    const before = this.fit;
    [this.width, this.height] = [width, height];
    // Narrow pictures are nearly filled, so that the globe isn't tiny there.
    this.fit = distanceToFit(width, height, width < 500 ? 0.9 : 0.86);
    this.nearest = 1 + Math.max(0.18, Math.min(0.34, focal(height) / 2900));
    if (this.camera) {
      this.camera.position.multiplyScalar(this.fit / before);
      if (this.flight) this.flight.toDistance *= this.fit / before;
    }
  }

  get farthest() {
    return this.fit * 2;
  }

  place(key: string, marker: Omit<Marker, "front"> | null) {
    if (marker) this.markers.set(key, { ...marker, front: !marker.node.hasAttribute("data-behind") });
    else this.markers.delete(key);
  }
  open(key: string, window: Omit<Window_, "width" | "height"> | null) {
    if (window) this.windows.set(key, { ...window, width: window.node.offsetWidth, height: window.node.offsetHeight });
    else this.windows.delete(key);
  }
  measured(key: string) {
    const w = this.windows.get(key);
    if (w) [w.width, w.height] = [w.node.offsetWidth, w.node.offsetHeight];
  }

  sizeOf(key: string) {
    return this.windows.get(key)?.height ?? 0;
  }

  /** The picture is there now; whatever was wished for before happens. */
  ready() {
    const wish = this.wish;
    this.wish = null;
    if (wish) this.flyTo(...wish);
  }

  /** Turns the globe to a spot. */
  flyTo(spot: PinPosition, options: FlyOptions = {}) {
    if (!this.camera) {
      this.wish = [spot, options];
      return;
    }
    const { room = 0, nearer = 1, whole, ifNeeded } = options;
    const here = this.camera.position.toArray() as PinPosition;
    const fromDistance = Math.hypot(...here);
    const wanted = options.distance ?? (whole ? this.fit : 1 + (fromDistance - 1) * nearer);
    const toDistance = Math.max(this.nearest, Math.min(this.farthest, wanted));
    if (ifNeeded && this.fits(spot, room)) return;
    // As high up as it has to be, and no higher than the pin itself allows.
    const lift = Math.max(0, Math.min(this.height / 2 - 64, room + 24 - this.height / 2));
    const [from, to] = [unit(here), lookFrom(unit(spot), toDistance, this.height, lift)];
    const angle = angleBetween(from, to);
    const change = Math.abs(Math.log(toDistance / fromDistance));
    if (angle < 0.003 && change < 0.01) return;
    this.flight = {
      from,
      to,
      fromDistance,
      toDistance,
      began: performance.now(),
      lasts: this.calm ? 0 : Math.min(1500, 450 + 420 * angle + 500 * change),
      hop: angle > 0.6 ? angle * 0.16 : 0,
    };
  }

  /** Whether a spot is well in view, with room for its window above or below. */
  private fits(spot: PinPosition, room: number) {
    const { x, y, front } = this.find(unit(spot));
    return front > 0.35 && x > 60 && x < this.width - 60 && (y + 16 + room < this.height - EDGE || y - 62 - room > EDGE);
  }

  zoomBy(factor: number) {
    if (!this.camera) return;
    const here = this.camera.position.toArray() as PinPosition;
    // The surface is what one comes closer to, not the middle of the globe.
    const from = this.flight?.toDistance ?? Math.hypot(...here);
    const to = Math.max(this.nearest, Math.min(this.farthest, 1 + (from - 1) * factor));
    this.flight = { from: unit(here), to: this.flight?.to ?? unit(here), fromDistance: Math.hypot(...here), toDistance: to, began: performance.now(), lasts: this.calm ? 0 : 320, hop: 0 };
  }

  /** Turns by an angle, for the arrow keys. */
  turnBy(east: number, north: number) {
    if (!this.camera) return;
    const [x, y, z] = unit(this.flight?.to ?? (this.camera.position.toArray() as PinPosition));
    const lat = Math.max(-1.4, Math.min(1.4, Math.asin(y) + north));
    const lon = Math.atan2(-z, x) + east;
    this.flyTo([Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)]);
  }

  /** Someone takes over by hand. */
  grab() {
    this.flight = null;
    this.touched = performance.now();
  }

  /** Before each frame: moves the camera. */
  move(now: number) {
    const f = this.flight;
    if (!f || !this.camera) return;
    const t = f.lasts ? Math.min(1, (now - f.began) / f.lasts) : 1;
    const e = ease(t);
    const angle = angleBetween(f.from, f.to);
    const [a, b] = angle < 1e-4 ? [1 - e, e] : [Math.sin((1 - e) * angle) / Math.sin(angle), Math.sin(e * angle) / Math.sin(angle)];
    const direction = angle > Math.PI - 0.02 ? around(f.from, f.to, e) : unit([0, 1, 2].map((i) => f.from[i] * a + f.to[i] * b) as PinPosition);
    const distance = f.fromDistance + (f.toDistance - f.fromDistance) * e + f.hop * Math.sin(Math.PI * t);
    this.camera.position.set(direction[0] * distance, direction[1] * distance, direction[2] * distance);
    this.camera.lookAt(0, 0, 0);
    if (t === 1) this.flight = null;
  }

  /** Where a spot is in the picture, and how far from the edge of the globe (0) to its middle (1). */
  private find([x, y, z]: PinPosition) {
    const { camera, width, height } = this;
    const { x: cx, y: cy, z: cz } = camera!.position;
    const view = camera!.matrixWorldInverse.elements;
    const focus = camera!.projectionMatrix.elements;
    const vx = view[0] * x + view[4] * y + view[8] * z + view[12];
    const vy = view[1] * x + view[5] * y + view[9] * z + view[13];
    const vz = view[2] * x + view[6] * y + view[10] * z + view[14];
    return {
      x: (((focus[0] * vx) / -vz) * 0.5 + 0.5) * width,
      y: (((focus[5] * vy) / -vz) * -0.5 + 0.5) * height,
      front: (x * cx + y * cy + z * cz - 1) / (Math.hypot(cx, cy, cz) - 1),
    };
  }

  /** After the camera has moved: puts everything above the picture in its place. */
  arrange() {
    const { camera, width, height } = this;
    if (!camera) return;
    camera.updateMatrixWorld();
    const distance = camera.position.length();
    this.distance.current = distance;
    const gap = angleOf(TOO_CLOSE, distance, height);
    if (Math.abs(Math.log(gap / this.told)) > 0.08) {
      this.told = gap;
      this.onGap(gap);
    }
    // Names keep away from the buttons in the corner, and from the pins.
    const pins: [number, number, number, number][] = [[width - 62, height - 196, width, height]];
    for (const marker of this.markers.values()) {
      const { x, y, front } = this.find(marker.at);
      if (front > 0) pins.push([x - 24, y - 52, x + 24, y + 6]);
      const { style } = marker.node;
      const seen = front > 0;
      if (seen !== marker.front) {
        marker.front = seen;
        // (See globals.css. The keyboard still reaches it there.)
        marker.node.toggleAttribute("data-behind", !seen);
      }
      if (!seen) continue;
      const scale = 0.78 + 0.22 * Math.min(1, front * 3);
      style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${scale.toFixed(3)})`;
      style.opacity = Math.min(1, front * 9).toFixed(2);
      style.zIndex = String(Math.round(front * 100));
    }
    for (const w of this.windows.values()) {
      const { x, y, front } = this.find(w.at);
      const { style } = w.node;
      const seen = front > 0;
      style.opacity = seen ? Math.min(1, front * 9).toFixed(2) : "0";
      style.pointerEvents = seen ? "auto" : "none";
      // Below the pin, or above it when there is more room.
      const [below, above] = [y + 16, y - 62 - w.height];
      const down = below + w.height <= height - EDGE || height - y > y;
      const left = Math.max(EDGE, Math.min(width - EDGE - w.width, x - w.width / 2));
      const top = Math.max(EDGE, Math.min(height - EDGE - w.height, down ? below : above));
      style.transform = `translate3d(${left.toFixed(1)}px,${top.toFixed(1)}px,0)`;
      const tip = w.tip.style;
      const touching = Math.abs(top - (down ? below : above)) < 1 && x > left + 20 && x < left + w.width - 20;
      tip.opacity = touching ? "1" : "0";
      tip.left = `${(x - left).toFixed(1)}px`;
      tip.top = down ? "-6px" : "auto";
      tip.bottom = down ? "auto" : "-6px";
      tip.transform = `translateX(-50%) rotate(${down ? 45 : 225}deg)`;
      if (seen) pins.push([left, top, left + w.width, top + w.height]);
    }
    this.names?.arrange((at) => this.find(at), focal(height) / (distance - 1), width, height, pins);
  }
}

/** From one side of the globe to the exact opposite: over the pole's side. */
function around(from: PinPosition, to: PinPosition, t: number): PinPosition {
  const side = unit([from[2], 0, -from[0]]);
  const a = t * Math.PI;
  if (t === 1) return to;
  return unit([0, 1, 2].map((i) => from[i] * Math.cos(a) + side[i] * Math.sin(a)) as PinPosition);
}
