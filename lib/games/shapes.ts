// "star shapes": ten constellations, four names each time. The pictures are
// real: scripts/globe/shapes.mjs makes them from the site's star files.

import SHAPES from "./shapes.json";
import { shuffled, type Random } from "./random";

export type ShapeId = keyof typeof SHAPES;
export type Shape = {
  name: string;
  /** "the swan" */
  meaning: string;
  /** x, y, x, y … in a picture of 320 × 320, north up, east to the left. */
  lines: number[][];
  /** x, y and ten times the magnitude, over and over. */
  own: number[];
  others: number[];
};
export const shapeOf = (id: ShapeId): Shape => SHAPES[id];

/** What to look for. */
export const FACTS: Record<ShapeId, string> = {
  Ori: "three stars in a row make his belt.",
  UMa: "the big dipper is her back and her long tail.",
  Cas: "a crooked w. from much of the north it never sets.",
  Cyg: "she flies along the milky way, with deneb as her tail.",
  Leo: "the hook at the front is his mane, and regulus his heart.",
  Sco: "antares, a huge red star, is its heart.",
  Gem: "the two bright heads are castor and pollux.",
  Tau: "aldebaran is his orange eye, and the pleiades ride on his back.",
  Lyr: "small, but with vega, one of the brightest stars of all.",
  Cru: "the smallest of all 88. its long side points south.",
  UMi: "polaris, the north star, is the tip of its tail.",
  Peg: "his body is a great square, and one corner belongs to andromeda.",
  Aql: "altair is its brightest star, and a corner of the summer triangle.",
  Vir: "spica is the ear of wheat in her hand.",
  Sgr: "the middle looks like a teapot, with the milky way as its steam.",
  CMa: "sirius is here, the brightest star of the night.",
  Boo: "he looks like a kite, with arcturus at the bottom.",
  Per: "algol, a star in medusa’s head, dims every three days.",
  And: "the andromeda galaxy is a faint smudge beside her.",
  Dra: "it winds around the little bear.",
  Del: "tiny, and one of the few that look like their name.",
  CrB: "a small half circle of stars.",
  Aur: "bright capella is one of the corners.",
  Ari: "just a small bent line. two thousand years ago spring began here.",
  Her: "four stars in the middle, the keystone, are his body.",
  Cnc: "faint, with a swarm of stars called the beehive in its middle.",
  Lib: "its two brightest stars were once the scorpion’s claws.",
};

export const FAMOUS: ShapeId[] = ["Ori", "UMa", "Cas", "Cyg", "Leo", "Sco", "Gem", "Tau", "Lyr", "Cru", "UMi", "Peg"];
export const ALL = Object.keys(SHAPES) as ShapeId[];
export const ROUND = 10;

export type Question = { shape: ShapeId; names: ShapeId[] };

/** Ten different ones, each with three wrong names. */
export function questions(from: readonly ShapeId[], random: Random = Math.random): Question[] {
  return shuffled(from, random)
    .slice(0, ROUND)
    .map((shape) => ({ shape, names: shuffled([shape, ...shuffled(from.filter((s) => s !== shape), random).slice(0, 3)], random) }));
}
