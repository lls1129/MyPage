// "sleeping cats": under some cushions a cat sleeps. A number says how many
// sleep right beside it, corners included. Every board can be solved by
// thinking: nobody has to guess.

import { shuffled, type Random } from "./random";

export const SIZES = [
  { slug: "small", name: "7 cats", columns: 7, rows: 7, cats: 7 },
  { slug: "middle", name: "14 cats", columns: 9, rows: 9, cats: 14 },
  { slug: "big", name: "24 cats", columns: 11, rows: 11, cats: 24 },
] as const;
export type Size = (typeof SIZES)[number];
export const TREATS = 3;

export type Naps = { columns: number; rows: number; cats: Set<number> };

export function around({ columns, rows }: { columns: number; rows: number }, at: number): number[] {
  const [x, y] = [at % columns, Math.floor(at / columns)];
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && x + dx >= 0 && x + dx < columns && y + dy >= 0 && y + dy < rows) out.push((y + dy) * columns + x + dx);
    }
  }
  return out;
}
export const count = (naps: Naps, at: number) => around(naps, at).filter((i) => naps.cats.has(i)).length;

/** Everything that opens when one looks here: around a 0 there is no cat, so
 *  its neighbours open by themselves. */
export function opens(naps: Naps, open: ReadonlySet<number>, at: number): Set<number> {
  const out = new Set(open);
  const queue = [at];
  while (queue.length) {
    const i = queue.pop()!;
    if (out.has(i) || naps.cats.has(i)) continue;
    out.add(i);
    if (!count(naps, i)) queue.push(...around(naps, i));
  }
  return out;
}
export const isDone = (naps: Naps, open: ReadonlySet<number>) => open.size === naps.columns * naps.rows - naps.cats.size;

/** What can be known from the numbers alone. `asleep`: cats that are known. */
export function think(naps: Naps, open: ReadonlySet<number>, asleep: ReadonlySet<number> = new Set()): { safe: Set<number>; cats: Set<number> } {
  const cats = new Set(asleep);
  const safe = new Set<number>();
  const all = naps.columns * naps.rows;
  for (let again = true; again; ) {
    again = false;
    const know = (set: Set<number>, i: number) => {
      if (!set.has(i)) {
        set.add(i);
        again = true;
      }
    };
    // For each number: these cushions, and so many cats under them.
    const facts: { under: number[]; cats: number }[] = [];
    for (const i of open) {
      const near = around(naps, i);
      const under = near.filter((j) => !open.has(j) && !cats.has(j) && !safe.has(j));
      if (under.length) facts.push({ under, cats: count(naps, i) - near.filter((j) => cats.has(j)).length });
    }
    const rest = Array.from({ length: all }, (_, i) => i).filter((i) => !open.has(i) && !cats.has(i) && !safe.has(i));
    if (rest.length && rest.length <= 12) facts.push({ under: rest, cats: naps.cats.size - cats.size });
    for (const f of facts) {
      if (f.cats === 0) f.under.forEach((i) => know(safe, i));
      else if (f.cats === f.under.length) f.under.forEach((i) => know(cats, i));
    }
    if (again) continue;
    // Two numbers together: what one of them sees and the other doesn't.
    for (const a of facts) {
      for (const b of facts) {
        if (a === b || a.under.length >= b.under.length || !a.under.every((i) => b.under.includes(i))) continue;
        const others = b.under.filter((i) => !a.under.includes(i));
        const left = b.cats - a.cats;
        if (left === 0) others.forEach((i) => know(safe, i));
        else if (left === others.length) others.forEach((i) => know(cats, i));
      }
      if (again) break;
    }
  }
  return { safe, cats };
}

/** Can it be done without guessing, beginning here? */
export function isFair(naps: Naps, first: number): boolean {
  let open = opens(naps, new Set(), first);
  let cats: Set<number> = new Set();
  while (!isDone(naps, open)) {
    const known = think(naps, open, cats);
    if (!known.safe.size) return false;
    cats = known.cats;
    for (const i of known.safe) open = opens(naps, open, i);
  }
  return true;
}

/** Cats lie down once somebody has looked under the first cushion: there, and
 *  right beside it, nobody sleeps. */
export function layDown(size: { columns: number; rows: number; cats: number }, first: number, random: Random = Math.random): Naps {
  const near = new Set([first, ...around(size, first)]);
  const places = Array.from({ length: size.columns * size.rows }, (_, i) => i).filter((i) => !near.has(i));
  let naps!: Naps;
  for (let n = 0; n < 600; n++) {
    naps = { columns: size.columns, rows: size.rows, cats: new Set(shuffled(places, random).slice(0, size.cats)) };
    if (isFair(naps, first)) break;
  }
  return naps;
}
