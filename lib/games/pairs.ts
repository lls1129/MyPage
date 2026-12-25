// "two of a kind": cards face down, two of each. Two are turned over at a
// time, and stay if they are the same.

import { shuffled, type Random } from "./random";

export type Table = {
  /** Which picture is on each card. */
  cards: number[];
  /** The places of the cards that were turned over just now. */
  open: number[];
  found: number[];
  tries: number;
};

export const deal = (pairs: number, random: Random = Math.random): Table => ({
  cards: shuffled(Array.from({ length: pairs * 2 }, (_, i) => i >> 1), random),
  open: [],
  found: [],
  tries: 0,
});

export const isFound = (table: Table, place: number) => table.found.includes(table.cards[place]);
export const isDone = (table: Table) => table.found.length * 2 === table.cards.length;

/** Turns a card over. Two that don't match are turned back by the next one. */
export function turn(table: Table, place: number): Table {
  if (isFound(table, place)) return table;
  const before = table.open.length === 2 ? [] : table.open;
  // (The same card again: nothing, unless it lies there beside its wrong partner.)
  if (before.includes(place)) return table;
  const open = [...before, place];
  if (open.length < 2) return { ...table, open };
  const [a, b] = open.map((i) => table.cards[i]);
  return a === b ? { ...table, open: [], found: [...table.found, a], tries: table.tries + 1 } : { ...table, open, tries: table.tries + 1 };
}
