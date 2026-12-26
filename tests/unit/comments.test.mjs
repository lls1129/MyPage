// What may stand under a post (lib/comments.ts).

import assert from "node:assert/strict";
import test from "node:test";
import { cleanComment, cleanName, commentProblem, howMany, MAX_COMMENT, MAX_NAME } from "../../lib/comments.ts";

test("a name is one line of ordinary signs", () => {
  assert.equal(cleanName("  Mina \n  Park\t"), "Mina Park");
  assert.equal(cleanName("a\u202Eb\u0000c"), "a b c");
  assert.equal(Array.from(cleanName("🌷".repeat(100))).length, MAX_NAME);
  assert.equal(cleanName("小雨"), "小雨");
});

test("words keep their lines, but not a page of empty ones", () => {
  assert.equal(cleanComment(" hello\r\n\r\n\r\n\r\nyou \n there\u0007 "), "hello\n\nyou\n there");
  assert.equal(cleanComment("family 👩‍👧 emoji"), "family 👩‍👧 emoji");
});

test("something has to be there, and not too much of it", () => {
  assert.equal(commentProblem("Mina", "hi"), null);
  assert.equal(commentProblem("✿", "♥"), null);
  assert.match(commentProblem("", "hi"), /call you/);
  assert.match(commentProblem("\u200b", "hi"), /call you/);
  assert.match(commentProblem("Mina", " \n "), /nothing written/);
  assert.match(commentProblem("Mina", "🌷".repeat(MAX_COMMENT + 3)), /^that’s 3 letters more/);
  assert.equal(commentProblem("Mina", "🌷".repeat(MAX_COMMENT)), null);
});

test("one comment, two comments", () => {
  assert.deepEqual([howMany(1, "comment"), howMany(2, "comment")], ["1 comment", "2 comments"]);
});
