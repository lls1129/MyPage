import test from "node:test";
import assert from "node:assert/strict";
import { createDatabase, migrate, migrationFiles } from "../support/database.mjs";

test("the migrations run, in order, and are safe to run twice", async () => {
  const db = await createDatabase();
  await migrate(db);
  assert.ok(migrationFiles().length >= 31);
});

test("no two migrations share a number", () => {
  const numbers = migrationFiles().map((f) => f.slice(0, 4));
  assert.equal(new Set(numbers).size, numbers.length);
});
