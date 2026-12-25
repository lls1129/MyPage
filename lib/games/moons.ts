// "moonrise": a board of moons. A push slides all of them to one side; two
// equal ones that meet become the next.

import { below, type Random } from "./random";

export const SIDE = 4;

/** What a moon grows through. `lit`: how much of it shines. */
export const MOONS = [
  { name: "new moon", lit: 0 },
  { name: "crescent", lit: 0.2 },
  { name: "half moon", lit: 0.5 },
  { name: "nearly round", lit: 0.8 },
  { name: "full moon", lit: 1 },
  { name: "harvest moon", lit: 1 },
  { name: "strawberry moon", lit: 1 },
  { name: "blue moon", lit: 1 },
  { name: "moon with a halo", lit: 1 },
  { name: "rabbit moon", lit: 1 },
  { name: "eclipse", lit: 1 },
  { name: "sunrise", lit: 1 },
] as const;
/** The first one that is worth a little party. */
export const FULL = 5;

export type Way = "left" | "right" | "up" | "down";
export type Moon = {
  id: number;
  /** 1 is the new moon. */
  level: number;
  /** Its place, row by row from the top left. */
  at: number;
  /** What just happened to it: it appeared, it grew, or it went into another one. */
  now?: "new" | "grown" | "gone";
};
export type Sky = { moons: Moon[]; score: number; lastId: number };

const there = (sky: Sky) => sky.moons.filter((m) => m.now !== "gone");

function withNew(sky: Sky, random: Random): Sky {
  const taken = new Set(there(sky).map((m) => m.at));
  const free = Array.from({ length: SIDE * SIDE }, (_, i) => i).filter((i) => !taken.has(i));
  if (!free.length) return sky;
  const id = sky.lastId + 1;
  return { ...sky, lastId: id, moons: [...sky.moons, { id, level: random() < 0.9 ? 1 : 2, at: free[below(free.length, random)], now: "new" }] };
}

export const startSky = (random: Random = Math.random): Sky => withNew(withNew({ moons: [], score: 0, lastId: 0 }, random), random);

/** The places of each row, beginning where the moons are pushed to. */
function rows(way: Way): number[][] {
  const line = Array.from({ length: SIDE }, (_, i) => i);
  return line.map((r) => {
    const row = line.map((c) => (way === "left" || way === "right" ? r * SIDE + c : c * SIDE + r));
    return way === "right" || way === "down" ? row.reverse() : row;
  });
}

/** The board after a push, or null when nothing can move that way. */
export function push(sky: Sky, way: Way, random: Random = Math.random): Sky | null {
  const at = new Map(there(sky).map((m) => [m.at, m]));
  const moons: Moon[] = [];
  let score = sky.score;
  let moved = false;
  for (const row of rows(way)) {
    let next = 0;
    let last: Moon | null = null; // the one in front, if it hasn't grown yet
    for (const place of row) {
      const m = at.get(place);
      if (!m) continue;
      if (last && last.level === m.level && m.level < MOONS.length) {
        moons.push({ id: m.id, level: m.level, at: last.at, now: "gone" });
        last.level += 1;
        last.now = "grown";
        score += 2 ** last.level;
        last = null;
        moved = true;
      } else {
        const to = row[next++];
        if (to !== place) moved = true;
        last = { id: m.id, level: m.level, at: to };
        moons.push(last);
      }
    }
  }
  return moved ? withNew({ moons, score, lastId: sky.lastId }, random) : null;
}

export const isStuck = (sky: Sky): boolean => (["left", "up", "right", "down"] as const).every((way) => !push(sky, way, () => 0));
export const highest = (sky: Sky): number => Math.max(0, ...there(sky).map((m) => m.level));

/** A board that was kept in the browser, if it is one. */
export function readSky(kept: unknown): Sky | null {
  const s = kept as Sky | null;
  if (!s || !Array.isArray(s.moons) || !Number.isFinite(s.score) || !Number.isFinite(s.lastId)) return null;
  const moons = there(s).map(({ id, level, at }) => ({ id, level, at }));
  const fine = moons.every((m) => Number.isInteger(m.id) && m.id <= s.lastId && Number.isInteger(m.level) && m.level >= 1 && m.level <= MOONS.length && Number.isInteger(m.at) && m.at >= 0 && m.at < SIDE * SIDE);
  return fine && moons.length > 0 && new Set(moons.map((m) => m.at)).size === moons.length && new Set(moons.map((m) => m.id)).size === moons.length ? { moons, score: s.score, lastId: s.lastId } : null;
}
