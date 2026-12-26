// The rules of the six games that came later: yarn, tea, longcat, quilt, naps
// and melody.

import assert from "node:assert/strict";
import test from "node:test";
import * as cat from "@/lib/games/longcat";
import * as melody from "@/lib/games/melody";
import * as naps from "@/lib/games/naps";
import * as quilt from "@/lib/games/quilt";
import * as tea from "@/lib/games/tea";
import * as yarn from "@/lib/games/yarn";

/** Chance that is the same each time. */
function chance(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/* ---- yarn and cats ---- */

test("every tangle can be solved, and fills the board", () => {
  for (const { side, colours } of yarn.LEVELS) {
    for (let seed = 1; seed <= 40; seed++) {
      const { yarn: y, solution } = yarn.tangle(side, colours, chance(seed * 7919));
      assert.equal(y.ends.length, colours);
      assert.equal(new Set(y.ends.flat()).size, colours * 2);
      assert.equal(new Set(solution.flat()).size, side * side);
      for (const [ball, sleeper] of y.ends) assert.ok(!yarn.beside(side, ball, sleeper), "no ball lies right beside its cat");
      // Led by hand, spot by spot, it is done.
      let threads = yarn.noThreads(y);
      assert.ok(!yarn.isDone(y, threads));
      solution.forEach((way, c) => {
        const held = yarn.grab(y, threads, way[0]);
        assert.equal(held.colour, c);
        threads = held.threads;
        for (const spot of way.slice(1)) threads = yarn.lead(y, threads, c, spot) ?? assert.fail("a step that should go");
        assert.ok(yarn.isJoined(y, threads, c));
      });
      assert.ok(yarn.isDone(y, threads));
    }
  }
});

test("threads go back, get cut, and don't cross balls and cats", () => {
  // 0 . . 0
  // 1 . . 1
  // . . . .
  // . . . .
  const y = { side: 4, ends: [[0, 3], [4, 7]] };
  let t = yarn.leadTo(y, yarn.grab(y, yarn.noThreads(y), 0).threads, 0, 2);
  assert.deepEqual(t, [[0, 1, 2], []]);
  assert.deepEqual(yarn.lead(y, t, 0, 1), [[0, 1], []], "back along itself");
  assert.equal(yarn.lead(y, t, 0, 10), null, "not a neighbour");
  assert.equal(yarn.lead(y, [[0], []], 0, 4), null, "another one's ball");
  t = yarn.lead(y, t, 0, 3);
  assert.ok(yarn.isJoined(y, t, 0));
  assert.equal(yarn.lead(y, t, 0, 7), null, "it has arrived");
  t = yarn.leadTo(y, yarn.grab(y, t, 4).threads, 1, 5);
  assert.deepEqual(yarn.lead(y, t, 1, 1), [[0], [4, 5, 1]], "it cuts the thread that lies there");
  assert.deepEqual(yarn.grab(y, t, 2), { colour: 0, threads: [[0, 1, 2], [4, 5]] }, "a thread can be taken up in the middle");
  assert.equal(yarn.grab(y, t, 12), null, "nothing lies there");
  assert.ok(!yarn.isDone(y, [[0, 1, 2, 3], [4, 5, 6, 7]]), "all joined, but spots are left");
});

/* ---- tea shop ---- */

test("tea goes onto the same flavour or into an empty cup", () => {
  const cups = [[0, 1, 1], [1], [], [2, 2, 2, 2], [1, 0]];
  assert.equal(tea.pourable(cups, 0, 1), 2);
  assert.deepEqual(tea.pour(cups, 0, 1).slice(0, 2), [[0], [1, 1, 1]]);
  assert.deepEqual(tea.pour(cups, 0, 2)[2], [1, 1]);
  assert.equal(tea.pour(cups, 0, 4), null, "another flavour");
  assert.equal(tea.pour(cups, 0, 3), null, "a full cup");
  assert.equal(tea.pour(cups, 2, 0), null, "an empty one");
  assert.equal(tea.pour(cups, 1, 1), null, "itself");
  assert.deepEqual(tea.pour([[0, 1, 1], [2, 1, 1, ], [1, 1, 1]], 0, 2), [[0, 1], [2, 1, 1], [1, 1, 1, 1]], "only as much as there's room for");
  assert.ok(tea.isDone([[1, 1, 1, 1], []]));
  assert.ok(!tea.isDone([[1, 1, 1], [1]]));
});

test("every level can be sorted, and the way that is found works", () => {
  for (let level = 1; level <= 30; level++) {
    const cups = tea.deal(level, chance(level * 104729));
    assert.equal(cups.length, tea.flavoursAt(level) + 2);
    let now = cups;
    const way = tea.solve(cups);
    assert.ok(way.length <= tea.flavoursAt(level) * 6, `${way.length} pours for level ${level}`);
    for (const [from, to] of way) now = tea.pour(now, from, to) ?? assert.fail("a pour that should go");
    assert.ok(tea.isDone(now));
  }
  assert.equal(tea.flavoursAt(1), 3);
  assert.equal(tea.flavoursAt(500), tea.FLAVOURS.length);
});

test("a kept tea shop is read again, and nonsense isn't", () => {
  const first = tea.deal(4, chance(5));
  const cups = tea.pour(first, ...tea.solve(first)[0]);
  assert.deepEqual(tea.readTea(JSON.parse(JSON.stringify({ level: 4, cups, first }))), { level: 4, cups, first });
  for (const v of [null, 5, {}, { level: 0, cups, first }, { level: 4, cups: [[99], [], []], first }, { level: 4, cups: cups.slice(1), first }]) assert.equal(tea.readTea(v), null);
});

/* ---- long cat ---- */

const at = (x, y) => y * cat.COLUMNS + x;
const quiet = (more) => ({ body: [at(5, 5), at(4, 5), at(3, 5)], way: "right", turns: [], fish: at(0, 12), gold: null, eaten: 0, points: 0, grows: 0, over: "", ...more });

test("the cat walks, eats, and gets longer", () => {
  let now = cat.step(quiet(), false).cat;
  assert.deepEqual(now.body, [at(6, 5), at(5, 5), at(4, 5)]);
  let step = cat.step({ ...now, fish: at(7, 5) }, false, chance(3));
  assert.equal(step.happened, "fish");
  assert.equal(step.cat.body.length, 3);
  now = cat.step(step.cat, false).cat;
  assert.equal(now.body.length, 4);
  assert.equal(now.points, 1);
  assert.ok(!now.body.includes(step.cat.fish));
  step = cat.step(quiet({ gold: { at: at(6, 5), steps: 3 } }), false);
  assert.equal(step.happened, "gold");
  assert.equal(step.cat.points, 5);
  assert.equal(cat.step(quiet({ gold: { at: 0, steps: 1 } }), false).cat.gold, null, "it swims away");
  assert.ok(cat.step(quiet({ fish: at(6, 5), eaten: 4 }), false, chance(9)).cat.gold, "a golden one after every fifth");
});

test("turns wait for each other, and nobody turns around on the spot", () => {
  let now = quiet();
  assert.equal(cat.turn(now, "left"), now);
  assert.equal(cat.turn(now, "right"), now);
  now = cat.turn(cat.turn(now, "up"), "left");
  assert.deepEqual(now.turns, ["up", "left"]);
  assert.equal(cat.turn(now, "down"), now, "no more than two");
  now = cat.step(cat.step(now, false).cat, false).cat;
  assert.deepEqual(now.body, [at(4, 4), at(5, 4), at(5, 5)]);
});

test("around the edge or against the wall, and never into itself", () => {
  const edge = quiet({ body: [at(12, 5), at(11, 5), at(10, 5)] });
  assert.equal(cat.step(edge, false).cat.body[0], at(0, 5));
  assert.equal(cat.step(edge, true).cat.over, "wall");
  assert.equal(cat.next(at(3, 0), "up", false), at(3, 12));
  const curled = quiet({ body: [at(5, 5), at(5, 6), at(6, 6), at(6, 5), at(6, 4)] });
  assert.equal(cat.step(curled, false).cat.over, "itself");
  // Where the tip of the tail has just been there is room.
  const ring = quiet({ body: [at(5, 5), at(5, 6), at(6, 6), at(6, 5)] });
  assert.equal(cat.step(ring, false).cat.over, "");
  assert.equal(cat.step({ ...ring, grows: 1 }, false).cat.over, "itself");
});

test("a whole board of cat is a win", () => {
  // Along the rows, up and down again beside them: a way that never ends needs
  // an even side, so it's enough to eat the last fish.
  const all = Array.from({ length: cat.COLUMNS * cat.ROWS }, (_, i) => (Math.floor(i / cat.COLUMNS) % 2 ? Math.floor(i / cat.COLUMNS) * cat.COLUMNS + cat.COLUMNS - 1 - (i % cat.COLUMNS) : i));
  const [last, ...body] = all;
  const end = cat.step(quiet({ body, way: "left", fish: last, grows: 1 }), false).cat;
  assert.equal(end.over, "full");
  assert.equal(new Set(end.body).size, cat.COLUMNS * cat.ROWS);
});

test("the cat is drawn without jumps at the edges", () => {
  assert.deepEqual(cat.trail([at(1, 5), at(0, 5), at(12, 5), at(12, 4)]), [[1, 5], [0, 5], [-1, 5], [-1, 4]]);
  assert.deepEqual(cat.trail([at(3, 12), at(3, 0), at(4, 0)]), [[3, 12], [3, 13], [4, 13]]);
  assert.ok(cat.pace(0) > cat.pace(20) && cat.pace(500) >= 90);
});

/* ---- patchwork ---- */

const named = (...rows) => quilt.SHAPES.findIndex((s) => s.high === rows.length && s.wide === rows[0].length && s.cells.length === rows.join("").replaceAll(".", "").length && s.cells.every(([x, y]) => rows[y][x] === "x"));

test("patches are sewn on where they fit", () => {
  const work = { quilt: Array(64).fill(0), patches: [{ shape: named("xx", "x."), fabric: 2 }, null, { shape: 0, fabric: 0 }], points: 0, streak: 0 };
  assert.equal(quilt.sew(work, 0, 7, 0), null, "it would stick out");
  assert.equal(quilt.sew(work, 1, 0, 0), null, "no patch there");
  const { work: next, won, lines } = quilt.sew(work, 0, 6, 6);
  assert.deepEqual([next.quilt[54], next.quilt[55], next.quilt[62], next.quilt[63]], [3, 3, 3, 0]);
  assert.deepEqual([won, lines], [3, 0]);
  assert.equal(quilt.sew(next, 2, 6, 6), null, "something lies there");
  assert.equal(quilt.sew(next, 2, 7, 7).work.patches.filter(Boolean).length, 3, "after the third there are three new ones");
});

test("a full row and a full column go together", () => {
  const cells = Array.from({ length: 64 }, (_, i) => (i !== 0 && (i < 8 || i % 8 === 0) ? 1 : i === 63 ? 5 : 0));
  const r = quilt.sew({ quilt: cells, patches: [{ shape: 0, fabric: 0 }, { shape: 0, fabric: 0 }, null], points: 10, streak: 1 }, 0, 0, 0);
  assert.equal(r.lines, 2);
  assert.equal(r.gone.size, 15);
  assert.deepEqual(r.work.quilt.filter(Boolean), [5]);
  assert.equal(r.work.points, 10 + 1 + 40 + 5);
  assert.equal(r.work.streak, 2);
});

test("patchwork goes on until nothing fits, and can be kept", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const random = chance(seed * 7919);
    let work = quilt.startWork(random);
    for (let i = 0; !quilt.isStuck(work); i++) {
      assert.ok(i < 5000);
      const spots = work.patches.flatMap((p, which) => (p ? Array.from({ length: 64 }, (_, i) => [which, i % 8, i >> 3]).filter(([, x, y]) => quilt.fits(work.quilt, p.shape, x, y)) : []));
      const next = quilt.sew(work, ...spots[Math.floor(random() * spots.length)], random);
      assert.ok(next.work.points > work.points);
      assert.equal(quilt.finished(next.work.quilt).length, 0);
      work = next.work;
    }
    assert.deepEqual(quilt.readWork(JSON.parse(JSON.stringify(work))), work);
  }
  for (const v of [null, [], {}, { quilt: [], patches: [null, null, null], points: 0, streak: 0 }]) assert.equal(quilt.readWork(v), null);
});

