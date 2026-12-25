// Where the stars stand over a place on Earth, and a round map of that sky.
// Small enough for the browser, right to about half a degree.

import { siderealAngle } from "./overhead";

export type Vector = [number, number, number];

const RAD = Math.PI / 180;
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The direction of a star among the others, from its right ascension and declination in degrees. */
export function starVector(ra: number, dec: number): Vector {
  const [a, d] = [ra * RAD, dec * RAD];
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}

/** East, north and up for somebody standing at a place, among the stars. */
export type Standing = { east: Vector; north: Vector; up: Vector };

export function standingAt(at: Date | number, lat: number, lon: number): Standing {
  const a = (siderealAngle(at) + lon) * RAD;
  const l = lat * RAD;
  return {
    east: [-Math.sin(a), Math.cos(a), 0],
    north: [-Math.sin(l) * Math.cos(a), -Math.sin(l) * Math.sin(a), Math.cos(l)],
    up: [Math.cos(l) * Math.cos(a), Math.cos(l) * Math.sin(a), Math.sin(l)],
  };
}

/** Where a star is for them: how far to the east, to the north, and up. */
export const seenFrom = ({ east, north, up }: Standing, star: Vector): Vector => [dot(east, star), dot(north, star), dot(up, star)];

/** Degrees above the horizon. */
export const altitudeOf = (seen: Vector) => Math.asin(Math.max(-1, Math.min(1, seen[2]))) / RAD;

const WINDS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export const directionOf = (seen: Vector) => WINDS[Math.round((((Math.atan2(seen[0], seen[1]) / RAD + 360) % 360) / 45) % 8) % 8];

/**
 * The spot on a round map of radius 1 whose edge is the horizon, the way one
 * sees the sky lying on one's back with the head to the north: north at the
 * top, east on the left. Constellations keep their shapes (it's the
 * stereographic projection).
 */
export const onChart = ([e, n, u]: Vector): [x: number, y: number] => [-e / (1 + u), -n / (1 + u)];

/** The other way round: which way one looks for a spot on the map. */
export function fromChart(x: number, y: number): Vector {
  const r = x * x + y * y;
  const u = (1 - r) / (1 + r);
  return [-x * (1 + u), -y * (1 + u), u];
}

/** Between two directions, `t` from 0 to 1. */
export function between(a: Vector, b: Vector, t: number): Vector {
  const v: Vector = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
}

/** What the light is like while the Sun is this many degrees up. */
export function lightWord(sunUp: number, morning: boolean): string {
  if (sunUp > 6) return "daylight";
  if (sunUp > -0.8) return "golden hour";
  if (sunUp > -6) return morning ? "dawn" : "dusk";
  if (sunUp > -12) return morning ? "the stars fade" : "the first stars";
  if (sunUp > -18) return "almost dark";
  return "fully dark";
}
