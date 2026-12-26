// The rules of the first six games at /games.

import assert from "node:assert/strict";
import test from "node:test";
import { GAMES } from "@/lib/games/list";
import { FULL, highest, isStuck, MOONS, push, readSky, SIDE, startSky } from "@/lib/games/moons";
import { deal, isDone, isFound, turn } from "@/lib/games/pairs";
import { beside, gapOf, isWhole, mixed, slide, whole } from "@/lib/games/puzzle";
import { shuffled } from "@/lib/games/random";
import { ALL, FACTS, FAMOUS, questions, shapeOf } from "@/lib/games/shapes";
import { GROUND, HEARTS, REACH, RIM, startFall, step, timesFor, WIDTH } from "@/lib/games/starfall";
import { areNeighbours, bite, COLUMNS, freshPlate, hint, KINDS, ROWS, runs, starsFor, stirred, swapped } from "@/lib/games/sweets";

/** Chance that is the same each time. */
function chance(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

test("shuffling loses nothing, and every order comes up", () => {
  const seen = new Map();
  for (let i = 1; i <= 6000; i++) {
    const order = shuffled(["a", "b", "c"], chance(i * 7919)).join("");
    seen.set(order, (seen.get(order) ?? 0) + 1);
  }
  assert.equal(seen.size, 6);
  for (const n of seen.values()) assert.ok(n > 800 && n < 1200, `${n}`);
});

/* ---- moonrise ---- */

/** "1 1 . 2 / …" as a board, and back. */
const board = (text) => ({ score: 0, lastId: 99, moons: text.split(/[\s/]+/).flatMap((c, at) => (c === "." ? [] : [{ id: at + 1, level: +c, at }])) });
const written = (sky, without = []) => {
  const cells = Array(SIDE * SIDE).fill(".");
  for (const m of sky.moons) if (m.now !== "gone" && !without.includes(m.now)) cells[m.at] = m.level;
  return Array.from({ length: SIDE }, (_, r) => cells.slice(r * SIDE, (r + 1) * SIDE).join(" ")).join(" / ");
};

test("moons slide to the side, and equal ones become the next", () => {
  const before = board("1 1 . 2 / . 3 . 3 / 2 2 2 2 / . . . 5");
  assert.equal(written(push(before, "left"), ["new"]), "2 2 . . / 4 . . . / 3 3 . . / 5 . . .");
  assert.equal(written(push(before, "right"), ["new"]), ". . 2 2 / . . . 4 / . . 3 3 / . . . 5");
  // Three of them: the two that are nearer to the side.
  assert.equal(written(push(board("1 1 1 . / . . . . / . . . . / . . . ."), "right"), ["new"]), ". . 1 2 / . . . . / . . . . / . . . .");
  assert.equal(written(push(board("1 . . . / 1 . . . / 2 . . . / . . . ."), "up"), ["new"]), "2 . . . / 2 . . . / . . . . / . . . .");
  assert.equal(written(push(board("1 . . . / 1 . . . / 2 . . . / . . . ."), "down"), ["new"]), ". . . . / . . . . / 2 . . . / 2 . . .");
  assert.equal(push(board("1 2 . . / . . . . / . . . . / . . . ."), "left"), null, "nothing moves, so nothing new comes");
  assert.equal(push(before, "left").score, 4 + 16 + 8 + 8);
});

test("a game of moons: one new one each time, never two in one place, until nothing goes", () => {
  for (let seed = 1; seed <= 25; seed++) {
    const random = chance(seed * 104729);
    let sky = startSky(random);
    assert.equal(sky.moons.length, 2);
    for (let i = 0; !isStuck(sky); i++) {
      assert.ok(i < 5000);
      const next = ["left", "down", "right", "up"].map((w) => push(sky, w, random)).find(Boolean);
      const there = next.moons.filter((m) => m.now !== "gone");
      assert.equal(new Set(there.map((m) => m.at)).size, there.length);
      assert.equal(new Set(next.moons.map((m) => m.id)).size, next.moons.length);
      assert.equal(next.moons.filter((m) => m.now === "new").length, 1);
      const shine = (s) => s.moons.filter((m) => m.now !== "gone" && m.now !== "new").reduce((a, m) => a + 2 ** m.level, 0);
      assert.equal(shine(next), shine({ moons: sky.moons.map(({ id, level, at, now }) => ({ id, level, at, now: now === "gone" ? now : undefined })) }));
      sky = next;
    }
    assert.ok(highest(sky) >= 4 && sky.moons.filter((m) => m.now !== "gone").length === SIDE * SIDE);
  }
  assert.equal(MOONS[FULL - 1].name, "full moon");
  assert.equal(push(board("12 12 . . / . . . . / . . . . / . . . ."), "left"), null, "nothing comes after the last one");
});

test("a board that was kept comes back, and nonsense doesn't", () => {
  const sky = push(startSky(chance(5)), "left", chance(6)) ?? startSky(chance(5));
  const back = readSky(JSON.parse(JSON.stringify(sky)));
  assert.equal(written(back), written(sky));
  assert.equal(back.score, sky.score);
  for (const bad of [null, 3, {}, { moons: [], score: 0, lastId: 0 }, { moons: [{ id: 1, level: 99, at: 0 }], score: 0, lastId: 1 }, { moons: [{ id: 1, level: 1, at: 16 }], score: 0, lastId: 1 }, { moons: [{ id: 1, level: 1, at: 3 }, { id: 2, level: 1, at: 3 }], score: 0, lastId: 2 }, { moons: [{ id: 1, level: 1, at: 3 }], score: "x", lastId: 2 }])
    assert.equal(readSky(bad), null, JSON.stringify(bad));
});

/* ---- in pieces ---- */

test("pieces slide into the gap, also several at once", () => {
  assert.deepEqual(slide(whole(3), 3, 7), [0, 1, 2, 3, 4, 5, 6, 8, 7]);
  assert.deepEqual(slide(whole(3), 3, 6), [0, 1, 2, 3, 4, 5, 8, 6, 7]);
  assert.deepEqual(slide(whole(3), 3, 2), [0, 1, 8, 3, 4, 2, 6, 7, 5]);
  assert.equal(slide(whole(3), 3, 4), null);
  assert.equal(slide(whole(3), 3, 8), null);
  assert.equal(beside(whole(3), 3, "left"), null, "nothing is to the right of the gap");
  assert.equal(beside(whole(3), 3, "right"), 7);
  assert.equal(beside(whole(3), 3, "down"), 5);
});

test("a mixed picture can always be put together again", () => {
  for (const side of [3, 4]) {
    for (let seed = 1; seed <= 200; seed++) {
      const pieces = mixed(side, chance(seed * 7907));
      assert.ok(!isWhole(pieces));
      assert.deepEqual([...pieces].sort((a, b) => a - b), whole(side));
      // The old rule: swaps needed, and how far the gap is from its corner, are both even or both odd.
      const at = [...pieces];
      let swaps = 0;
      for (let i = 0; i < at.length; i++) {
        for (; at[i] !== i; swaps++) {
          const j = at[i];
          [at[i], at[j]] = [at[j], j];
        }
      }
      const gap = gapOf(pieces);
      const far = side - 1 - Math.floor(gap / side) + (side - 1 - (gap % side));
      assert.equal(swaps % 2, far % 2, `${side}: ${pieces}`);
    }
  }
});

/* ---- two of a kind ---- */

test("cards: two of each, and only equal ones stay", () => {
  const table = deal(8, chance(3));
  assert.deepEqual([...table.cards].sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i >> 1));
  const t = { cards: [0, 1, 0, 1], open: [], found: [], tries: 0 };
  const one = turn(t, 0);
  assert.deepEqual([one.open, one.tries], [[0], 0]);
  assert.equal(turn(one, 0), one, "the same card twice is nothing");
  const wrong = turn(one, 1);
  assert.deepEqual([wrong.open, wrong.found, wrong.tries], [[0, 1], [], 1]);
  const next = turn(wrong, 0);
  assert.deepEqual([next.open, next.tries], [[0], 1], "the next card turns the two back");
  const right = turn(next, 2);
  assert.deepEqual([right.open, right.found, right.tries], [[], [0], 2]);
  assert.equal(turn(right, 0), right, "found ones stay");
  assert.ok(isFound(right, 2) && !isFound(right, 1) && !isDone(right));
  assert.ok(isDone(turn(turn(right, 1), 3)));
});

