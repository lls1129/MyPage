// "patchwork": patches are sewn onto a quilt of 8 × 8. A row or a column that
// is full is finished and makes room again. It ends when no patch fits.

import { below, type Random } from "./random";

export const SIDE = 8;
export const FABRICS = 6;
/** Row by row; what lies there, 0 for nothing, otherwise the fabric + 1. */
export type Quilt = number[];
export type Patch = { shape: number; fabric: number };
export type Work = { quilt: Quilt; patches: (Patch | null)[]; points: number; /** Finished something with each of the last patches. */ streak: number };

const draw = (...rows: string[]) => rows.flatMap((r, y) => [...r].flatMap((c, x): [number, number][] => (c === "x" ? [[x, y]] : [])));
/** The patches, and how often each comes. */
const ALL: [often: number, ...rows: string[]][] = [
  [2, "x"],
  [3, "xx"], [3, "x", "x"],
  [3, "xxx"], [3, "x", "x", "x"],
  [2, "xxxx"], [2, "x", "x", "x", "x"],
  [1, "xxxxx"], [1, "x", "x", "x", "x", "x"],
  [4, "xx", "xx"],
  [2, "xxx", "xxx", "xxx"],
  [2, "xxx", "xxx"], [2, "xx", "xx", "xx"],
  [2, "x.", "xx"], [2, ".x", "xx"], [2, "xx", "x."], [2, "xx", ".x"],
  [1, "x.", "x.", "xx"], [1, ".x", ".x", "xx"], [1, "xx", "x.", "x."], [1, "xx", ".x", ".x"],
  [1, "xxx", "x.."], [1, "xxx", "..x"], [1, "x..", "xxx"], [1, "..x", "xxx"],
  [1, "xxx", ".x."], [1, ".x.", "xxx"], [1, "x.", "xx", "x."], [1, ".x", "xx", ".x"],
  [1, "xx.", ".xx"], [1, ".xx", "xx."],
  [1, "x..", "x..", "xxx"], [1, "..x", "..x", "xxx"], [1, "xxx", "x..", "x.."], [1, "xxx", "..x", "..x"],
];
export const SHAPES = ALL.map(([, ...rows]) => ({ cells: draw(...rows), wide: rows[0].length, high: rows.length }));
const BAG = ALL.flatMap(([often], i) => Array<number>(often).fill(i));

/** The places a patch covers when its corner lies at column x, row y; null
 *  when it sticks out. */
export function placesOf(shape: number, x: number, y: number): number[] | null {
  const { cells, wide, high } = SHAPES[shape];
  if (x < 0 || y < 0 || x + wide > SIDE || y + high > SIDE) return null;
  return cells.map(([cx, cy]) => (y + cy) * SIDE + x + cx);
}
export function fits(quilt: Quilt, shape: number, x: number, y: number): boolean {
  const places = placesOf(shape, x, y);
  return !!places && places.every((p) => !quilt[p]);
}
export function fitsSomewhere(quilt: Quilt, shape: number): boolean {
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) if (fits(quilt, shape, x, y)) return true;
  return false;
}

/** Three new patches. At least one of them fits, as long as there is any that does. */
function three(quilt: Quilt, random: Random): Patch[] {
  const one = (): Patch => ({ shape: BAG[below(BAG.length, random)], fabric: below(FABRICS, random) });
  for (let n = 0; n < 200; n++) {
    const patches = [one(), one(), one()];
    if (patches.some((p) => fitsSomewhere(quilt, p.shape))) return patches;
  }
  return [one(), one(), { shape: 0, fabric: below(FABRICS, random) }];
}
export const startWork = (random: Random = Math.random): Work => {
  const quilt = Array<number>(SIDE * SIDE).fill(0);
  return { quilt, patches: three(quilt, random), points: 0, streak: 0 };
};

/** The rows and columns that are full. */
export function finished(quilt: Quilt): number[][] {
  const line = Array.from({ length: SIDE }, (_, i) => i);
  return [...line.map((r) => line.map((c) => r * SIDE + c)), ...line.map((c) => line.map((r) => r * SIDE + c))].filter((l) => l.every((p) => quilt[p]));
}

/** Sews a patch on; null when it doesn't fit there. */
export function sew(work: Work, which: number, x: number, y: number, random: Random = Math.random): { work: Work; gone: Set<number>; lines: number; won: number } | null {
  const patch = work.patches[which];
  if (!patch || !fits(work.quilt, patch.shape, x, y)) return null;
  const places = placesOf(patch.shape, x, y)!;
  const quilt = work.quilt.map((v, i) => (places.includes(i) ? patch.fabric + 1 : v));
  const lines = finished(quilt);
  const gone = new Set(lines.flat());
  const streak = lines.length ? work.streak + 1 : 0;
  const won = places.length + lines.length * lines.length * 10 + (streak > 1 ? (streak - 1) * 5 : 0);
  const left = quilt.map((v, i) => (gone.has(i) ? 0 : v));
  const rest = work.patches.map((p, i) => (i === which ? null : p));
  return { work: { quilt: left, patches: rest.some(Boolean) ? rest : three(left, random), points: work.points + won, streak }, gone, lines: lines.length, won };
}

export const isStuck = (work: Work) => !work.patches.some((p) => p && fitsSomewhere(work.quilt, p.shape));

/** What was kept in the browser, if it's still a game. */
export function readWork(v: unknown): Work | null {
  const w = v as Work | null;
  const whole = (n: unknown, below: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < below;
  if (!w || !Array.isArray(w.quilt) || w.quilt.length !== SIDE * SIDE || !w.quilt.every((n) => whole(n, FABRICS + 1))) return null;
  if (!Array.isArray(w.patches) || w.patches.length !== 3 || !w.patches.some(Boolean) || !w.patches.every((p) => p === null || (whole(p?.shape, SHAPES.length) && whole(p?.fabric, FABRICS)))) return null;
  if (!whole(w.points, 1e9) || !whole(w.streak, 1e6)) return null;
  return { quilt: w.quilt, patches: w.patches, points: w.points, streak: w.streak };
}
