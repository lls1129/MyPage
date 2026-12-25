// A throwaway Postgres that lives in memory (PGlite), set up by running the
// real files in supabase/migrations — so a test fails when the site uses a
// column no migration creates, or when a migration itself is broken.

import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const DIR = path.resolve(import.meta.dirname, "../../supabase/migrations");

export function migrationFiles() {
  return fs
    .readdirSync(DIR)
    .filter((f) => /^\d{4}_.*\.sql$/.test(f))
    .sort();
}

/** `upTo: 31` stops after 0031 — for checking that the site still works
 *  before the newest SQL has been run in Supabase. */
export async function createDatabase({ upTo = Infinity } = {}) {
  const db = new PGlite();
  // What a new Supabase project looks like: three roles, all allowed at the
  // table level, with row-level security doing the real gatekeeping.
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public
      grant all on tables to anon, authenticated, service_role;
    create schema storage;
    create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  `);
  await migrate(db, { upTo });
  // Before 0036 made them, these were made by hand.
  if (upTo < 36) await db.exec("insert into storage.buckets (id, name, public) values ('photos', 'photos', true), ('astrophotos', 'astrophotos', true)");
  return db;
}

export async function migrate(db, { from = 0, upTo = Infinity } = {}) {
  for (const file of migrationFiles()) {
    const n = Number(file.slice(0, 4));
    if (n < from || n > upTo) continue;
    // Since October 2026 Supabase doesn't open new tables to the site any
    // more: a migration that makes one has to say who may use it.
    if (n === 32) await db.exec("alter default privileges in schema public revoke all on tables from anon, authenticated, service_role");
    try {
      await db.exec(fs.readFileSync(path.join(DIR, file), "utf8"));
    } catch (e) {
      throw new Error(`${file}: ${e.message}`);
    }
  }
}
