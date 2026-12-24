// Who goes first when pictures are being finished (lib/compose/queue.ts).

import assert from "node:assert/strict";
import test from "node:test";
import { createRenderQueue } from "../../lib/compose/queue.ts";

const job = (id, key = "k1") => ({ kind: "photo", id, key });

/** A queue whose pictures take a moment, and the order they were made in. */
function setup(result = () => ({ ok: true })) {
  const made = [];
  let state;
  const queue = createRenderQueue(async (j) => {
    await new Promise((r) => setTimeout(r, 2));
    made.push(`${j.id} ${j.key}`);
    return result(j);
  });
  queue.subscribe((s) => (state = s));
  return { queue, made, state: () => state };
}

test("an edit goes before the background updates that are still waiting", async () => {
  const { queue, made, state } = setup();
  const background = queue.add(["a", "b", "c", "d"].map((id) => job(id)), { repair: true });
  await queue.add([job("mine")]);
  assert.deepEqual(made, ["a k1", "mine k1"], "only the one that was already being made comes first");
  assert.equal(state().pending, 3);
  await background;
  assert.deepEqual(made, ["a k1", "mine k1", "b k1", "c k1", "d k1"]);
  assert.deepEqual(state(), { pending: 0, done: 5, failed: 0, lastError: null });
});

test("edits keep their own order", async () => {
  const { queue, made } = setup();
  await Promise.all([queue.add([job("x")]), queue.add([job("y")]), queue.add([job("z")])]);
  assert.deepEqual(made, ["x k1", "y k1", "z k1"]);
});

test("only the newest state of a photo is made", async () => {
  const { queue, made, state } = setup();
  await Promise.all([queue.add([job("busy")]), queue.add([job("x", "old")]), queue.add([job("x", "new")])]);
  assert.deepEqual(made, ["busy k1", "x new"]);
  assert.equal(state().pending, 0);
});

test("a background update never replaces an edit that is waiting", async () => {
  const { queue, made } = setup();
  const first = queue.add([job("busy")]);
  const edit = queue.add([job("x", "edited")]);
  const background = queue.add([job("x", "before"), job("y")], { repair: true });
  await Promise.all([first, edit, background]);
  assert.deepEqual(made, ["busy k1", "x edited", "y k1"]);
});

test("one that fails doesn't stop the others", async () => {
  const { queue, made, state } = setup((j) => {
    if (j.id === "throws") throw new Error("no memory");
    return j.id === "refused" ? { ok: false, error: "offline" } : { ok: true };
  });
  await queue.add([job("throws"), job("refused"), job("fine")]);
  assert.equal(made.length, 3);
  assert.deepEqual(state(), { pending: 0, done: 1, failed: 2, lastError: "offline" });
  await queue.add([job("again")]);
  assert.deepEqual(state(), { pending: 0, done: 1, failed: 0, lastError: null }, "a new round starts counting again");
});
