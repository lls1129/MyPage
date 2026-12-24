import { gunzipSync } from "node:zlib";
import type { Location } from "./location";

// How bright the night sky is at a place, from David Lorenz's light
// pollution atlas: worked out from a year of satellite pictures, on a grid
// of 1/120° (under a kilometre).
//
// It is the brightness straight up. The author asks sites not to call that
// "Bortle": the Bortle scale is an observer's own judgement of the whole
// sky (lib/astronomy/bortle.ts, which the visitor can still pick).

export const ATLAS_YEAR = 2025;

/** A sky without any artificial light, in magnitudes per square arcsecond. */
const NATURAL = 22;

export type SkyBrightness = {
  /** Magnitudes per square arcsecond: 22 = untouched, 17 = middle of a big city. */
  mag: number;
  /** Compared with an untouched night sky (1 = just as dark). */
  times: number;
  /** Faintest star visible to the naked eye. */
  nakedEye: number;
  /** Faintest deep-sky target worth trying. */
  faintest: number;
};

const TILE = 5; // degrees per file
const POINTS = 600; // per side of a file

/** The file that covers a place, and the place's row and column in it (both
 *  from 0). Null outside the atlas (it covers 65° south to 75° north). */
export function atlasSpot(lat: number, lon: number): { file: string; row: number; column: number } | null {
  if (lat < -65 || lat >= 75) return null;
  const x = (((lon + 180) % 360) + 360) % 360;
  const y = lat + 65;
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  const point = (degrees: number) => Math.min(POINTS - 1, Math.floor(degrees * (POINTS / TILE)));
  return { file: `binary_tile_${tx + 1}_${ty + 1}.dat.gz`, row: point(y - ty * TILE), column: point(x - tx * TILE) };
}

/**
 * Artificial light at one point of a file, as a multiple of natural light.
 * The first value is stored in two bytes, every other one as the difference
 * to its neighbour: up the first column, then along the row.
 */
export function atlasLight(data: Int8Array, row: number, column: number): number {
  let value = 128 * data[0] + data[1];
  for (let r = 1; r <= row; r++) value += data[POINTS * r + 1];
  for (let c = 1; c <= column; c++) value += data[POINTS * row + 1 + c];
  return Math.max(0, (5 / 195) * (Math.exp(0.0195 * value) - 1));
}

/** What that much artificial light does to the sky. */
export function skyFrom(light: number): SkyBrightness {
  const times = 1 + light;
  const mag = NATURAL - 2.5 * Math.log10(times);
  // The usual formula from sky brightness to the faintest visible star.
  const nakedEye = 7.93 - 5 * Math.log10(10 ** (4.316 - mag / 5) + 1);
  // Same step from eye to small telescope as in the table for the
  // visitor's own estimate.
  return { mag, times, nakedEye, faintest: Math.round((nakedEye + 3.7) * 10) / 10 };
}

/** The sky at a place, or null when the atlas doesn't know or answer. */
export async function fetchSkyBrightness({ lat, lon }: Location): Promise<SkyBrightness | null> {
  const spot = atlasSpot(lat, lon);
  if (!spot) return null;
  try {
    // One file covers 5° × 5° (up to about 120 KB) and changes once a year.
    const res = await fetch(`https://djlorenz.github.io/astronomy/binary_tiles/${ATLAS_YEAR}/${spot.file}`, {
      next: { revalidate: 30 * 24 * 60 * 60 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const file = gunzipSync(await res.arrayBuffer());
    if (file.length !== POINTS * POINTS + 1) return null;
    return skyFrom(atlasLight(new Int8Array(file.buffer, file.byteOffset, file.length), spot.row, spot.column));
  } catch {
    return null;
  }
}
