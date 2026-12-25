export type Tonight = {
  /** Clouds over the hours of the night, if there's a forecast. */
  cloudPct: number | null;
  /** How much of the Moon is lit, and for how much of the night it's up (0…1). */
  moonLit: number;
  moonUp: number;
  /** Planets that can be seen with the naked eye. */
  planets: string[];
};
export type Recommendation = { headline: string; body: string };

const list = (names: string[]) => (names.length < 2 ? names.join() : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** What tonight is good for. The first thing that fits is taken. */
export function pickRecommendation({ cloudPct, moonLit, moonUp, planets }: Tonight): Recommendation {
  const clouds = cloudPct === null ? "" : cloudPct < 10 ? "the sky stays clear" : `clouds cover about ${Math.round(cloudPct)}% of the sky`;
  if (cloudPct !== null && cloudPct >= 80) {
    return { headline: "stay in tonight ☁", body: `clouds all over (${Math.round(cloudPct)}%), so even the bright things hide. a perfect excuse for tea and a book.` };
  }
  if (moonLit > 0.95 && moonUp > 0.5) {
    return {
      headline: "moonlight all night ☾",
      body: `the moon is so bright that it casts shadows. lovely for a walk, bad for anything faint.${planets.length ? ` ${list(planets)} will shine through.` : ""}`,
    };
  }
  if (moonLit > 0.3 && moonUp > 0.3) {
    return {
      headline: "moon-watching weather ✦",
      body: `the moon is ${Math.round(moonLit * 100)}% lit. along the line between light and dark its craters throw long shadows: binoculars are enough to see them.`,
    };
  }
  if (moonUp < 0.3 || moonLit < 0.15) {
    return {
      headline: "dark-sky window ✦",
      body: `the moon hardly shows tonight${clouds ? `, and ${clouds}` : ""}. away from the city lights this is a night for the milky way.`,
    };
  }
  if (planets.length) {
    return { headline: "planet hunt ✦", body: `${list(planets)} can be seen with the naked eye tonight. ${clouds ? `${clouds}.` : ""}`.trim() };
  }
  return { headline: "fair night ✦", body: `the brighter stars will show${clouds ? `. ${clouds}` : ""}. fainter ones have to fight the moonlight.` };
}
