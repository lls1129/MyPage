// "long cat": a cat that gets longer with every fish it eats.

import { below, type Random } from "./random";
import type { Way } from "./moons";

export const COLUMNS = 13;
export const ROWS = 13;
export const START = 3;
/** A golden fish swims by after so many ordinary ones, for so many steps. */
const GOLD_EVERY = 5;
const GOLD_STAYS = 34;

export type Cat = {
  /** The places it lies on, the head first. */
  body: number[];
  way: Way;
  /** Turns that were asked for and are still to come. */
  turns: Way[];
  fish: number;
  gold: { at: number; steps: number } | null;
  eaten: number;
  points: number;
  /** It still grows by so many places. */
  grows: number;
  over: "" | "itself" | "wall" | "full";
};
export type Happened = "fish" | "gold" | null;

const OPPOSITE: Record<Way, Way> = { left: "right", right: "left", up: "down", down: "up" };

/** The place beside it; at the edge the one on the other side, or none when
 *  there are walls. */
export function next(at: number, way: Way, walls: boolean): number | null {
  const [x, y] = [at % COLUMNS, Math.floor(at / COLUMNS)];
  const [nx, ny] = [x + (way === "right" ? 1 : way === "left" ? -1 : 0), y + (way === "down" ? 1 : way === "up" ? -1 : 0)];
  if (walls && (nx < 0 || ny < 0 || nx >= COLUMNS || ny >= ROWS)) return null;
  return ((ny + ROWS) % ROWS) * COLUMNS + ((nx + COLUMNS) % COLUMNS);
}

function freePlace(taken: number[], random: Random): number {
  const t = new Set(taken);
  const free = Array.from({ length: COLUMNS * ROWS }, (_, i) => i).filter((i) => !t.has(i));
  return free.length ? free[below(free.length, random)] : -1;
}

export function startCat(random: Random = Math.random): Cat {
  const middle = Math.floor(ROWS / 2) * COLUMNS + Math.floor(COLUMNS / 2);
  const body = Array.from({ length: START }, (_, i) => middle - i);
  return { body, way: "right", turns: [], fish: freePlace([...body, middle + 1, middle + 2], random), gold: null, eaten: 0, points: 0, grows: 0, over: "" };
}

/** Wants to turn. Two turns are remembered: for a quick U around a corner. */
export function turn(cat: Cat, way: Way): Cat {
  const last = cat.turns.at(-1) ?? cat.way;
  if (cat.over || way === last || way === OPPOSITE[last] || cat.turns.length >= 2) return cat;
  return { ...cat, turns: [...cat.turns, way] };
}

export function step(cat: Cat, walls: boolean, random: Random = Math.random): { cat: Cat; happened: Happened } {
  if (cat.over) return { cat, happened: null };
  const [way = cat.way, ...turns] = cat.turns;
  const head = next(cat.body[0], way, walls);
  if (head === null) return { cat: { ...cat, over: "wall" }, happened: null };
  // (The tip of the tail moves on in the same moment, unless it grows.)
  const rest = cat.grows ? cat.body : cat.body.slice(0, -1);
  if (rest.includes(head)) return { cat: { ...cat, over: "itself" }, happened: null };

  const body = [head, ...rest];
  const now: Cat = { ...cat, body, way, turns, grows: Math.max(0, cat.grows - 1), gold: cat.gold && cat.gold.steps > 1 ? { ...cat.gold, steps: cat.gold.steps - 1 } : null };
  if (cat.gold?.at === head) return { cat: { ...now, gold: null, grows: now.grows + 1, points: cat.points + 5 }, happened: "gold" };
  if (cat.fish !== head) return { cat: now, happened: null };
  now.eaten++;
  now.points++;
  now.grows++;
  now.fish = freePlace([...body, now.gold?.at ?? -1], random);
  if (now.fish < 0) now.over = "full";
  else if (now.eaten % GOLD_EVERY === 0 && !now.gold) {
    const at = freePlace([...body, now.fish], random);
    if (at >= 0) now.gold = { at, steps: GOLD_STAYS };
  }
  return { cat: now, happened: "fish" };
}

/** How long a step takes, in milliseconds: it gets quicker, but never wild. */
export const pace = (eaten: number) => Math.max(92, 190 - eaten * 3);

/** Where it lies, from the head on. Where it goes out on one side and comes in
 *  on the other, the places go on beyond the board, without a jump. */
export function trail(body: readonly number[]): [number, number][] {
  const near = (d: number, all: number) => (d > 1 ? d - all : d < -1 ? d + all : d);
  const out: [number, number][] = [];
  body.forEach((at, i) => {
    const [x, y] = [at % COLUMNS, Math.floor(at / COLUMNS)];
    if (!i) return void out.push([x, y]);
    const [bx, by] = out[i - 1];
    const before = body[i - 1];
    out.push([bx + near(x - (before % COLUMNS), COLUMNS), by + near(y - Math.floor(before / COLUMNS), ROWS)]);
  });
  return out;
}