/* ---- sleeping cats ---- */

test("cats lie down away from the first look, and nobody has to guess", () => {
  for (const size of naps.SIZES) {
    let fair = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const first = (seed * 37) % (size.columns * size.rows);
      const n = naps.layDown(size, first, chance(seed * 7919));
      assert.equal(n.cats.size, size.cats);
      assert.equal(naps.count(n, first), 0);
      assert.ok(!n.cats.has(first));
      if (naps.isFair(n, first)) fair++;
    }
    assert.equal(fair, 12, `${size.name}: ${fair} of 12 can be done by thinking`);
  }
});

test("looking opens the empty ones around, and only what is safe is called safe", () => {
  // Two cats at the right edge of 5 × 3.
  const n = { columns: 5, rows: 3, cats: new Set([4, 14]) };
  const open = naps.opens(n, new Set(), 0);
  assert.deepEqual([...open].sort((a, b) => a - b), [0, 1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13]);
  assert.ok(!naps.isDone(n, open));
  const known = naps.think(n, open);
  assert.deepEqual([...known.cats].sort((a, b) => a - b), [4, 14]);
  assert.deepEqual([...known.safe], [9]);
  assert.ok(naps.isDone(n, naps.opens(n, open, 9)));
  for (let seed = 1; seed <= 30; seed++) {
    const size = naps.SIZES[seed % 3];
    const b = naps.layDown(size, 0, chance(seed * 31));
    const k = naps.think(b, naps.opens(b, new Set(), 0));
    for (const i of k.safe) assert.ok(!b.cats.has(i));
    for (const i of k.cats) assert.ok(b.cats.has(i));
  }
});

