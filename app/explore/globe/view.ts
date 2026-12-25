// The arithmetic behind looking at a globe: how far away to stand, where to
// look, which pins would cover each other. No 3D library in here, so that it
// can be tested on its own. The globe is a ball of radius 1 at the origin.

import { latLonOf, pinPositionAt, type PinPosition } from "@/lib/pin-position";

/** The camera's field of view, top to bottom. */
export const VIEW_ANGLE = 45;
const HALF = Math.tan((VIEW_ANGLE * Math.PI) / 360);

/** Pixels per unit of size, one unit away from the camera. */
export const focal = (height: number) => height / 2 / HALF;

/** How far away the globe takes up `share` of the shorter side. */
export function distanceToFit(width: number, height: number, share: number): number {
  const radius = (Math.min(width, height) * share) / 2;
  return 1 / Math.sin(Math.atan(radius / focal(height)));
}

const dot = (a: PinPosition, b: PinPosition) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const angleBetween = (a: PinPosition, b: PinPosition) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
export const unit = ([x, y, z]: PinPosition): PinPosition => {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
};

/**
 * From where to look so that a spot appears `lift` pixels above the middle:
 * from a bit further south. (Positive `lift` is up, as on the globe.)
 */
export function lookFrom(spot: PinPosition, distance: number, height: number, lift = 0): PinPosition {
  const { lat, lon } = latLonOf(spot);
  const seen = (angle: number) => (focal(height) * Math.sin(angle)) / (distance - Math.cos(angle));
  // Beyond the edge of the globe the picture folds back, so stop short of it.
  let [low, high] = [0, Math.acos(1 / distance) * 0.8];
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    if (seen(middle) < Math.abs(lift)) low = middle;
    else high = middle;
  }
  const down = Math.sign(lift) * low * (180 / Math.PI);
  return pinPositionAt(Math.max(-85, Math.min(85, lat - down)), lon);
}

/** The angle on the globe that is `pixels` wide in the middle of the picture. */
export const angleOf = (pixels: number, distance: number, height: number) => (pixels * (distance - 1)) / focal(height);

/** Pins closer together than `gap` (an angle) go in one group; `alone` ones never do. */
export function groupPins<T extends { at: PinPosition; alone?: boolean }>(pins: T[], gap: number): T[][] {
  const groups: T[][] = [];
  for (const pin of pins) {
    const near = pin.alone ? undefined : groups.find((g) => !g[0].alone && angleBetween(g[0].at, pin.at) < gap);
    if (near) near.push(pin);
    else groups.push([pin]);
  }
  return groups;
}

/** The middle of several spots. */
export function middleOf(spots: PinPosition[]): PinPosition {
  const sum = spots.reduce<PinPosition>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]);
  return Math.hypot(...sum) < 1e-6 ? spots[0] : unit(sum);
}

/** How close to come so that a group falls apart, or null if even `nearest` isn't close enough. */
export function distanceToPart(spots: PinPosition[], pixels: number, nearest: number, height: number): number | null {
  let widest = 0;
  for (const s of spots) widest = Math.max(widest, angleBetween(spots[0], s));
  const distance = 1 + (widest * focal(height)) / (pixels * 1.6);
  return distance >= nearest ? distance : null;
}

/** Slowly off, fast, slowly on. */
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
