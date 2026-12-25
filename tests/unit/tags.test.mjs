import test from "node:test";
import assert from "node:assert/strict";
import { matcher } from "../../lib/match.ts";
import { changeTags, countTags, parseTags } from "../../lib/tags.ts";

test("typed tags are split and tidied", () => {
  assert.deepEqual(parseTags(" Beach, sun set\nbeach,, 海、夜 "), ["beach", "sun set", "海", "夜"]);
  assert.deepEqual(parseTags(" , "), []);
});

test("tags are added and taken off, and the others stay as they are", () => {
  assert.deepEqual(changeTags(["b", "a"], ["c", "a"], []), ["b", "a", "c"]);
  assert.deepEqual(changeTags(["b", "a"], [], ["b", "x"]), ["a"]);
  assert.deepEqual(changeTags(["b"], ["b"], ["b"]), ["b"]);
  assert.deepEqual(changeTags([], [], []), []);
});

test("tags are counted once for each photo", () => {
  assert.deepEqual(countTags([{ tags: ["sea", "air", "sea"] }, { tags: null }, { tags: ["sea"] }]), [["air", 1], ["sea", 2]]);
});

test("every word has to be somewhere, whatever the accents and capitals", () => {
  const m = matcher("Café  night");
  assert.ok(m("a NIGHT out", ["cafe", "tea"]));
  assert.ok(!m("a night out", ["tea"], null, undefined));
  // Not across the border between two texts.
  assert.ok(!matcher("ab")("a", "b"));
  assert.ok(matcher("grandma's")("at grandma’s house") && matcher("grandma’s")("at grandma's house"), "phones write another apostrophe");
  assert.ok(!matcher("  ")("anything"));
});