/* ---- sweet swap ---- */

const plate = (rows) => rows.join("").split("").map((c, i) => ({ id: 1000 + i, kind: +c }));

test("sweets: three in a row are found, also four and crossing ones", () => {
  assert.equal(COLUMNS * ROWS, 49);
  const p = plate(["1110234", "0234501", "2345012", "4501234", "5012345", "0123450", "1234501"]);
  assert.deepEqual(runs(p), [[0, 1, 2]]);
  const cross = plate(["1110234", "1234501", "1345012", "4501234", "5012345", "0123450", "1234501"]);
  assert.deepEqual(runs(cross), [[0, 1, 2], [0, 7, 14]]);
  const b = bite(cross, 1);
  assert.equal(b.eaten.size, 5);
  assert.equal(b.points, 50);
  assert.equal(b.plate.filter((s) => s.sparkling).length, 1, "crossing rows leave a sparkling one");
  assert.equal(b.plate[14].sparkling, true, "which falls down like all others");
});

test("four in a row leave a sparkling one, and that takes a row and a column along", () => {
  const p = plate(["0123450", "1234501", "2222012", "4501234", "5012345", "0123450", "1234501"]);
  const b = bite(p, 1, [16, 23]);
  assert.ok(b.plate[16].sparkling && b.plate[16].kind === 2, "it lies where the swap was");
  const full = plate(["0123450", "1234501", "2225012", "4501234", "5012345", "0123450", "1234501"]);
  full[15].sparkling = true;
  const all = bite(full, 2);
  assert.equal(all.eaten.size, COLUMNS + ROWS - 1);
  assert.equal(all.points, 13 * 10 * 2);
});

