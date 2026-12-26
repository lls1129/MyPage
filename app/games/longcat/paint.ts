// Draws the long cat, its fish and the rug they are on.

import { COLUMNS, ROWS, trail, type Cat } from "@/lib/games/longcat";
import { EYES, HEAD } from "../starfall/cat";

/** One place is this wide on the drawing. */
export const CELL = 20;
const FUR = "#FAC775";
const EDGE = "#D98F1E";
const FISH = "M8 0C5-5-3-5.5-6.5-.5L-10.5-4.2C-11.5-1.5-11.5 1.5-10.5 4.2L-6.5.5C-3 5.5 5 5 8 0Z";

export type Puff = { x: number; y: number; age: number; text: string };

export function paint(c: CanvasRenderingContext2D, cat: Cat, was: number | null, part: number, puffs: Puff[], walls: boolean, seconds: number) {
  const scale = c.canvas.width / (COLUMNS * CELL);
  const [width, height] = [COLUMNS * CELL, ROWS * CELL];
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.lineCap = c.lineJoin = "round";

  c.fillStyle = "#E9F3E2";
  c.fillRect(0, 0, width, height);
  c.fillStyle = "#DDECD3";
  for (let y = 0; y < ROWS; y++) for (let x = y % 2; x < COLUMNS; x += 2) c.fillRect(x * CELL, y * CELL, CELL, CELL);
  if (walls) {
    c.strokeStyle = "#C98F5B";
    c.lineWidth = 4;
    c.strokeRect(1, 1, width - 2, height - 2);
  }

  const swims = Math.sin(seconds * 3) * 1.2;
  if (cat.fish >= 0) fish(c, cat.fish, "#5FA9DE", "#2B6FA3", 1, swims);
  // (It blinks before it swims away.)
  if (cat.gold && (cat.gold.steps > 10 || cat.gold.steps % 2)) fish(c, cat.gold.at, "#FFC63D", "#B87A00", 1.2, -swims);

  // From the head to the tip of the tail, each a part of the way to its next place.
  const places = trail(was === null ? cat.body : [...cat.body, was]);
  const between = (a: [number, number], b: [number, number]): [number, number] => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
  const line: [number, number][] = [between(places[1], places[0]), ...places.slice(1, was === null ? undefined : -1)];
  if (was !== null) line.push(between(places[places.length - 1], places[places.length - 2]));
  const [xs, ys] = [line.map((p) => p[0]), line.map((p) => p[1])];
  const turns = (all: number[], size: number) => {
    const out: number[] = [];
    for (let i = Math.floor((Math.min(...all) - 1) / size); i <= Math.floor((Math.max(...all) + 1) / size); i++) out.push(-i * size);
    return out;
  };
  for (const ox of turns(xs, COLUMNS)) {
    for (const oy of turns(ys, ROWS)) {
      c.save();
      c.translate((ox + 0.5) * CELL, (oy + 0.5) * CELL);
      body(c, line);
      head(c, line[0], cat);
      c.restore();
    }
  }

  c.textAlign = "center";
  c.font = "600 13px Quicksand, sans-serif";
  for (const p of puffs) {
    c.globalAlpha = Math.max(0, 1 - p.age / 0.8);
    c.fillStyle = "#A82A5B";
    c.fillText(p.text, p.x * CELL + CELL / 2, p.y * CELL - p.age * 18);
  }
  c.globalAlpha = 1;
}

function fish(c: CanvasRenderingContext2D, at: number, fill: string, dark: string, size: number, dy: number) {
  c.save();
  c.translate((at % COLUMNS) * CELL + CELL / 2 + 1, Math.floor(at / COLUMNS) * CELL + CELL / 2 + dy);
  c.scale(size * 0.9, size * 0.9);
  const path = new Path2D(FISH);
  c.fillStyle = fill;
  c.fill(path);
  c.strokeStyle = dark;
  c.lineWidth = 1.1;
  c.stroke(path);
  c.beginPath();
  c.arc(4, -1.1, 1, 0, 7);
  c.fillStyle = "#22303C";
  c.fill();
  c.restore();
}

function body(c: CanvasRenderingContext2D, line: [number, number][]) {
  const whole = new Path2D();
  line.forEach(([x, y], i) => (i ? whole.lineTo(x * CELL, y * CELL) : whole.moveTo(x * CELL, y * CELL)));
  // The tail is thin; the rest of it is soft and round.
  const thick = new Path2D();
  line.slice(0, Math.max(2, line.length - 2)).forEach(([x, y], i) => (i ? thick.lineTo(x * CELL, y * CELL) : thick.moveTo(x * CELL, y * CELL)));
  const stroke = (p: Path2D, colour: string, width: number) => {
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.stroke(p);
  };
  stroke(whole, EDGE, 8.5);
  stroke(whole, FUR, 6);
  stroke(thick, EDGE, 15.5);
  stroke(thick, FUR, 13);
  c.save();
  c.lineCap = "butt";
  c.setLineDash([3, 11]);
  c.lineDashOffset = -10;
  stroke(thick, "#EFA844", 9);
  c.restore();
}

function head(c: CanvasRenderingContext2D, [x, y]: [number, number], cat: Cat) {
  c.save();
  c.translate(x * CELL, y * CELL);
  c.scale(0.48, 0.48);
  c.translate(0, 56); // (the middle of the head)
  for (const [d, fill, line, width] of [...HEAD, ...(cat.over ? EYES.wet : cat.grows ? EYES.happy : EYES.open)]) {
    const p = new Path2D(d);
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (line) {
      c.strokeStyle = line;
      c.lineWidth = (width ?? 1) * 1.3;
      c.stroke(p);
    }
  }
  c.restore();
}
