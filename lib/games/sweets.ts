// "sweet swap": two neighbours change places, and three or more of a kind in
// a row are eaten. What is above falls down, and new ones come from the top.

import { below, pick, shuffled, type Random } from "./random";

export const COLUMNS = 7;
export const ROWS = 7;
export const KINDS = 6;
export const TURNS = 25;
/** Points for one, two and three stars. */
export const GOALS = [1200, 2000, 3000] as const;

export type Sweet = {
  id: number;
  kind: number;
  /** Made from four or more: it takes its whole row and column along. */
  sparkling?: boolean;
};
/** Row by row from the top left. */
export type Plate = Sweet[];

const PLACES = Array.from({ length: COLUMNS * ROWS }, (_, i) => i);
const rowOf = (i: number) => Math.floor(i / COLUMNS);
const columnOf = (i: number) => i % COLUMNS;
export const areNeighbours = (a: number, b: number) => Math.abs(rowOf(a) - rowOf(b)) + Math.abs(columnOf(a) - columnOf(b)) === 1;

let lastId = 0;
const sweet = (random: Random): Sweet => ({ id: ++lastId, kind: below(KINDS, random) });

/** All rows and columns with three or more of a kind. */
export function runs(plate: Plate): number[][] {
  const out: number[][] = [];
  const look = (line: number[]) => {
    let run = [line[0]];
    for (const place of [...line.slice(1), -1]) {
      if (place >= 0 && plate[place].kind === plate[run[0]].kind) run.push(place);
      else {
        if (run.length >= 3) out.push(run);
        run = [place];
      }
    }
  };
  for (let r = 0; r < ROWS; r++) look(PLACES.filter((i) => rowOf(i) === r));
  for (let c = 0; c < COLUMNS; c++) look(PLACES.filter((i) => columnOf(i) === c));
  return out;
}

export function swapped(plate: Plate, a: number, b: number): Plate {
  const out = [...plate];
  [out[a], out[b]] = [out[b], out[a]];
  return out;
}

/** Two neighbours that would make a row, or null when there are none. */
export function hint(plate: Plate): [number, number] | null {
  for (const i of PLACES) {
    for (const j of [i + 1, i + COLUMNS]) {
      if (j < plate.length && areNeighbours(i, j) && runs(swapped(plate, i, j)).length) return [i, j];
    }
  }
  return null;
}

/** A full plate on which nothing is in a row yet, but something can be. */
export function freshPlate(random: Random = Math.random): Plate {
  for (;;) {
    const plate = PLACES.map(() => sweet(random));
    for (const i of PLACES) {
      const wrong = [
        columnOf(i) > 1 && plate[i - 1].kind === plate[i - 2].kind ? plate[i - 1].kind : -1,
        rowOf(i) > 1 && plate[i - COLUMNS].kind === plate[i - 2 * COLUMNS].kind ? plate[i - COLUMNS].kind : -1,
      ];
      if (wrong.includes(plate[i].kind)) plate[i].kind = pick(Array.from({ length: KINDS }, (_, k) => k).filter((k) => !wrong.includes(k)), random);
    }
    if (hint(plate)) return plate;
  }
}

/** The same sweets in other places, for when nothing can be swapped any more. */
export function stirred(plate: Plate, random: Random = Math.random): Plate {
  for (let i = 0; i < 200; i++) {
    const next = shuffled(plate, random);
    if (!runs(next).length && hint(next)) return next;
  }
  return freshPlate(random);
}

export type Bite = {
  /** What is eaten. */
  eaten: Set<number>;
  points: number;
  /** The plate afterwards. */
  plate: Plate;
  /** How many rows above its place each sweet was before, by id. */
  fell: Map<number, number>;
};

/**
 * Eats everything that is in a row now; null when nothing is. Call it again
 * for what comes together by falling. `turn` is 1 for the first time, 2 for
 * the second and so on, which are worth more. `moved`: the two that were
 * swapped, where a sparkling one will lie.
 */
export function bite(plate: Plate, turn: number, moved: number[] = [], random: Random = Math.random): Bite | null {
  const found = runs(plate);
  if (!found.length) return null;
  const eat = new Set(found.flat());

  // Four in a row, or two rows that cross, leave a sparkling one.
  const sparkling = new Set<number>();
  for (const run of found) {
    const crossing = run.find((i) => found.some((other) => other !== run && other.includes(i)));
    if (run.length < 4 && crossing === undefined) continue;
    sparkling.add(crossing ?? run.find((i) => moved.includes(i)) ?? run[run.length >> 1]);
  }

  // Sparkling ones that were there take their row and column along, and so on.
  const queue = [...eat].filter((i) => plate[i].sparkling);
  const done = new Set(queue);
  while (queue.length) {
    const from = queue.shift()!;
    for (const i of PLACES) {
      if (rowOf(i) !== rowOf(from) && columnOf(i) !== columnOf(from)) continue;
      eat.add(i);
      if (plate[i].sparkling && !done.has(i)) {
        done.add(i);
        queue.push(i);
      }
    }
  }

  const points = eat.size * 10 * turn;
  const eaten = new Set<number>();
  const left: (Sweet | null)[] = plate.map((s, i) => {
    if (!eat.has(i)) return s;
    eaten.add(s.id);
    return sparkling.has(i) ? { id: ++lastId, kind: s.kind, sparkling: true } : null;
  });

  const next: Plate = [...plate];
  const fell = new Map<number, number>();
  for (let c = 0; c < COLUMNS; c++) {
    let to = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const s = left[r * COLUMNS + c];
      if (!s) continue;
      if (to !== r) fell.set(s.id, to - r);
      next[to-- * COLUMNS + c] = s;
    }
    for (const missing = to + 1; to >= 0; to--) {
      const s = sweet(random);
      fell.set(s.id, missing);
      next[to * COLUMNS + c] = s;
    }
  }
  return { eaten, points, plate: next, fell };
}

export const starsFor = (points: number) => GOALS.filter((g) => points >= g).length;
