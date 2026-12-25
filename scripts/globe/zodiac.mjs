// The twelve constellations of the zodiac as small drawings for /divination,
// made from the site's own star files:
//   node --import ./tests/support/site-modules.mjs scripts/globe/zodiac.mjs > lib/divination/zodiac-figures.json
import fs from "node:fs";
import path from "node:path";

const { readStars, readFigures } = await import(path.resolve("lib/astronomy/stars.ts"));

const FILES = "public/globe/1";
const SIGNS = {
  Aries: "Ari", Taurus: "Tau", Gemini: "Gem", Cancer: "Cnc", Leo: "Leo", Virgo: "Vir",
  Libra: "Lib", Scorpio: "Sco", Sagittarius: "Sgr", Capricorn: "Cap", Aquarius: "Aqr", Pisces: "Psc",
};

const file = fs.readFileSync(`${FILES}/stars.bin`);
const stars = readStars(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const sky = JSON.parse(fs.readFileSync(`${FILES}/sky.json`, "utf8"));
const figures = readFigures(sky);

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => v.map((x) => x / Math.hypot(...v));
const star = (i) => [...stars.places.subarray(i * 3, i * 3 + 3)];
const isAt = (v, i) => dot(v, star(i)) > 0.99998;
const round = (n) => Math.round(n * 10) / 10;

const out = {};
for (const [sign, id] of Object.entries(SIGNS)) {
  const { lines } = figures.find((f) => f.id === id);
  const points = lines.flat();

  // Flat, as one sees it: north up, east to the left.
  const middle = unit(points.reduce((sum, v) => sum.map((x, i) => x + v[i]), [0, 0, 0]));
  const east = unit(cross([0, 0, 1], middle));
  const north = cross(middle, east);
  const flat = (v) => [-dot(east, v), -dot(north, v)].map((x) => x / (1 + dot(middle, v)));

  // Fitted into 200 × 130, with some room around it.
  const [xs, ys] = [0, 1].map((k) => points.map((v) => flat(v)[k]));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(150 / (x1 - x0), 100 / (y1 - y0));
  const place = (v) => {
    const [x, y] = flat(v);
    return [round(100 + (x - (x0 + x1) / 2) * scale), round(65 + (y - (y0 + y1) / 2) * scale)];
  };

  // Each corner is a star; the brighter, the bigger.
  const corners = new Map();
  for (const v of points) {
    const at = place(v);
    if (corners.has(at.join())) continue;
    let magnitude = 5;
    for (let i = 0; i < stars.count; i++) if (isAt(v, i)) magnitude = Math.min(magnitude, stars.magnitudes[i]);
    corners.set(at.join(), [...at, round(Math.max(1.1, 4.4 - 0.75 * magnitude))]);
  }

  // The brightest of them that has a name.
  const [named] = sky.stars
    .filter(([i]) => points.some((v) => isAt(v, i)))
    .sort(([a], [b]) => stars.magnitudes[a] - stars.magnitudes[b]);

  out[sign] = {
    lines: lines.map((l) => "M" + l.map((v) => place(v).join(" ")).join("L")).join(""),
    stars: [...corners.values()],
    ...(named ? { named: [named[1], ...place(star(named[0]))] } : {}),
  };
}
process.stdout.write("{\n" + Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n}\n");
