// Written notes → what is played when.
//
//   "e5:1.5 c5:.5 - a4+c5:2 | …"   a note and its length in beats (1 when it
//   isn't said), "-" for silence, "+" for several at once, "|" after a bar

import { midi } from "./instruments.mjs";

/** @returns {{ at: number, long: number, notes: number[] }[]} */
export function read(text, beats, start = 0) {
  const out = [];
  text.split("|").forEach((bar, n) => {
    let at = 0;
    for (const word of bar.trim().split(/\s+/).filter(Boolean)) {
      const [names, long = "1"] = word.split(":");
      const length = Number(long);
      if (!(length > 0)) throw new Error(`how long? ${word}`);
      if (names !== "-") out.push({ at: start + n * beats + at, long: length, notes: names.split("+").map(midi) });
      at += length;
    }
    if (Math.abs(at - beats) > 1e-6) throw new Error(`bar ${n + 1} has ${at} beats instead of ${beats}: ${bar.trim()}`);
  });
  return out;
}

export const bars = (text) => text.split("|").length;

/** Parts one after the other: [[text, more], …] → notes, and where it ends. */
export function inOrder(beats, list) {
  let at = 0;
  const out = [];
  for (const [text, change = (n) => n] of list) {
    if (typeof text === "number") at += text * beats; // that many silent bars
    else {
      out.push(...read(text, beats, at).map(change));
      at += bars(text) * beats;
    }
  }
  return out;
}

export const higher = (by) => (n) => ({ ...n, notes: n.notes.map((x) => x + by) });
export const softer = (by) => (n) => ({ ...n, hard: (n.hard ?? 1) * by });

/** Drums: one line per drum, one sign per half or quarter beat.
 *  "x" as it is, "o" softly, "." nothing. */
export function beat(lines, step, from, times, beats) {
  const out = [];
  for (const [drum, line] of Object.entries(lines)) {
    const signs = line.replace(/[\s|]/g, "");
    const length = signs.length * step;
    for (let t = 0; t * length < times * beats; t++) {
      [...signs].forEach((sign, i) => sign !== "." && out.push({ drum, at: from * beats + t * length + i * step, hard: sign === "o" ? 0.5 : 0.95 }));
    }
  }
  return out;
}
