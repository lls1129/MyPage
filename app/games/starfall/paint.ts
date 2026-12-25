// Draws a moment of "starfall" on a canvas.

import { GROUND, HEIGHT, REACH, RIM, WIDTH, type Fall, type Happening, type Kind } from "@/lib/games/starfall";
import { BASKET, BODY, DROP, EYES, FOOT, HEAD, HEART, STAR, TAIL } from "./cat";

type Part = readonly [string, string | null, string | null, number?];

const paths = new Map<string, Path2D>();
const path = (d: string) => {
  let p = paths.get(d);
  if (!p) paths.set(d, (p = new Path2D(d)));
  return p;
};

function parts(c: CanvasRenderingContext2D, list: readonly Part[]) {
  for (const [d, fill, line, width] of list) {
    if (fill) {
      c.fillStyle = fill;
      c.fill(path(d));
    }
    if (line) {
      c.strokeStyle = line;
      c.lineWidth = width ?? 1;
      c.stroke(path(d));
    }
  }
}

const LOOKS: Record<Kind, [path: string, size: number, fill: string, line: string]> = {
  star: [STAR, 14, "#FFD36B", "#E39A1E"],
  bright: [STAR, 18, "#FFF6DC", "#F48BAE"],
  heart: [HEART, 14, "#F2789C", "#B93360"],
  rain: [DROP, 13, "#7FC4EA", "#2F7FAE"],
};

function thing(c: CanvasRenderingContext2D, kind: Kind, x: number, y: number, turn: number, size = 1) {
  const [d, r, fill, line] = LOOKS[kind];
  c.save();
  c.translate(x, y);
  c.rotate(kind === "rain" ? 0 : turn);
  c.scale(r * size, r * size);
  c.fillStyle = fill;
  c.fill(path(d));
  c.strokeStyle = line;
  c.lineWidth = 1.7 / r;
  c.stroke(path(d));
  c.restore();
}

export type Spark = { x: number; y: number; dx: number; dy: number; age: number; colour: string; text?: string };

/** What flies up where something was caught. */
export function sparksOf(h: Happening, calm: boolean): Spark[] {
  if (h.what === "over") return [];
  const colour = { caught: "#FFD36B", bright: "#FFF6DC", heart: "#F2789C", wet: "#7FC4EA", missed: "#AFA9EC" }[h.what];
  const text = { caught: `+${h.points}`, bright: `+${h.points}`, heart: "♥", wet: "", missed: "oh" }[h.what];
  const word: Spark[] = text ? [{ x: h.x, y: h.y - 16, dx: 0, dy: -46, age: 0, colour, text }] : [];
  if (calm) return word;
  const n = h.what === "bright" || h.what === "wet" ? 9 : h.what === "caught" ? 5 : 0;
  return [...word, ...Array.from({ length: n }, (_, i) => ({ x: h.x, y: h.y, dx: Math.cos((i / n) * 6.3) * 70, dy: Math.sin((i / n) * 6.3) * 50 - 60, age: 0, colour }))];
}

export function paint(c: CanvasRenderingContext2D, fall: Fall, sparks: Spark[], mood: "open" | "happy" | "wet", calm: boolean) {
  const scale = c.canvas.width / WIDTH;
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, WIDTH, HEIGHT);
  c.lineJoin = c.lineCap = "round";

  for (const t of fall.things) {
    if (t.kind === "bright" && !calm) {
      const tail = c.createLinearGradient(0, t.y - 70, 0, t.y);
      tail.addColorStop(0, "rgb(255 246 220 / 0)");
      tail.addColorStop(1, "rgb(255 246 220 / .5)");
      c.fillStyle = tail;
      c.fillRect(t.x - 5, t.y - 70, 10, 66);
    }
    thing(c, t.kind, t.x, t.y, calm ? 0 : t.spin * t.y * 0.02);
  }

  const walking = Math.min(1, Math.abs(fall.going) / 220);
  const step = calm ? 0 : Math.sin(fall.cat * 0.16) * walking;
  c.save();
  c.translate(fall.cat, GROUND);
  // Just wet: it blinks, and nothing can happen to it.
  if (fall.safe > 0 && !fall.over && Math.floor(fall.safe * 8) % 2) c.globalAlpha = 0.45;
  c.fillStyle = "rgb(15 13 46 / .35)";
  c.beginPath();
  c.ellipse(0, 1, 27, 5, 0, 0, 7);
  c.fill();
  const lean = calm ? 0 : Math.max(-1, Math.min(1, fall.going / 900)) * 0.1;
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * 8 + 2 * side, -Math.max(0, step * side) * 6);
    parts(c, [FOOT]);
    c.restore();
  }
  c.rotate(lean);
  c.translate(0, -Math.abs(step) * 2);
  parts(c, TAIL);
  parts(c, BODY);
  parts(c, HEAD);
  parts(c, EYES[mood]);
  // What was caught peeps out.
  const full = Math.min(5, Math.ceil(fall.streak / 3));
  for (let i = 0; i < full; i++) thing(c, "star", (i - (full - 1) / 2) * 13, RIM - GROUND - 3 - (i % 2) * 3, i * 0.5, 0.75);
  parts(c, BASKET);
  c.restore();

  for (const s of sparks) {
    c.globalAlpha = Math.max(0, 1 - s.age / 0.7);
    c.fillStyle = s.colour;
    if (s.text) {
      c.font = "600 17px Quicksand, ui-sans-serif, system-ui, sans-serif";
      c.textAlign = "center";
      c.fillText(s.text, s.x, s.y);
    } else {
      c.beginPath();
      c.arc(s.x, s.y, 2.6, 0, 7);
      c.fill();
    }
  }
  c.globalAlpha = 1;
}

export const inReach = (x: number) => Math.max(REACH, Math.min(WIDTH - REACH, x));
