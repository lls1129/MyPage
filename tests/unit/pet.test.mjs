// The virtual pet: how it gets hungry and glad, what it costs, and that
// nothing that's kept or in a link can break it.

import assert from "node:assert/strict";
import test from "node:test";
import * as rules from "@/lib/pet/pet";
import { FINDS, FOODS, FURS, KINDS, MARKS, SLOTS, THINGS } from "@/lib/pet/things";

const HOUR = 3_600_000;
const NOON = new Date(2026, 5, 10, 12).getTime();
/** Chance that is the same each time. */
function chance(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const mochi = (more = {}) => ({ ...rules.adopt({ name: "mochi", kind: "cat", fur: "honey", mark: "plain" }, NOON, chance(7)), ...more });
const needs = (p) => [p.tummy, p.fun, p.fresh, p.energy];

test("a new one has a name, a favourite, and something to spend", () => {
  const p = mochi();
  assert.equal(p.name, "mochi");
  assert.ok(FOODS.some((f) => f.id === p.likes));
  assert.ok(p.petals >= Math.min(...THINGS.map((t) => t.price)), "enough for the first bow");
  assert.equal(rules.stageOf(p), 0);
  assert.equal(rules.daysOld(p, NOON), 1);
  assert.equal(rules.daysOld(p, NOON + 13 * HOUR), 2, "days change at midnight");
  assert.equal(rules.adopt({ name: "   ", kind: "fox", fur: "mint", mark: "star" }, NOON).name, "mochi", "never without a name");
  assert.equal(rules.cleanName("  a   very long name 🐾🐾🐾🐾🐾🐾🐾 "), "a very long na");
  assert.equal(Array.from(rules.cleanName("🐾".repeat(30))).length, rules.MAX_NAME, "a sign is never cut in two");
});

test("every hour it needs a little more, but it's never really bad", () => {
  let p = mochi({ energy: 100 });
  const later = rules.pass(p, NOON + 3 * HOUR);
  assert.ok(needs(later).every((v, i) => v < needs(p)[i]));
  for (const days of [1, 3, 10, 400]) {
    const back = rules.pass(p, NOON + days * 24 * HOUR);
    assert.ok(needs(back).every((v) => v >= 8 && v <= 100), `${days} days`);
    assert.equal(back.love, p.love, "it doesn't forget anybody");
    assert.equal(back.at, NOON + days * 24 * HOUR);
  }
  // Looking often is the same as looking once.
  for (let t = 1; t <= 90; t++) p = rules.pass(p, NOON + t * 20_000);
  const once = rules.pass(mochi({ energy: 100 }), NOON + 90 * 20_000);
  needs(p).forEach((v, i) => assert.ok(Math.abs(v - needs(once)[i]) < 0.01));
});

test("alone it goes to bed and gets up by itself; a clock that's wrong does no harm", () => {
  const p = mochi();
  assert.equal(rules.pass(p, NOON + 13 * HOUR).asleep, true, "one at night");
  const morning = rules.pass(p, NOON + 22 * HOUR);
  assert.equal(morning.asleep, false, "ten in the morning");
  assert.ok(morning.energy > 60);
  // While somebody is there, only the lamp decides.
  let q = rules.lamp(mochi({ energy: 99 }));
  for (let t = 1; t <= 30; t++) q = rules.pass(q, NOON + t * 60_000);
  assert.equal(q.asleep, true);
  const back = rules.pass(p, NOON - 5 * HOUR);
  assert.deepEqual([needs(back), back.at], [needs(p), NOON - 5 * HOUR]);
});

test("food: it fills, it costs, and the favourite is found out once", () => {
  const p = mochi({ tummy: 20, likes: "fish" });
  const rice = rules.feed(p, "rice", NOON);
  assert.equal(rice.pet.tummy, 42);
  assert.equal(rice.pet.petals, p.petals);
  assert.equal(rice.favourite, false);
  const fish = rules.feed(p, "fish", NOON);
  assert.ok(fish.favourite && fish.pet.love > rice.pet.love && fish.pet.petals === p.petals - 3);
  const again = rules.feed({ ...fish.pet, tummy: 20 }, "fish", NOON);
  assert.equal(again.pet.diary.filter((d) => d.what === "likes:fish").length, 1);
  assert.equal(rules.feed({ ...p, asleep: true }, "rice", NOON).why, "asleep");
  assert.equal(rules.feed({ ...p, tummy: 95 }, "rice", NOON).why, "full");
  assert.equal(rules.feed({ ...p, petals: 2 }, "fish", NOON).why, "petals");
  assert.ok(FOODS.filter((f) => !f.price).length >= 2, "nobody goes hungry without petals");
});

test("a bath and a ball: petals only when it's all done, once", () => {
  let p = mochi({ fresh: 20 });
  let got = 0;
  let times = 0;
  while (p.fresh < 100 && times++ < 100) {
    const done = rules.wash(p, 4, NOON);
    got += done.petals ?? 0;
    p = done.pet;
  }
  assert.equal(got, 3);
  assert.equal(rules.wash(p, 4, NOON).why, "clean");
  // A moment later it isn't quite as clean: that's not worth another three.
  assert.equal(rules.wash(rules.pass(p, NOON + 20_000), 4, NOON + 20_000).why, "clean");
  const soon = rules.wash({ ...p, fresh: 98 }, 4, NOON + HOUR);
  assert.deepEqual([soon.all, soon.petals], [true, undefined]);
  assert.equal(rules.wash({ ...p, fresh: 98 }, 4, NOON + 5 * HOUR).petals, 3);
  let q = mochi({ fun: 70 });
  got = 0;
  for (let i = 0; i < 9; i++) {
    const done = rules.caught(q, NOON);
    got += done.petals ?? 0;
    q = done.pet;
  }
  assert.equal(got, 3);
  assert.equal(q.fun, 100);
  assert.equal(rules.caught({ ...q, fun: 95 }, NOON + HOUR).petals, undefined);
  assert.equal(rules.caught({ ...q, energy: 10 }, NOON).why, "tired");
});

test("a hand on its head counts every ten minutes", () => {
  let p = rules.stroke(mochi(), NOON + HOUR);
  const love = p.love;
  assert.equal(love, 1);
  for (let s = 1; s < 60; s++) p = rules.stroke(p, NOON + HOUR + s * 1000);
  assert.equal(p.love, love);
  assert.equal(rules.stroke(p, NOON + 2 * HOUR).love, love + 1);
});

test("it grows, says so in its diary, and brings something home each day", () => {
  let p = mochi();
  const stages = new Set([0]);
  assert.equal(rules.present(p, NOON).present, null, "not on the day it moves in");
  for (let day = 1; day <= 40; day++) {
    const now = NOON + day * 24 * HOUR;
    p = rules.pass(p, now);
    const { pet, present } = rules.present(p, now, chance(day));
    assert.ok(present.petals > 0);
    assert.equal(rules.present(pet, now + HOUR).present, null, "one a day");
    p = pet;
    if (p.asleep) p = rules.lamp(p);
    p = rules.feed(p, "rice", now).pet;
    stages.add(rules.stageOf(p));
  }
  assert.deepEqual([...stages], [0, 1, 2]);
  assert.equal(p.found.length, FINDS.length);
  assert.equal(new Set(p.found).size, FINDS.length);
  assert.ok(p.diary.length <= 40);
  for (const page of p.diary) assert.ok(rules.lineOf(page.what, p.name), page.what);
  assert.ok(p.diary.some((d) => d.what === "grew:2"));
});

test("the shop: everything can be bought, one thing in each place", () => {
  assert.equal(new Set(THINGS.map((t) => t.id)).size, THINGS.length);
  assert.deepEqual(new Set(THINGS.map((t) => t.slot)), new Set(SLOTS.map((s) => s.slot)));
  assert.equal(rules.buy(mochi(), "crown", NOON).why, "petals");
  let p = mochi({ petals: 9999 });
  for (const t of THINGS) {
    const before = p.petals;
    p = rules.buy(p, t.id, NOON).pet;
    assert.equal(before - p.petals, t.price);
    assert.equal(p.has[t.slot], t.id);
  }
  assert.equal(Object.keys(p.has).length, SLOTS.length);
  assert.equal(p.diary.filter((d) => d.what.startsWith("got:")).length, 1, "only the first one is news");
  // Off, and on again, for nothing.
  assert.equal(p.has.head, "crown");
  const off = rules.buy(p, "crown", NOON).pet;
  assert.equal(off.has.head, undefined);
  const on = rules.buy(off, "crown", NOON).pet;
  assert.deepEqual([on.has.head, on.petals], ["crown", p.petals]);
});

test("games: three petals a round, ten times a day", () => {
  let p = mochi();
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const r = rules.played(p, NOON);
    sum += r.petals;
    p = r.pet;
  }
  assert.equal(sum, 30);
  assert.equal(rules.played(p, NOON + 24 * HOUR).petals, 3);
});