test("a fresh plate has nothing in a row, but something to swap; and it goes on until it is quiet", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const random = chance(seed * 15485863);
    let p = freshPlate(random);
    assert.equal(runs(p).length, 0);
    for (let n = 0; n < 25; n++) {
      const move = hint(p);
      if (!move) {
        const kinds = (x) => x.map((s) => s.id).sort().join();
        const next = stirred(p, random);
        assert.ok(hint(next) && !runs(next).length && (kinds(next) === kinds(p) || next.length === 49));
        p = next;
        continue;
      }
      assert.ok(areNeighbours(...move));
      p = swapped(p, ...move);
      let turn = 1;
      for (let b; (b = bite(p, turn, turn === 1 ? move : [], random)); turn++) {
        assert.ok(turn < 60);
        assert.equal(b.plate.length, 49);
        assert.equal(new Set(b.plate.map((s) => s.id)).size, 49, "every sweet is there once");
        assert.ok(b.plate.every((s) => s.kind >= 0 && s.kind < KINDS && !b.eaten.has(s.id)));
        // Whoever fell came from above, and everybody else stayed.
        b.plate.forEach((s, i) => {
          const was = p.findIndex((x) => x.id === s.id);
          if (was >= 0) assert.equal(i - was, (b.fell.get(s.id) ?? 0) * COLUMNS);
          else if (!s.sparkling) assert.ok(b.fell.get(s.id) > Math.floor(i / COLUMNS));
        });
        p = b.plate;
      }
      assert.ok(turn > 1);
    }
  }
  assert.deepEqual([0, 1199, 1200, 2000, 5000].map(starsFor), [0, 0, 1, 2, 3]);
});

/* ---- starfall ---- */

const still = { to: null, walk: 0 };
const with1 = (kind, x = 200, y = 380) => ({ ...startFall(), next: 99, things: [{ id: 1, kind, x, y, speed: 200, spin: 0 }] });
const run = (fall, seconds, wish = still, random = () => 0.5) => {
  const all = [];
  for (let t = 0; t < seconds; t += 1 / 60) all.push(...step(fall, 1 / 60, wish, random).map((h) => h.what));
  return all;
};

