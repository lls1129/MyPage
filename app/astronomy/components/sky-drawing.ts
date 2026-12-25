// Draws the round map of the sky on a canvas.

import { altitudeOf, fromChart, onChart, seenFrom, type Standing, type Vector } from "@/lib/astronomy/chart";
import type { Figure, Stars } from "@/lib/astronomy/stars";
import type { Wanderer } from "@/lib/astronomy/night";

export type Seen = { id: Wanderer["id"]; magnitude: number; seen: Vector; lit: number };
/** Something on the map that has a name. `x` and `y` in pixels. */
export type Spot = { kind: "body" | "star" | "figure"; key: string; x: number; y: number; reach: number };
export type MilkyWay = { width: number; height: number; light: Uint8ClampedArray };

export type Scene = {
  size: number; // of the square map, in CSS pixels
  standing: Standing;
  wanderers: Seen[];
  stars: Stars | null;
  figures: Figure[];
  /** Names of bright stars, by their number. */
  names: Map<number, string>;
  milkyWay: MilkyWay | null;
  /** The faintest star one can see from there. */
  faintest: number | null;
  /** The constellation or star that is being pointed at. */
  chosen: string | null;
  fonts: { text: string; script: string };
};

const EDGE = 25; // px around the map, for the points of the compass
type Colour = [number, number, number];
const css = (c: Colour, alpha = 1) => `rgba(${c.map(Math.round).join()},${alpha.toFixed(3)})`;
const mix = (a: Colour, b: Colour, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Colour;
const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));

