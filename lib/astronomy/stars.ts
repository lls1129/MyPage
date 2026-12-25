// The 2,900 stars one can see without a telescope, from the Yale Bright Star
// Catalogue. They are in a small file that the browser loads when it needs
// them; how it was made is in the README.

import { starVector, type Vector } from "./chart";

export type Stars = {
  count: number;
  /** Three numbers per star, as from `starVector`. Brightest stars first. */
  places: Float32Array;
  /** Smaller is brighter: −1.5 for Sirius, 5.5 for the faintest. */
  magnitudes: Float32Array;
  /** Red, green and blue per star, 0 to 1. */
  tints: Float32Array;
};

// Colours of stars, from hot to cool (their "B−V").
const TINTS: [number, number, number, number][] = [
  [-0.4, 0.62, 0.72, 1],
  [0, 0.8, 0.86, 1],
  [0.5, 1, 0.96, 0.93],
  [1, 1, 0.83, 0.68],
  [1.6, 1, 0.68, 0.5],
];
function tintOf(bv: number): Vector {
  const next = TINTS.findIndex(([at]) => at >= bv);
  const i = next < 0 ? TINTS.length - 1 : Math.max(1, next); // the reddest ones are redder still
  const [a, b] = [TINTS[i - 1], TINTS[i]];
  const t = Math.max(0, Math.min(1, (bv - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t) as Vector;
}

/** Six bytes per star: right ascension, declination, brightness, colour. */
export function readStars(data: ArrayBuffer): Stars {
  const view = new DataView(data);
  const count = Math.floor(data.byteLength / 6);
  const [places, magnitudes, tints] = [new Float32Array(count * 3), new Float32Array(count), new Float32Array(count * 3)];
  for (let i = 0; i < count; i++) {
    const ra = (view.getUint16(i * 6, true) / 65535) * 360;
    const dec = (view.getInt16(i * 6 + 2, true) / 32767) * 90;
    places.set(starVector(ra, dec), i * 3);
    magnitudes[i] = view.getUint8(i * 6 + 4) / 30 - 2;
    tints.set(tintOf(view.getUint8(i * 6 + 5) / 100 - 0.4), i * 3);
  }
  return { count, places, magnitudes, tints };
}

export type Figure = {
  id: string;
  name: string;
  /** "the swan" */
  meaning: string;
  /** Roughly its middle. */
  middle: Vector;
  lines: Vector[][];
};
/** What `sky.json` holds. */
export type SkyNames = {
  /** Which star, and what it's called. */
  stars: [index: number, name: string][];
  figures: [id: string, name: string, meaning: string, middle: [number, number], lines: number[][]][];
};
export const readFigures = (names: SkyNames): Figure[] =>
  names.figures.map(([id, name, meaning, middle, lines]) => ({
    id,
    name,
    meaning,
    middle: starVector(...middle),
    lines: lines.map((line) => Array.from({ length: line.length / 2 }, (_, i) => starVector(line[2 * i], line[2 * i + 1]))),
  }));