test("starfall: what the basket catches counts, and rain hurts", () => {
  const star = with1("star");
  assert.deepEqual(run(star, 1), ["caught"]);
  assert.deepEqual([star.score, star.streak, star.hearts, star.things.length], [1, 1, HEARTS, 0]);
  const bright = with1("bright");
  run(bright, 1);
  assert.equal(bright.score, 5);
  const wet = { ...with1("rain"), streak: 12 };
  assert.deepEqual(run(wet, 1), ["wet"]);
  assert.deepEqual([wet.score, wet.streak, wet.hearts], [0, 0, HEARTS - 1]);
  const last = { ...with1("rain"), hearts: 1 };
  assert.deepEqual(run(last, 1), ["wet", "over"]);
  assert.ok(last.over);
  assert.deepEqual(run(last, 1), [], "and then it's over");
  const beside = { ...with1("star", 200 + REACH + 20), streak: 12 };
  assert.deepEqual(run(beside, 1), ["missed"]);
  assert.deepEqual([beside.score, beside.streak, beside.hearts], [0, 0, HEARTS], "a star that falls costs only the row");
  const heart = { ...with1("heart"), hearts: 1 };
  run(heart, 1);
  assert.equal(heart.hearts, 2);
  assert.deepEqual([0, 9, 10, 25, 400].map(timesFor), [1, 1, 2, 3, 4]);
});

test("starfall: the cat follows a finger or walks by keys, and stays on the stage", () => {
  const a = { ...startFall(), next: 99 };
  run(a, 1, { to: 300, walk: 0 });
  assert.equal(a.cat, 300);
  run(a, 3, { to: null, walk: -1 });
  assert.equal(a.cat, REACH);
  run(a, 3, { to: 9999, walk: 0 });
  assert.equal(a.cat, WIDTH - REACH);
});

test("starfall: a beginner can play for a while", () => {
  // Somebody who looks three times a second, runs to the next star and keeps away from the rain.
  const times = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    const random = chance(seed * 48271);
    const fall = startFall();
    let to = 200;
    for (let i = 0; i < 60 * 120 && !fall.over; i++) {
      if (i % 20 === 0) {
        const until = (t) => (RIM - t.y) / t.speed;
        const soon = fall.things.filter((t) => t.y < RIM && until(t) < 1.1).sort((a, b) => until(a) - until(b));
        const dry = (x) => soon.every((t) => t.kind !== "rain" || t.y < RIM - 120 || Math.abs(t.x - x) > REACH + 14);
        const star = soon.find((t) => t.kind !== "rain" && dry(t.x));
        const spots = Array.from({ length: 20 }, (_, n) => REACH + n * 17).sort((a, b) => Math.abs(a - fall.cat) - Math.abs(b - fall.cat));
        to = star?.x ?? [fall.cat, ...spots].find(dry) ?? fall.cat;
      }
      step(fall, 1 / 60, { to, walk: 0 }, random);
    }
    assert.ok(fall.score > fall.time, `${fall.score} points in ${fall.time} s`);
    return Math.round(fall.time);
  });
  assert.ok(Math.min(...times) > 30 && times.filter((t) => t > 60).length >= 6, times.join());
});

/* ---- star shapes ---- */

test("star shapes: ten different ones, the right name is always there, and all have a line about them", () => {
  for (const from of [FAMOUS, ALL]) {
    const round = questions(from, chance(11));
    assert.equal(round.length, 10);
    assert.equal(new Set(round.map((q) => q.shape)).size, 10);
    for (const q of round) assert.ok(q.names.length === 4 && new Set(q.names).size === 4 && q.names.includes(q.shape) && q.names.every((n) => from.includes(n)));
  }
  assert.deepEqual(Object.keys(FACTS).sort(), [...ALL].sort());
  for (const id of ALL) {
    const { lines, own, others } = shapeOf(id);
    const inside = (list, step) => list.every((n, i) => i % step === 2 || (n >= 0 && n <= 320));
    assert.ok(lines.every((l) => l.length >= 4 && l.length % 2 === 0 && inside(l, 2)) && own.length >= 12 && inside(own, 3) && inside(others, 3), id);
  }
});

test("every game has a name, a line and a folder", async () => {
  const fs = await import("node:fs");
  assert.equal(new Set(GAMES.map((g) => g.slug)).size, 12);
  for (const g of GAMES) assert.ok(g.name && g.line.length > 20 && fs.existsSync(new URL(`../../app/games/${g.slug}/page.tsx`, import.meta.url)), g.slug);
});