// The sky overhead and near the horizon, for how high the Sun is.
const SKIES: [number, Colour, Colour][] = [
  [-18, [11, 9, 38], [34, 27, 82]],
  [-12, [16, 14, 52], [52, 38, 108]],
  [-6, [33, 29, 92], [112, 70, 140]],
  [-1, [80, 76, 158], [205, 118, 158]],
  [5, [124, 134, 218], [245, 196, 206]],
  [18, [139, 160, 238], [226, 220, 248]],
];
export function skyColours(sun: number): [overhead: Colour, horizon: Colour] {
  const next = SKIES.findIndex(([at]) => at > sun);
  if (next === 0) return [SKIES[0][1], SKIES[0][2]];
  if (next < 0) return [SKIES.at(-1)![1], SKIES.at(-1)![2]];
  const [a, b] = [SKIES[next - 1], SKIES[next]];
  const t = (sun - a[0]) / (b[0] - a[0]);
  return [mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

const PLANETS: Record<string, string> = { mercury: "#E9D3BF", venus: "#FFF4D6", mars: "#FF9F7F", jupiter: "#FFE0B2", saturn: "#F6D58F" };
const LAVENDER: Colour = [206, 203, 246];

// Constellations that get their name without being asked for it, the best
// known ones first: when two names would collide, the later one waits.
const KNOWN = "Ori UMa Cas Cyg Leo Sco Tau Gem Lyr Cru And Peg Per Aql Vir Sgr CMa UMi Boo Aur Cen Her Dra Ari Cap Aqr Psc Cnc Lib CMi CrB Cep Oph Del Cet Eri Hya Pup Vel Car Gru Phe Pav Tuc Lep Crv PsA Ser".split(" ");
const FAMOUS = new Set(KNOWN);

export function drawSky(ctx: CanvasRenderingContext2D, scene: Scene): Spot[] {
  const { size, standing, wanderers, stars, figures, names, faintest, chosen, fonts } = scene;
  const middle = size / 2;
  const radius = middle - EDGE;
  const spots: Spot[] = [];
  const place = (seen: Vector): [number, number] => {
    const [x, y] = onChart(seen);
    return [middle + x * radius, middle + y * radius];
  };
  const sun = wanderers.find((w) => w.id === "sun")!;
  const sunUp = altitudeOf(sun.seen);
  const dark = clamp((-3.5 - sunUp) / 8.5); // how much of the night has come out

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(middle, middle, radius, 0, 7);
  ctx.clip();

  const [overhead, horizon] = skyColours(sunUp);
  const sky = ctx.createRadialGradient(middle, middle, 0, middle, middle, radius);
  sky.addColorStop(0, css(overhead));
  sky.addColorStop(0.55, css(mix(overhead, horizon, 0.28)));
  sky.addColorStop(1, css(horizon));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, size, size);

  // Where the Sun has gone down, or is about to come up.
  const glow = Math.exp(-(((sunUp + 2) / 7.5) ** 2));
  if (glow > 0.02) {
    const [sx, sy] = [sun.seen[0], sun.seen[1]].map((v) => -v / Math.hypot(sun.seen[0], sun.seen[1]));
    const [gx, gy] = [middle + sx * radius, middle + sy * radius];
    const shine = ctx.createRadialGradient(gx, gy, 0, gx, gy, radius * 1.15);
    shine.addColorStop(0, css([255, 205, 140], 0.85 * glow));
    shine.addColorStop(0.3, css([245, 140, 150], 0.5 * glow));
    shine.addColorStop(1, css([200, 110, 190], 0));
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, size, size);
  }
  if (dark > 0 && scene.milkyWay) drawMilkyWay(ctx, scene.milkyWay, standing, middle, radius, dark);

  // Rings a third and two thirds of the way up.
  ctx.strokeStyle = css(LAVENDER, 0.16);
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 5]);
  for (const up of [30, 60]) {
    ctx.beginPath();
    ctx.arc(middle, middle, radius * Math.tan(((90 - up) * Math.PI) / 360), 0, 7);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Constellations. Their lines stop a little short of the stars.
  if (dark > 0.05) {
    for (const f of figures) {
      const lit = f.id === chosen;
      ctx.strokeStyle = lit ? `rgba(244,192,209,${(0.95 * dark).toFixed(3)})` : css(LAVENDER, (FAMOUS.has(f.id) ? 0.36 : 0.18) * dark);
      ctx.lineWidth = lit ? 1.8 : 1;
      ctx.beginPath();
      for (const line of f.lines) {
        for (let i = 1; i < line.length; i++) {
          const [a, b] = [seenFrom(standing, line[i - 1]), seenFrom(standing, line[i])];
          if (a[2] < 0 || b[2] < 0) continue;
          const [[x0, y0], [x1, y1]] = [place(a), place(b)];
          const length = Math.hypot(x1 - x0, y1 - y0);
          const gap = Math.min(5, length * 0.22);
          if (length < 3) continue;
          const [dx, dy] = [((x1 - x0) / length) * gap, ((y1 - y0) / length) * gap];
          ctx.moveTo(x0 + dx, y0 + dy);
          ctx.lineTo(x1 - dx, y1 - dy);
          spots.push({ kind: "figure", key: f.id, x: (x0 + x1) / 2, y: (y0 + y1) / 2, reach: Math.max(12, length / 2) });
        }
      }
      ctx.stroke();
    }
  }

  const bright: [index: number, x: number, y: number, r: number][] = [];
  if (stars && dark > 0) {
    const { east, north, up } = standing;
    for (let i = 0; i < stars.count; i++) {
      const [x, y, z] = [stars.places[i * 3], stars.places[i * 3 + 1], stars.places[i * 3 + 2]];
      const u = up[0] * x + up[1] * y + up[2] * z;
      if (u < 0.005) continue;
      const magnitude = stars.magnitudes[i];
      // The brightest ones come out first, and the horizon swallows faint ones.
      const out = clamp((dark * 9 - 1.8 - magnitude) / 1.6) * clamp(0.25 + u * 5) * (faintest !== null && magnitude > faintest ? 0.42 : 1);
      if (out <= 0.02) continue;
      const e = east[0] * x + east[1] * y + east[2] * z;
      const n = north[0] * x + north[1] * y + north[2] * z;
      const [px, py] = [middle - (e / (1 + u)) * radius, middle - (n / (1 + u)) * radius];
      const shine = Math.pow(10, -0.16 * (magnitude + 1.5)); // 1 for Sirius
      const r = (0.42 + 3.2 * shine) * (size > 460 ? 1 : 0.85);
      const colour = css([stars.tints[i * 3] * 255, stars.tints[i * 3 + 1] * 255, stars.tints[i * 3 + 2] * 255], out * clamp(0.32 + 1.1 * Math.sqrt(shine)));
      if (magnitude < 1.7) {
        const halo = ctx.createRadialGradient(px, py, r * 0.5, px, py, r * 4.2);
        halo.addColorStop(0, css([stars.tints[i * 3] * 255, stars.tints[i * 3 + 1] * 255, stars.tints[i * 3 + 2] * 255], 0.34 * out));
        halo.addColorStop(1, css([255, 255, 255], 0));
        ctx.fillStyle = halo;
        ctx.fillRect(px - r * 4.2, py - r * 4.2, r * 8.4, r * 8.4);
      }
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, 7);
      ctx.fill();
      if (names.has(i) && out > 0.3) {
        bright.push([i, px, py, r]);
        spots.push({ kind: "star", key: String(i), x: px, y: py, reach: 15 });
      }
    }
  }

  // The Sun, the Moon and the planets.
  const label: { text: string; x: number; y: number; away: number; font: string; colour: string; must?: boolean }[] = [];
  for (const w of wanderers) {
    if (w.seen[2] < 0) continue;
    const [x, y] = place(w.seen);
    if (w.id === "sun") {
      const shine = ctx.createRadialGradient(x, y, 0, x, y, 62);
      shine.addColorStop(0, "rgba(255,250,235,1)");
      shine.addColorStop(0.17, "rgba(255,236,190,0.95)");
      shine.addColorStop(0.24, "rgba(255,214,150,0.45)");
      shine.addColorStop(1, "rgba(255,190,150,0)");
      ctx.fillStyle = shine;
      ctx.fillRect(x - 62, y - 62, 124, 124);
    } else if (w.id === "moon") {
      drawMoon(ctx, x, y, size > 460 ? 13 : 11, w, sun.seen, place, sunUp > 0 ? overhead : null);
    } else {
      const shown = w.id === "venus" || w.id === "jupiter" ? clamp((6 - sunUp) / 8) : dark;
      if (shown < 0.1) continue;
      const r = clamp(3.4 - 0.55 * w.magnitude, 2.6, 5.4);
      const halo = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 3.6);
      halo.addColorStop(0, PLANETS[w.id] + "77");
      halo.addColorStop(1, PLANETS[w.id] + "00");
      ctx.globalAlpha = shown;
      ctx.fillStyle = halo;
      ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
      ctx.fillStyle = PLANETS[w.id];
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
      if (w.id === "saturn") {
        ctx.strokeStyle = PLANETS.saturn;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 2.1, r * 0.7, -0.35, 0, 7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    spots.push({ kind: "body", key: w.id, x, y, reach: 20 });
    label.push({ text: w.id, x, y, away: w.id === "moon" ? 18 : w.id === "sun" ? 17 : 9, font: `700 12px ${fonts.text}`, colour: w.id === "sun" || sunUp > 0 ? "#4B1528" : "#FFE9D2", must: true });
  }

  // Names: first of what moves, then of bright stars, then of constellations.
  for (const [i, x, y, r] of bright.slice(0, size > 460 ? 22 : 13)) {
    if (stars!.magnitudes[i] < 1.4 || String(i) === chosen) label.push({ text: names.get(i)!, x, y, away: r + 4, font: `600 10.5px ${fonts.text}`, colour: css([255, 250, 243], 0.82 * dark) });
  }
  const taken: [number, number, number, number][] = [];
  const write = (text: string, colour: string, tries: [left: number, middle: number][], must = false) => {
    const wide = ctx.measureText(text).width;
    const fits = ([left, y]: [number, number]) => {
      const box: [number, number, number, number] = [left - 2, y - 7, left + wide + 2, y + 7];
      if (taken.some((t) => t[0] < box[2] && t[2] > box[0] && t[1] < box[3] && t[3] > box[1])) return false;
      return [[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]].every(([a, b]) => Math.hypot(a - middle, b - middle) < radius - 3);
    };
    const spot = tries.find(fits) ?? (must ? tries[tries[0][0] + wide > size - EDGE ? 1 : 0] : null);
    if (!spot) return;
    const [left, y] = spot;
    taken.push([left - 2, y - 7, left + wide + 2, y + 7]);
    // Lines don't run through the letters.
    if (sunUp < -4) {
      ctx.strokeStyle = css(mix(overhead, horizon, 0.2), 0.8);
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      ctx.strokeText(text, left, y);
    }
    ctx.fillStyle = colour;
    ctx.fillText(text, left, y);
  };
  ctx.textBaseline = "middle";
  for (const { text, x, y, away, font, colour, must } of label) {
    ctx.font = font;
    const wide = ctx.measureText(text).width;
    write(text, colour, [[x + away, y], [x - away - wide, y], [x - wide / 2, y + away + 7], [x - wide / 2, y - away - 5]], must);
  }
  if (dark > 0.35) {
    ctx.font = `${size > 460 ? 17 : 15}px ${fonts.script}`;
    const rank = (f: Figure) => (f.id === chosen ? -1 : KNOWN.indexOf(f.id));
    for (const f of figures.filter((f) => f.id === chosen || FAMOUS.has(f.id)).sort((a, b) => rank(a) - rank(b))) {
      const seen = seenFrom(standing, f.middle);
      if (f.id !== chosen && seen[2] < 0.12) continue;
      const [x, y] = place(seen);
      const left = x - ctx.measureText(f.name).width / 2;
      write(f.name, f.id === chosen ? "#F4C0D1" : css(LAVENDER, 0.68 * dark), [0, 14, -14, 28, -28, 42].map((down) => [left, y + down]));
    }
  }
  ctx.restore();

  // The horizon, with the points of the compass.
  ctx.strokeStyle = "rgba(175,169,236,0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(middle, middle, radius, 0, 7);
  ctx.stroke();
  ctx.strokeStyle = "rgba(175,169,236,0.4)";
  ctx.lineWidth = 1;
  for (let a = 0; a < 360; a += 15) {
    const [x, y] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)];
    const long = a % 45 ? 3 : 6;
    ctx.beginPath();
    ctx.moveTo(middle + x * (radius + 1), middle + y * (radius + 1));
    ctx.lineTo(middle + x * (radius + long), middle + y * (radius + long));
    ctx.stroke();
  }
  ctx.textAlign = "center";
  ctx.fillStyle = "#CECBF6";
  ctx.font = `700 12px ${fonts.text}`;
  for (const [text, x, y] of [["N", 0, -1], ["E", -1, 0], ["S", 0, 1], ["W", 1, 0]] as const) {
    ctx.fillText(text, middle + x * (radius + 15), middle + y * (radius + 15) + 1);
  }
  ctx.textAlign = "start";
  return spots;
}

