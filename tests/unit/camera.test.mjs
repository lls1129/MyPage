import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { calm, faceOf, sameFace } from "@/lib/camera/face";
import { cardFor } from "@/lib/camera/frames";
import { BEHINDS, FRAMES, LOOKS, needsFace, needsPerson, NOTHING, TOUCHES, WEARS } from "@/lib/camera/looks";
import { findSky } from "@/lib/camera/sky";

const root = path.resolve(import.meta.dirname, "../..");

/** A picture from a drawing: b blue, d dark blue, c cloud, s stone, g grass, w warm wall. */
const COLORS = { b: [110, 160, 215], d: [28, 62, 104], c: [225, 228, 232], s: [150, 128, 104], g: [70, 110, 50], w: [240, 190, 130] };
function picture(rows, big = 6) {
  const [w, h] = [rows[0].length * big, rows.length * big];
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set([...COLORS[rows[Math.floor(y / big)][Math.floor(x / big)]], 255], (y * w + x) * 4);
  const sky = findSky(px, w, h);
  return rows.map((row, r) => [...row].map((_, c) => (sky[(r * big + 3) * w + c * big + 3] ? "#" : ".")).join(""));
}

test("the sky ends where a tower begins", () => {
  assert.deepEqual(picture(["bbbbbbbb", "bbbssbbb", "bbbssbbb", "bbbssbbb", "gggggggg"]), ["########", "###..###", "###..###", "###..###", "........"]);
});
test("a dark blue sky is one, too, and clouds belong to it when they come softly", () => {
  assert.deepEqual(picture(["dddddddd", "dddsdddd", "gggggggg"]), ["########", "###.####", "........"]);
});
test("a wall isn't a sky, nor is a light spot at the top", () => {
  assert.deepEqual(picture(["ssssssss", "ssssssss", "gggggggg"]).join(""), ".".repeat(24));
  const rows = Array.from({ length: 12 }, () => "g".repeat(12));
  rows[0] = "gggggbgggggg";
  assert.ok(!picture(rows).join("").includes("#"));
});
test("pale marble below a blue sky isn't a cloud, however soft its edge is", () => {
  // Row by row a little creamier, so that no single step is large.
  const [w, h] = [20, 40];
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(y < 9 ? [110, 160, 215, 255] : y < 10 ? [168, 195, 220, 255] : [215, 220 - Math.min(10, y - 10), 225 - Math.min(30, (y - 10) * 2), 255], (y * w + x) * 4);
  const sky = findSky(px, w, h);
  assert.equal(sky[12 * w + 5], 255, "the cloud");
  assert.equal(sky[30 * w + 5], 0, "the wall");
});
test("what's below something isn't reached from above", () => {
  // Blue water under a wall.
  assert.deepEqual(picture(["bbbbbb", "ssssss", "bbbbbb"]), ["######", "......", "......"]);
});

/** 478 points of a face that looks straight ahead. */
function points({ tilt = 0, turn = 0, mouth = 0 } = {}) {
  const p = Array.from({ length: 478 }, () => ({ x: 200, y: 200 }));
  const put = (i, x, y) => (p[i] = { x: 200 + x * Math.cos(tilt) - y * Math.sin(tilt), y: 200 + x * Math.sin(tilt) + y * Math.cos(tilt) });
  put(234, -50, 0); put(454, 50, 0); put(33, -30, -10); put(133, -14, -10); put(362, 14, -10); put(263, 30, -10);
  put(10, 0, -60); put(152, 0, 60); put(1, turn * 50, 8); put(13, 0, 30 - mouth); put(14, 0, 30 + mouth); put(78, -15, 30); put(308, 15, 30);
  return p;
}

test("a face: how it leans, where it looks, and whether the mouth is open", () => {
  const f = faceOf(points());
  assert.ok(Math.abs(f.tilt) < 1e-9 && Math.abs(f.turn) < 1e-9 && f.open === 0);
  assert.equal(Math.round(f.size), 100);
  assert.ok(f.eyes[0].x < f.eyes[1].x, "left is left in the picture");
  assert.ok(Math.abs(faceOf(points({ tilt: 0.4 })).tilt - 0.4) < 1e-9);
  assert.ok(Math.abs(faceOf(points({ tilt: 0.4, turn: -0.5 })).turn + 0.5) < 1e-9);
  assert.ok(faceOf(points({ mouth: 9 })).open > 0.9);
});
test("small trembling is smoothed, a jump isn't", () => {
  const before = points();
  const near = before.map((q) => ({ x: q.x + 2, y: q.y }));
  const far = before.map((q) => ({ x: q.x + 90, y: q.y }));
  const step = calm(before, near)[1].x - before[1].x;
  assert.ok(step > 0.5 && step < 2, String(step));
  assert.equal(calm(before, far), far);
  assert.equal(calm(undefined, near), near);
});
test("two faces keep their own past", () => {
  const [a, b] = [points(), points().map((q) => ({ x: q.x + 300, y: q.y }))];
  const now = b.map((q) => ({ x: q.x + 3, y: q.y }));
  assert.equal(sameFace([a, b], now), b);
  assert.equal(sameFace([a], now), undefined);
});

test("a frame goes around the picture and hides nothing of it", () => {
  for (const { id } of FRAMES)
    for (const [w, h] of [[900, 1200], [1200, 900], [700, 700]]) {
      const c = cardFor(id, w, h);
      assert.ok(c.pw === w && c.ph === h && c.x >= 0 && c.y >= 0 && c.x + w <= c.w && c.y + h <= c.h, `${id} ${w}x${h}`);
      assert.equal(c.w === w && c.h === h, id === "none");
    }
});
test("every choice has its own name, and the first one is nothing at all", () => {
  for (const list of [WEARS, TOUCHES, LOOKS, BEHINDS, FRAMES]) {
    assert.equal(new Set(list.map((x) => x.id)).size, list.length);
    assert.equal(new Set(list.map((x) => x.name)).size, list.length);
  }
  assert.deepEqual([WEARS, TOUCHES, LOOKS, BEHINDS, FRAMES].map((l) => l[0].id), [NOTHING.wear, NOTHING.touch, NOTHING.look, NOTHING.behind, NOTHING.frame]);
});
test("the finders are only needed for what needs them", () => {
  assert.ok(!needsFace(NOTHING) && !needsPerson(NOTHING) && !needsFace({ ...NOTHING, look: "night", frame: "film" }));
  assert.ok(needsFace({ ...NOTHING, wear: "bear" }) && needsFace({ ...NOTHING, touch: "soft" }) && !needsFace({ ...NOTHING, touch: "soft", touchMuch: 0 }));
  assert.ok(needsPerson({ ...NOTHING, behind: "blur" }));
});
test("the finder's files report to nobody", () => {
  // Later versions of that library send its maker how they are used.
  for (const f of ["vision.mjs", "vision_wasm_internal.js"]) {
    const text = fs.readFileSync(path.join(root, "public/face/1", f), "utf8");
    assert.ok(!/odml\.pa|\/v1\/log|sendBeacon|x-goog-api-key/.test(text), f);
  }
});