test("what is wrong with it is said by its mood", () => {
  const good = { tummy: 80, fun: 80, fresh: 80, energy: 80 };
  assert.equal(rules.moodOf(mochi(good)), "glad");
  for (const [need, mood] of [["tummy", "hungry"], ["fun", "bored"], ["fresh", "grubby"], ["energy", "tired"]]) assert.equal(rules.moodOf(mochi({ ...good, [need]: 12 })), mood);
  assert.equal(rules.moodOf(mochi({ asleep: true })), "asleep");
});

test("a link takes all of it along, and nonsense never gets in", () => {
  let p = mochi({ petals: 999, name: "möchi 🐾" });
  for (const t of THINGS) p = rules.buy({ ...p, petals: 999 }, t.id, NOON).pet;
  const text = rules.pack(p);
  assert.match(text, /^[\w-]+$/, "fits into an address");
  assert.ok(text.length < 3000);
  assert.deepEqual(rules.unpack(text, NOON), p);
  for (const bad of ["", "abc", text.slice(0, -9), "e30", btoa("null"), btoa('{"name":"x"}'), "%%%"]) assert.equal(rules.unpack(bad, NOON), null, bad.slice(0, 20));
  const strange = rules.readPet({ name: "x".repeat(99), kind: "cat", fur: "honey", born: NOON + 9 * HOUR, at: 1e99, tummy: "full", fun: -5, fresh: 1e9, energy: null, love: -3, petals: 1e12, owns: ["crown", "crown", "tiger", 5], has: { head: "crown", neck: "crown", wall: "dots" }, found: ["shell", "gold"], diary: [{ at: NOON, what: "found:shell" }, { at: NOON, what: "<b>" }, 7, null], rounds: 5, mark: "zebra", likes: "me" }, NOON);
  assert.equal(strange.name.length, rules.MAX_NAME);
  assert.ok(needs(strange).every((v) => v >= 8 && v <= 100));
  assert.deepEqual([strange.owns, strange.has, strange.found, strange.diary.length, strange.love, strange.petals, strange.mark], [["crown"], { head: "crown" }, ["shell"], 1, 0, 9999, "plain"]);
  assert.ok(strange.born <= NOON && strange.at <= NOON);
  for (const v of [null, undefined, 5, "x", [], {}, { name: "a", kind: "dragon", fur: "honey", born: 1 }]) assert.equal(rules.readPet(v, NOON), null);
});

test("every kind, fur and marking has a name of its own", () => {
  for (const list of [KINDS, FURS, MARKS, FOODS, THINGS, FINDS]) assert.equal(new Set(list.map((x) => x.name)).size, list.length);
});

test("a clock that was set back doesn't stop the strokes from counting", () => {
  assert.equal(rules.stroke(mochi({ stroked: NOON + 5 * HOUR }), NOON).stroked, NOON);
  assert.equal(rules.stroke(mochi({ stroked: NOON - 60_000 }), NOON).stroked, NOON - 60_000, "once every ten minutes");
});