/** The Moon with its lit side toward the Sun, much bigger than it looks. */
function drawMoon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, moon: Seen, sun: Vector, place: (v: Vector) => [number, number], day: Colour | null) {
  // A small step across the sky toward the Sun, and where that leads on the map.
  const m = moon.seen;
  const along = m[0] * sun[0] + m[1] * sun[1] + m[2] * sun[2];
  const step = m.map((v, i) => v + 0.02 * (sun[i] - along * v)) as Vector;
  const length = Math.hypot(...step);
  const [tx, ty] = place(step.map((v) => v / length) as Vector);
  ctx.save();
  ctx.translate(x, y);
  const shine = ctx.createRadialGradient(0, 0, r, 0, 0, r * 3.2);
  shine.addColorStop(0, css([255, 246, 228], 0.32 * moon.lit * (day ? 0.4 : 1)));
  shine.addColorStop(1, css([255, 246, 228], 0));
  ctx.fillStyle = shine;
  ctx.fillRect(-r * 4, -r * 4, r * 8, r * 8);
  ctx.rotate(Math.atan2(ty - y, tx - x));
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 7);
  ctx.fillStyle = day ? css(mix(day, [255, 255, 255], 0.12)) : "#2A2550";
  ctx.fill();
  // The lit half, and then the line between day and night on it, seen at a slant.
  ctx.beginPath();
  ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  ctx.ellipse(0, 0, Math.abs(2 * moon.lit - 1) * r, r, 0, Math.PI / 2, -Math.PI / 2, moon.lit < 0.5);
  ctx.fillStyle = "#FFF6E4";
  ctx.fill();
  // Its dark seas.
  ctx.clip();
  ctx.fillStyle = "rgba(190,170,190,0.35)";
  for (const [a, b, s] of [[0.1, -0.35, 0.3], [-0.3, 0.1, 0.34], [0.4, 0.2, 0.2], [-0.1, 0.5, 0.16]]) {
    ctx.beginPath();
    ctx.arc(a * r, b * r, s * r, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}

const FINE = 150;
let sheet: HTMLCanvasElement | null = null;
/** A soft band: it is worked out coarsely and then blown up. */
function drawMilkyWay(ctx: CanvasRenderingContext2D, { width, height, light }: MilkyWay, { east, north, up }: Standing, middle: number, radius: number, dark: number) {
  sheet ??= Object.assign(document.createElement("canvas"), { width: FINE, height: FINE });
  const small = sheet.getContext("2d")!;
  const picture = small.createImageData(FINE, FINE);
  for (let row = 0; row < FINE; row++) {
    for (let column = 0; column < FINE; column++) {
      const [x, y] = [((column + 0.5) / FINE) * 2 - 1, ((row + 0.5) / FINE) * 2 - 1];
      if (x * x + y * y > 1.02) continue;
      const [e, n, u] = fromChart(x, y);
      const [a, b, c] = [0, 1, 2].map((i) => e * east[i] + n * north[i] + u * up[i]);
      // The picture has right ascension 0 in its middle, growing to the left.
      const across = (((0.5 - Math.atan2(b, a) / (2 * Math.PI)) % 1) + 1) % 1;
      const down = 0.5 - Math.asin(clamp(c, -1, 1)) / Math.PI;
      const v = light[Math.min(height - 1, Math.floor(down * height)) * width + Math.min(width - 1, Math.floor(across * width))] / 255;
      const i = (row * FINE + column) * 4;
      picture.data[i] = 196 + 50 * v;
      picture.data[i + 1] = 170 + 40 * v;
      picture.data[i + 2] = 238;
      picture.data[i + 3] = 255 * Math.min(0.5, v * v * 0.62) * dark * clamp(0.3 + u * 2);
    }
  }
  small.putImageData(picture, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(sheet, middle - radius, middle - radius, radius * 2, radius * 2);
}

/** Reads how bright the Milky Way is, from its picture. */
export async function loadMilkyWay(src: string): Promise<MilkyWay> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const [width, height] = [512, 256];
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  return { width, height, light: new Uint8ClampedArray(width * height).map((_, i) => data[i * 4]) };
}

