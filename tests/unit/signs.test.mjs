// The site brings its own little signs (✦ → ✎), so that they look the same on
// every device: app/fonts/signs.woff2, drawn by app/fonts/make-signs.py.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const range = read("app/layout.tsx").match(/"(U\+[^"]+)"/)[1];
const inRange = new Set(
  range.split(", ").flatMap((part) => {
    const [from, to = from] = part.slice(2).split("-").map((code) => parseInt(code, 16));
    return Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i));
  })
);

test("the signs that are drawn are the ones the page asks the font for", () => {
  const drawn = [...read("app/fonts/make-signs.py").split("\nSIGNS = {")[1].matchAll(/^ {4}"(.)": /gmu)].map((m) => m[1]);
  assert.ok(drawn.length > 40);
  assert.deepEqual([...inRange].sort(), drawn.sort());
});

test("every sign on the site is one of them", () => {
  const missing = [];
  for (const folder of ["app", "lib"]) {
    for (const f of fs.readdirSync(path.join(root, folder), { recursive: true })) {
      if (!/\.(tsx?|css)$/.test(f)) continue;
      // Arrows, shapes, stars and so on. Not the coloured ones, which every device has.
      for (const [sign] of read(`${folder}/${f}`).matchAll(/(?!\p{Emoji_Presentation})[\u2190-\u21ff\u2300-\u24ff\u25a0-\u27bf\u2900-\u29ff\u2b00-\u2bff](?!\ufe0f)/gu)) {
        if (!inRange.has(sign)) missing.push(`${folder}/${f}: ${sign}`);
      }
    }
  }
  assert.deepEqual([...new Set(missing)], []);
});
