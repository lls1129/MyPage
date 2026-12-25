// The games at /games, in the order they are shown. To add one: a line here,
// a picture in app/games/pictures.tsx and a folder app/games/<slug>.

export const GAMES = [
  { slug: "pairs", name: "two of a kind", line: "little photos, face down. find the ones that belong together.", mood: "quiet", words: "memory cards match photos" },
  { slug: "puzzle", name: "in pieces", line: "one photo, cut up and mixed. slide it back together.", mood: "quiet", words: "sliding puzzle photo tiles" },
  { slug: "moons", name: "moonrise", line: "push two equal moons together, and they grow into the next. there are twelve.", mood: "a little thinking", words: "2048 moon merge numbers" },
  { slug: "stars", name: "star shapes", line: "real stars, real shapes. which constellation is it?", mood: "a little thinking", words: "constellation quiz sky" },
  { slug: "sweets", name: "sweet swap", line: "three of the same in a row, and they’re eaten.", mood: "cheerful", words: "match three candy treats" },
  { slug: "starfall", name: "starfall", line: "a cat, a basket and a sky full of falling stars. mind the rain.", mood: "quick", words: "arcade catch cat rain" },
] as const;

export type Game = (typeof GAMES)[number];
export type GameSlug = Game["slug"];
export const gameOf = (slug: GameSlug): Game => GAMES.find((g) => g.slug === slug)!;
