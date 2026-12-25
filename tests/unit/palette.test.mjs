// Every shade the site uses is in its palette (app/globals.css). Tailwind has
// a "pink-300" of its own: it would show up in place of a missing one, and
// stay pink in the green theme.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "../..");
const NAMES = "red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|lavender|skynavy";

test("only shades from the palette are used", () => {
  const css = fs.readFileSync(path.join(root, "app/globals.css"), "utf8");
  const palette = new Set([...css.split("/* Fonts")[0].matchAll(/--color-([a-z]+-\d+):/g)].map((m) => m[1]));
  assert.ok(palette.size > 20);
  const strange = [];
  for (const folder of ["app", "lib"]) {
    for (const f of fs.readdirSync(path.join(root, folder), { recursive: true })) {
      if (!/\.(tsx?|css)$/.test(f)) continue;
      const text = fs.readFileSync(path.join(root, folder, f), "utf8");
      for (const m of text.matchAll(new RegExp(`(?:-|--color-)((?:${NAMES})-(?:50|[1-9]00|950))\\b`, "g"))) {
        if (!palette.has(m[1])) strange.push(`${folder}/${f}: ${m[1]}`);
      }
    }
  }
  assert.deepEqual([...new Set(strange)], []);
});
