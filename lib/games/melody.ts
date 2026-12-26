// "music box": a melody that gets one note longer each time. Whoever can
// play it back hears the next one.

import { below, type Random } from "./random";

export const BELLS = 5;

/** One more note. Small steps sound more like a tune than wild jumps, and the
 *  same note never comes three times in a row. */
export function longer(melody: readonly number[], random: Random = Math.random): number[] {
  const last = melody.at(-1);
  if (last === undefined) return [below(BELLS, random)];
  const choices = Array.from({ length: BELLS }, (_, i) => i).flatMap((i) => {
    const far = Math.abs(i - last);
    if (far === 0 && melody.at(-2) === last) return [];
    return Array<number>(far === 0 ? 1 : far === 1 ? 4 : far === 2 ? 3 : 1).fill(i);
  });
  return [...melody, choices[below(choices.length, random)]];
}

/** How long a note lasts when it's played for you, in milliseconds. */
export const tempo = (length: number) => Math.max(300, 620 - length * 22);
