// What a wish may be, and where it floats (lib/wishes.ts).

import assert from "node:assert/strict";
import test from "node:test";
import { cleanWish, cleanWisher, colorOf, floats, IN_THE_SKY, MAX_WISH, MAX_WISHER, shapeOf, waitingText, wishProblem } from "../../lib/wishes.ts";

test("a wish is one line", () => {
  assert.equal(cleanWish("  snow \n\n and\ttea\u202E "), "snow and tea");
  assert.equal(cleanWisher("🌷".repeat(100)), "🌷".repeat(MAX_WISHER));
  assert.equal(cleanWisher(" \u0007 "), "");
});

test("something has to be there, and not too much of it", () => {
  assert.equal(wishProblem("茶"), null);
  assert.equal(wishProblem("🌷".repeat(MAX_WISH)), null, "a flower is one letter");
  assert.match(wishProblem("x".repeat(MAX_WISH + 1)), /1 letter more/);
  for (const nothing of ["", " ", "\u200b"]) assert.match(wishProblem(nothing), /wish for/);
});

test("only shapes and colors that exist", () => {
  assert.deepEqual([shapeOf("star"), shapeOf("<b>"), shapeOf(undefined)], ["star", "lantern", "lantern"]);
  assert.deepEqual([colorOf("sky"), colorOf("constructor"), colorOf(null)], ["sky", "rose", "rose"]);
});

test("what waits, in words", () => {
  assert.equal(waitingText(0, 0), null);
  assert.equal(waitingText(1, 0), "1 comment waiting for you");
  assert.equal(waitingText(2, 1), "2 comments and 1 wish waiting for you");
  assert.equal(waitingText(0, 3), "3 wishes waiting for you");
});

test("a full sky: nobody hides behind somebody else, on any screen", () => {
  const ids = Array.from({ length: 40 }, (_, i) => `0000000${i}-aaaa-4bbb-8ccc-${i}`);
  for (let from = 0; from + IN_THE_SKY <= ids.length; from += 5) {
    const sky = ids.slice(from, from + IN_THE_SKY).map((id, n) => floats(id, n));
    // A phone's sky is about 340 × 380, a laptop's 880 × 410.
    for (const [which, w, h, wide, high] of [["narrow", 340, 380, 40, 46], ["wide", 880, 410, 60, 66]]) {
      for (const [i, a] of sky.entries()) {
        assert.ok(a[which].x > 6 && a[which].x < 94 && a[which].y > 4 && a[which].y < 96, `${which} ${i} is inside`);
        for (const b of sky.slice(i + 1)) {
          const [dx, dy] = [Math.abs(a[which].x - b[which].x) * w * 0.01, Math.abs(a[which].y - b[which].y) * h * 0.01];
          assert.ok(dx > wide || dy > high, `${which}: ${dx.toFixed()} and ${dy.toFixed()} apart`);
        }
      }
    }
  }
  assert.deepEqual(floats(ids[3], 3), floats(ids[3], 3), "always in the same place");
});
