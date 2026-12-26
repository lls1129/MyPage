// The games at /games, in the order they are shown. To add one: a line here,
// a picture in app/games/pictures.tsx and a folder app/games/<slug>.

export const GAMES = [
  { slug: "pairs", name: "two of a kind", line: "little photos, face down. find the ones that belong together.", mood: "quiet", words: "memory cards match photos" },
  { slug: "tea", name: "tea shop", line: "all the flavours got mixed up. pour until each cup holds one.", mood: "quiet", words: "bubble milk tea water sort pour colours cups" },
  { slug: "moons", name: "moonrise", line: "push two equal moons together, and they grow into the next. there are twelve.", mood: "a little thinking", words: "2048 moon merge numbers" },
  { slug: "yarn", name: "yarn and cats", line: "lead each ball of yarn to its cat. no thread may cross, no spot stays empty.", mood: "a little thinking", words: "connect dots lines flow thread wool" },
  { slug: "sweets", name: "sweet swap", line: "three of the same in a row, and they’re eaten.", mood: "cheerful", words: "match three candy treats" },
  { slug: "longcat", name: "long cat", line: "every fish makes it a little longer. mind your own tail.", mood: "quick", words: "snake fish arcade" },
  { slug: "puzzle", name: "in pieces", line: "one photo, cut up and mixed. slide it back together.", mood: "quiet", words: "sliding puzzle photo tiles" },
  { slug: "quilt", name: "patchwork", line: "sew patches onto a quilt. full rows are finished and make room again.", mood: "quiet", words: "blocks tiles quilt sewing tetris" },
  { slug: "stars", name: "star shapes", line: "real stars, real shapes. which constellation is it?", mood: "a little thinking", words: "constellation quiz sky" },
  { slug: "naps", name: "sleeping cats", line: "some cushions have a cat under them. find them all, and wake nobody.", mood: "a little thinking", words: "minesweeper cushions numbers" },
  { slug: "melody", name: "music box", line: "five cats sing a tune, one note longer each time. sing it back.", mood: "cheerful", words: "simon memory music notes song" },
  { slug: "starfall", name: "starfall", line: "a cat, a basket and a sky full of falling stars. mind the rain.", mood: "quick", words: "arcade catch cat rain" },
] as const;

export type Game = (typeof GAMES)[number];
export type GameSlug = Game["slug"];
export const gameOf = (slug: GameSlug): Game => GAMES.find((g) => g.slug === slug)!;
