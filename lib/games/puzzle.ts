// "in pieces": a picture cut into squares, one of which is missing. A piece
// beside the gap can slide into it.

import { pick, type Random } from "./random";
import type { Way } from "./moons";

/** Which piece lies where, row by row. The last piece is the gap. */
export type Pieces = number[];

export const whole = (side: number): Pieces => Array.from({ length: side * side }, (_, i) => i);
export const isWhole = (pieces: Pieces) => pieces.every((p, i) => p === i);
export const gapOf = (pieces: Pieces) => pieces.indexOf(pieces.length - 1);

/** Slides the piece at `place`, and all between it and the gap. Null when they aren't in line. */
export function slide(pieces: Pieces, side: number, place: number): Pieces | null {
  const gap = gapOf(pieces);
  if (place === gap || place < 0 || place >= pieces.length) return null;
  const sameRow = Math.floor(place / side) === Math.floor(gap / side);
  if (!sameRow && place % side !== gap % side) return null;
  const step = Math.sign(place - gap) * (sameRow ? 1 : side);
  const out = [...pieces];
  for (let i = gap; i !== place; i += step) out[i] = out[i + step];
  out[place] = pieces.length - 1;
  return out;
}

/** For the arrow keys: the piece that moves this way into the gap. */
export function beside(pieces: Pieces, side: number, way: Way): number | null {
  const gap = gapOf(pieces);
  const [row, column] = [Math.floor(gap / side), gap % side];
  if (way === "left") return column < side - 1 ? gap + 1 : null;
  if (way === "right") return column > 0 ? gap - 1 : null;
  if (way === "up") return row < side - 1 ? gap + side : null;
  return row > 0 ? gap - side : null;
}

/** Mixed by sliding, so that it can always be put together again. */
export function mixed(side: number, random: Random = Math.random): Pieces {
  let pieces = whole(side);
  let before = -1;
  for (let i = 0; i < side ** 4 || isWhole(pieces); i++) {
    const gap = gapOf(pieces);
    const ways = (["left", "right", "up", "down"] as const).map((w) => beside(pieces, side, w)).filter((p): p is number => p !== null && p !== before);
    pieces = slide(pieces, side, pick(ways, random))!;
    before = gap;
  }
  return pieces;
}
