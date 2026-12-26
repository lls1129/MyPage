// "tea shop": cups with layers of tea. The top layer can be poured onto the
// same flavour, or into an empty cup, until every cup holds one flavour.

import { shuffled, type Random } from "./random";

export const FULL = 4;
export const FLAVOURS = ["strawberry", "matcha", "taro", "mango", "blue pea", "cocoa", "cream", "cherry", "mint"] as const;

/** Each cup from the bottom up. */
export type Cups = number[][];

/** How many flavours a level has: it starts with three. */
export const flavoursAt = (level: number) => Math.min(FLAVOURS.length, level <= 1 ? 3 : 4 + Math.floor((level - 2) / 3));
const EMPTY = 2;

const isReady = (cup: number[]) => cup.length === FULL && cup.every((l) => l === cup[0]);
export const isDone = (cups: Cups) => cups.every((c) => !c.length || isReady(c));
export const readyCups = (cups: Cups) => cups.filter(isReady).length;

/** How many layers would go over; 0 when it isn't possible. */
export function pourable(cups: Cups, from: number, to: number): number {
  const [a, b] = [cups[from], cups[to]];
  if (from === to || !a?.length || !b || b.length === FULL) return 0;
  const top = a[a.length - 1];
  if (b.length && b[b.length - 1] !== top) return 0;
  let same = 0;
  while (same < a.length && a[a.length - 1 - same] === top) same++;
  return Math.min(same, FULL - b.length);
}

export function pour(cups: Cups, from: number, to: number): Cups | null {
  const n = pourable(cups, from, to);
  if (!n) return null;
  return cups.map((c, i) => (i === from ? c.slice(0, -n) : i === to ? [...c, ...cups[from].slice(-n)] : c));
}

/** Pours that bring one further; pouring a cup of one flavour into an empty
 *  one, for example, doesn't. */
function useful(cups: Cups): [number, number][] {
  const out: [number, number, number][] = [];
  const free = cups.findIndex((c) => !c.length);
  cups.forEach((a, from) => {
    if (!a.length || isReady(a)) return;
    const pure = a.every((l) => l === a[0]);
    cups.forEach((b, to) => {
      const n = pourable(cups, from, to);
      if (!n || (!b.length && (pure || to !== free))) return;
      const same = a.length - a.findLastIndex((l) => l !== a[a.length - 1]) - 1;
      // First whatever empties a cup or finishes one, an empty cup last.
      out.push([from, to, (n === a.length ? 4 : 0) + (b.length + n === FULL ? 2 : 0) + (n === same ? 1 : -2) - (b.length ? 0 : 3)]);
    });
  });
  return out.sort((a, b) => b[2] - a[2]).map(([from, to]) => [from, to]);
}

/** The pours that lead to the end, or null when none are found. */
export function solve(cups: Cups, patience = 6000): [number, number][] | null {
  const seen = new Set<string>();
  const way: [number, number][] = [];
  const go = (now: Cups): boolean => {
    if (isDone(now)) return true;
    // (Which cup is which makes no difference.)
    const name = now.map((c) => c.join("")).sort().join("|");
    if (seen.has(name) || seen.size >= patience) return false;
    seen.add(name);
    for (const [from, to] of useful(now)) {
      way.push([from, to]);
      if (go(pour(now, from, to)!)) return true;
      way.pop();
    }
    return false;
  };
  return go(cups) ? shorter(cups, way) : null;
}

export const nameOf = (cups: Cups) => cups.map((c) => c.join("")).join("|");

/** Leaves out detours: where a single pour leads just as far. */
function shorter(cups: Cups, way: [number, number][]): [number, number][] {
  const states = [cups];
  for (const [from, to] of way) states.push(pour(states[states.length - 1], from, to)!);
  const names = states.map(nameOf);
  const out: [number, number][] = [];
  for (let at = 0; at < way.length; ) {
    let [far, best] = [at + 1, way[at]];
    cups.forEach((_, from) =>
      cups.forEach((_, to) => {
        const next = pour(states[at], from, to);
        const there = next ? names.lastIndexOf(nameOf(next)) : -1;
        if (there > far) [far, best] = [there, [from, to]];
      })
    );
    out.push(best);
    at = far;
  }
  return out;
}

/** The cups of a level: always ones that can be sorted. */
export function deal(level: number, random: Random = Math.random): Cups {
  const flavours = shuffled(FLAVOURS.map((_, i) => i), random).slice(0, flavoursAt(level));
  for (;;) {
    const layers = shuffled(flavours.flatMap((f) => Array<number>(FULL).fill(f)), random);
    const cups = flavours.map((_, i) => layers.slice(i * FULL, (i + 1) * FULL));
    // Nothing may be finished already, and not much lies together.
    const together = cups.reduce((sum, c) => sum + c.filter((l, i) => i && l === c[i - 1]).length, 0);
    if (cups.some(isReady) || together > flavours.length / 2 + 1) continue;
    const all = [...cups, ...Array.from({ length: EMPTY }, () => [])];
    if (solve(all)) return all;
  }
}

/** What was kept in the browser, if it's still a game. */
export function readTea(v: unknown): { level: number; cups: Cups; first: Cups } | null {
  const t = v as { level?: unknown; cups?: unknown; first?: unknown } | null;
  const fine = (cups: unknown): cups is Cups =>
    Array.isArray(cups) && cups.length > 2 && cups.length <= FLAVOURS.length + EMPTY + 1 && cups.every((c) => Array.isArray(c) && c.length <= FULL && c.every((l) => Number.isInteger(l) && l >= 0 && l < FLAVOURS.length));
  if (!t || !Number.isInteger(t.level) || (t.level as number) < 1 || !fine(t.cups) || !fine(t.first)) return null;
  const count = (cups: Cups) => cups.flat().sort().join();
  return count(t.cups) === count(t.first) ? { level: t.level as number, cups: t.cups, first: t.first } : null;
}
