// The constellations for the game "star shapes" (/games/stars): each one with
// the real stars around it, made from the site's own star files:
//   node --import ./tests/support/site-modules.mjs scripts/globe/shapes.mjs > lib/games/shapes.json
import fs from "node:fs";
import path from "node:path";

const { readStars, readFigures } = await import(path.resolve("lib/astronomy/stars.ts"));

const FILES = "public/globe/1";
const SHAPES = "Ori UMa Cas Cyg Leo Sco Gem Tau Lyr Cru UMi Peg Aql Vir Sgr CMa Boo Per And Dra Del CrB Aur Ari Her Cnc Lib".split(" ");
const SIZE = 320; // a square picture
const ROOM = 52; // around the constellation
const FAINTEST = 4.9;

const file = fs.readFileSync(`${FILES}/stars.bin`);
const stars = readStars(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const figures = readFigures(JSON.parse(fs.readFileSync(`${FILES}/sky.json`, "utf8")));

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => v.map((x) => x / Math.hypot(...v));
const star = (i) => [...stars.places.subarray(i * 3, i * 3 + 3)];

const out = {};
for (const id of SHAPES) {
  const { name, meaning, lines } = figures.find((f) => f.id === id);
  const points = lines.flat();
  // Flat, as one sees it: north up, east to the left.
  const middle = unit(points.reduce((sum, v) => sum.map((x, i) => x + v[i]), [0, 0, 0]));
  const east = unit(cross([0, 0, 1], middle));
  const north = cross(middle, east);
  const flat = (v) => [-dot(east, v), -dot(north, v)].map((x) => x / (1 + dot(middle, v)));
  const [xs, ys] = [0, 1].map((k) => points.map((v) => flat(v)[k]));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // (A small one isn't blown up so far that no other stars are around it.)
  const scale = Math.min((SIZE - 2 * ROOM) / Math.max(x1 - x0, y1 - y0), 2300);
  const place = (v) => flat(v).map((x, k) => Math.round(SIZE / 2 + (x - (k ? y0 + y1 : x0 + x1) / 2) * scale));

  const own = [];
  const others = [];
  for (let i = 0; i < stars.count; i++) {
    const v = star(i);
    const magnitude = stars.magnitudes[i];
    if (dot(v, middle) < 0) continue;
    const corner = points.some((p) => dot(v, p) > 0.99998);
    const [x, y] = place(v);
    if (x < 3 || y < 3 || x > SIZE - 3 || y > SIZE - 3 || (!corner && magnitude > FAINTEST)) continue;
    (corner ? own : others).push(x, y, Math.round(magnitude * 10));
  }
  out[id] = { name, meaning, lines: lines.map((l) => l.flatMap(place)), own, others };
}
process.stdout.write("{\n" + Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n}\n");
