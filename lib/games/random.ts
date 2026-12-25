/** A number from 0 up to 1. The checks pass in their own, to know what comes. */
export type Random = () => number;

export const below = (n: number, random: Random = Math.random) => Math.floor(random() * n);
export const pick = <T,>(list: readonly T[], random: Random = Math.random): T => list[below(list.length, random)];

export function shuffled<T>(list: readonly T[], random: Random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = below(i + 1, random);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