test("wherever one is, the hint knows a next safe cushion", () => {
  for (let seed = 1; seed <= 36; seed++) {
    const random = chance(seed * 6007);
    const size = naps.SIZES[seed % 3];
    const first = Math.floor(random() * size.columns * size.rows);
    const n = naps.layDown(size, first, random);
    let open = naps.opens(n, new Set(), first);
    while (!naps.isDone(n, open)) {
      const safe = [...naps.think(n, open).safe].filter((i) => !open.has(i));
      assert.ok(safe.length, `${size.name}, room ${seed}: nothing is known any more`);
      // (One at a time, and any of them: nobody has to follow the first hint.)
      open = naps.opens(n, open, safe[Math.floor(random() * safe.length)]);
    }
  }
});

/* ---- music box ---- */

test("a melody gets one note longer and never drones", () => {
  const random = chance(11);
  let notes = [];
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    const next = melody.longer(notes, random);
    assert.deepEqual(next.slice(0, -1), notes);
    assert.ok(next.at(-1) >= 0 && next.at(-1) < melody.BELLS);
    notes = next;
    seen.add(next.at(-1));
  }
  assert.equal(seen.size, melody.BELLS);
  for (let i = 2; i < notes.length; i++) assert.ok(!(notes[i] === notes[i - 1] && notes[i] === notes[i - 2]));
  assert.ok(melody.tempo(1) > melody.tempo(8) && melody.tempo(300) >= 300);
});
