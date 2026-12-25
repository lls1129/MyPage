"use client";

import type { GameSlug } from "@/lib/games/list";
import { MOONS } from "@/lib/games/moons";
import { useBests } from "@/lib/games/scores";

/** The best result of this visitor, if they have played. */
export function Best({ slug }: { slug: GameSlug }) {
  const bests = useBests();
  const of = (key: string) => bests[key];
  const first = (keys: [string, string][]) => keys.find(([key]) => of(key) !== undefined);
  let text: string | null = null;
  if (slug === "pairs") {
    const [key, name] = first([["pairs:12", "12 pairs"], ["pairs:8", "8 pairs"], ["pairs:6", "6 pairs"]]) ?? [];
    if (key) text = `${name} in ${of(key)} turns`;
  } else if (slug === "puzzle") {
    const [key, name] = first([["puzzle:4", "4 × 4"], ["puzzle:3", "3 × 3"]]) ?? [];
    if (key) text = `${name} in ${of(key)} moves`;
  } else if (slug === "stars") {
    const [key, name] = first([["stars:hard", "without lines"], ["stars:medium", "all 27"], ["stars:easy", "the famous ones"]]) ?? [];
    if (key) text = `${of(key)} of 10, ${name}`;
  } else if (of(slug)) {
    const moon = slug === "moons" ? MOONS[(of("moons:level") ?? 0) - 1] : undefined;
    text = `${of(slug)} points${moon ? `, ${moon.name}` : ""}`;
  }
  return text ? (
    <span data-best={slug} className="text-xs font-semibold text-lavender-600">
      ★ {text}
    </span>
  ) : null;
}
