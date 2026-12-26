// "yarn and cats": on a square board, lead a thread from each ball of yarn to
// the cat of its colour. Threads don't cross, and no spot stays empty.

import { below, type Random } from "./random";

export type Yarn = {
  side: number;
  /** For each colour where its ball lies, and where its cat sits. */
  ends: [ball: number, cat: number][];
};
/** For each colour the spots its thread covers, from where it was begun. */
export type Threads = number[][];

export const LEVELS = [
  { name: "small", side: 5, colours: 5 },
  { name: "middle", side: 6, colours: 6 },
  { name: "big", side: 7, colours: 7 },
] as const;

export const beside = (side: number, a: number, b: number) => Math.abs((a % side) - (b % side)) + Math.abs(Math.floor(a / side) - Math.floor(b / side)) === 1;
const around = (side: number, i: number) => [i - side, i + 1, i + side, i - 1].filter((j) => j >= 0 && j < side * side && beside(side, i, j));

/** A way over the whole board that visits every spot once. It begins as a
 *  snake; then one of its ends bites into it again and again. */
function wholeWay(side: number, random: Random): number[] {
  let way = Array.from({ length: side * side }, (_, i) => (Math.floor(i / side) % 2 ? Math.floor(i / side) * side + side - 1 - (i % side) : i));
  for (let n = 0; n < side * side * 12; n++) {
    if (random() < 0.5) way.reverse();
    const end = way[way.length - 1];
    const choices = around(side, end).filter((j) => j !== way[way.length - 2]);
    const at = way.indexOf(choices[below(choices.length, random)]);
    way = [...way.slice(0, at + 1), ...way.slice(at + 1).reverse()];
  }
  return way;
}

/** How often a thread lies beside itself. Where it does, there is a shorter
 *  way, and the puzzle isn't as clear. */
const loops = (side: number, way: number[]) => way.reduce((sum, a, i) => sum + way.slice(i + 2).filter((b) => beside(side, a, b)).length, 0);

/** A new puzzle, and one way to solve it. */
export function tangle(side: number, colours: number, random: Random = Math.random): { yarn: Yarn; solution: Threads } {
  let best: { parts: number[][]; bad: number } | null = null;
  for (let n = 0; n < 60 || !best; n++) {
    const way = wholeWay(side, random);
    // Cut it into pieces of three spots or more.
    const lengths = Array<number>(colours).fill(3);
    for (let left = side * side - 3 * colours; left > 0; left--) lengths[below(colours, random)]++;
    let at = 0;
    const parts = lengths.map((l) => way.slice(at, (at += l)));
    if (parts.some((p) => beside(side, p[0], p[p.length - 1]))) continue;
    const bad = parts.reduce((sum, p) => sum + loops(side, p), 0);
    if (!best || bad < best.bad) best = { parts, bad };
    if (!bad) break;
  }
  const solution = best.parts.map((p) => (random() < 0.5 ? p : p.toReversed()));
  return { yarn: { side, ends: solution.map((p) => [p[0], p[p.length - 1]]) }, solution };
}

export const noThreads = (yarn: Yarn): Threads => yarn.ends.map(() => []);
export const isJoined = (yarn: Yarn, threads: Threads, colour: number) => {
  const t = threads[colour];
  return t.length > 1 && yarn.ends[colour].includes(t[0]) && yarn.ends[colour].includes(t[t.length - 1]);
};
export const covered = (yarn: Yarn, threads: Threads) => new Set([...yarn.ends.flat(), ...threads.flat()]).size;
export const isDone = (yarn: Yarn, threads: Threads) => yarn.ends.every((_, c) => isJoined(yarn, threads, c)) && covered(yarn, threads) === yarn.side ** 2;

/** Which thread a finger takes hold of here, and what is left of it. */
export function grab(yarn: Yarn, threads: Threads, spot: number): { colour: number; threads: Threads } | null {
  const end = yarn.ends.findIndex((e) => e.includes(spot));
  if (end >= 0) return { colour: end, threads: threads.map((t, c) => (c === end ? [spot] : t)) };
  const colour = threads.findIndex((t) => t.includes(spot));
  if (colour < 0) return null;
  return { colour, threads: threads.map((t, c) => (c === colour ? t.slice(0, t.indexOf(spot) + 1) : t)) };
}

/** One step with the thread in hand, or null when it can't go there. */
export function lead(yarn: Yarn, threads: Threads, colour: number, spot: number): Threads | null {
  const mine = threads[colour];
  const tip = mine[mine.length - 1];
  if (tip === undefined || !beside(yarn.side, tip, spot)) return null;
  // Back along itself.
  const back = mine.indexOf(spot);
  if (back >= 0) return threads.map((t, c) => (c === colour ? t.slice(0, back + 1) : t));
  if (isJoined(yarn, threads, colour)) return null;
  if (yarn.ends.some((e, c) => c !== colour && e.includes(spot))) return null;
  // Another thread that lies there is cut.
  return threads.map((t, c) => (c === colour ? [...t, spot] : t.includes(spot) ? t.slice(0, t.indexOf(spot)) : t));
}

/** A finger can be quicker than the board: step by step to where it is now. */
export function leadTo(yarn: Yarn, threads: Threads, colour: number, spot: number): Threads {
  const { side } = yarn;
  for (let n = 0; n < side * 2; n++) {
    const tip = threads[colour][threads[colour].length - 1];
    if (tip === spot) break;
    const [dx, dy] = [(spot % side) - (tip % side), Math.floor(spot / side) - Math.floor(tip / side)];
    const ways = [Math.sign(dx), Math.sign(dy) * side].filter(Boolean);
    if (Math.abs(dy) > Math.abs(dx)) ways.reverse();
    let next: Threads | null = null;
    for (const w of ways) if ((next = lead(yarn, threads, colour, tip + w))) break;
    if (!next) break;
    threads = next;
  }
  return threads;
}
