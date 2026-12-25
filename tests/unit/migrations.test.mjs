import test from "node:test";
import assert from "node:assert/strict";
import { createDatabase, migrate, migrationFiles } from "../support/database.mjs";

test("the migrations run, in order, and are safe to run twice", async () => {
  const db = await createDatabase();
  await migrate(db);
  assert.ok(migrationFiles().length >= 31);
});

test("they are all a new project needs, storage included", async () => {
  const buckets = async (db) => (await db.query("select id, public from storage.buckets order by id")).rows;
  const all = ["astrophotos", "photos", "videos"].map((id) => ({ id, public: true }));
  assert.deepEqual(await buckets(await createDatabase()), all);
  const older = await createDatabase({ upTo: 34 });
  await migrate(older, { from: 35 });
  assert.deepEqual(await buckets(older), all);
});

test("no two migrations share a number", () => {
  const numbers = migrationFiles().map((f) => f.slice(0, 4));
  assert.equal(new Set(numbers).size, numbers.length);
});
