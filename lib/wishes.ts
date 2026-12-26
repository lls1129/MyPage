// Wishes in the night sky of /wishes: small rules shared by the server and
// the form, and where in the sky each one floats.

import { cleanComment, howMany } from "./comments";

export const SHAPES = ["lantern", "star", "moon", "crane", "heart"] as const;
export type Shape = (typeof SHAPES)[number];

/** Its paper, its lines and shadows. */
export const COLORS = {
  rose: ["#F7B5CB", "#C9466F"],
  sun: ["#FCD58F", "#C47A17"],
  leaf: ["#B9E3AE", "#4F9139"],
  sky: ["#B1D8F7", "#2F7DBF"],
  lilac: ["#D3C8FA", "#7A62DB"],
  cream: ["#FFF3D9", "#B98F4A"],
} as const;
export type Color = keyof typeof COLORS;
export const COLOR_NAMES = Object.keys(COLORS) as Color[];

export type Wish = {
  id: string;
  /** May be empty. */
  name: string;
  body: string;
  shape: Shape;
  color: Color;
  /** Visitors see it. */
  shown: boolean;
  byAdmin: boolean;
  createdAt: string;
};

export const MAX_WISH = 160;
export const MAX_WISHER = 40;

const letters = (s: string) => Array.from(s).length;

/** One line: there isn't much room on a lantern. */
export const cleanWish = (typed: string) => cleanComment(typed.replace(/\s+/g, " ")).replace(/ +/g, " ");
export const cleanWisher = (typed: string) => Array.from(cleanWish(typed)).slice(0, MAX_WISHER).join("").trim();

export function wishProblem(body: string): string | null {
  if (!/[\p{L}\p{N}\p{S}\p{P}]/u.test(body)) return "what do you wish for?";
  const over = letters(body) - MAX_WISH;
  return over > 0 ? `that’s ${over} ${over === 1 ? "letter" : "letters"} more than fit.` : null;
}

/** "1 wish", "3 wishes" */
export const wishes = (n: number) => `${n} ${n === 1 ? "wish" : "wishes"}`;

/** What waits for the admin: "2 comments and 1 wish waiting for you" */
export const waitingText = (comments: number, wished: number) =>
  comments || wished ? `${[comments ? howMany(comments, "comment") : "", wished ? wishes(wished) : ""].filter(Boolean).join(" and ")} waiting for you` : null;

export const shapeOf = (v: unknown): Shape => SHAPES.find((s) => s === v) ?? "lantern";
export const colorOf = (v: unknown): Color => COLOR_NAMES.find((c) => c === v) ?? "rose";

/** How many the sky holds at once. The others take turns. */
export const IN_THE_SKY = 20;

function chance(id: string, n: number): number {
  let h = 2166136261 ^ n;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 13), 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** The places in a sky of so many columns and rows, the ones in the middle
 *  first, so that a few wishes are together and not lost in the corners. */
function places(columns: number, rows: number) {
  return Array.from({ length: columns * rows }, (_, i) => ({ x: (i % columns) + 0.5, y: Math.floor(i / columns) + 0.5, i }))
    .sort((a, b) => far(a) - far(b) || a.i - b.i)
    .map(({ x, y }) => ({ x: x / columns, y: y / rows }));
  function far(p: { x: number; y: number }) {
    return Math.hypot((p.x / columns - 0.5) * 1.15, p.y / rows - 0.5);
  }
}
const NARROW = places(4, 5);
const WIDE = places(7, 3);

/** Where the nth one floats, in percent of the sky: [on a phone, elsewhere].
 *  Always the same for the same wish in the same place. */
export function floats(id: string, n: number) {
  const at = (p: { x: number; y: number }, columns: number, rows: number) => ({
    // (With a little room on both sides, so that none hangs over the edge.)
    x: +(4 + 92 * (p.x + ((chance(id, 1) - 0.5) * 0.4) / columns)).toFixed(1),
    y: +(100 * (p.y + ((chance(id, 2) - 0.5) * 0.36) / rows)).toFixed(1),
  });
  return { narrow: at(NARROW[n % NARROW.length], 4, 5), wide: at(WIDE[n % WIDE.length], 7, 3), wait: +(chance(id, 3) * -6).toFixed(1), slow: +(5 + chance(id, 4) * 3).toFixed(1) };
}
