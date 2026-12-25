"use server";

import { requireAdmin } from "@/lib/auth";
import { BACKUP_TABLES, type BackupData, type BackupRow, type BackupTable } from "@/lib/backup";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingTable } from "@/lib/supabase/missing";
import { LAST_BACKUP } from "@/lib/supabase/settings";

/** Where the next call goes on. */
export type BackupPlace = { table: BackupTable; after: string | null };
export type BackupPart =
  | { ok: true; data: BackupData; next: BackupPlace | null }
  | { ok: false; error: string };

const TABLES = Object.keys(BACKUP_TABLES) as BackupTable[];
/** Vercel sends at most 4.5 MB per answer. */
const ENOUGH = 3_000_000;
const ROWS = 200;

/**
 * Everything in the database, hidden and deleted things too, as many rows as
 * fit in one answer. Call it again with `next` until that is null.
 */
export async function backupData(from: BackupPlace | null): Promise<BackupPart> {
  await requireAdmin();
  if (from && !TABLES.includes(from.table)) return { ok: false, error: "unknown table" };
  const admin = createAdminClient();
  const data: BackupData = {};
  let size = 0;
  let after = typeof from?.after === "string" ? from.after : null;
  for (let t = from ? TABLES.indexOf(from.table) : 0; t < TABLES.length; t++) {
    const table = TABLES[t];
    const key = BACKUP_TABLES[table];
    const rows: BackupRow[] = (data[table] = []);
    for (;;) {
      let query = admin.from(table).select("*").order(key).limit(ROWS);
      if (after !== null) query = query.gt(key, after);
      const { data: found, error } = await query;
      if (error) {
        if (isMissingTable(error)) break;
        return { ok: false, error: `${table}: ${error.message}` };
      }
      for (const row of (found ?? []) as BackupRow[]) {
        const bytes = Buffer.byteLength(JSON.stringify(row));
        // (A row that is too big on its own still has to go somewhere.)
        if (size > 0 && size + bytes > ENOUGH) return { ok: true, data, next: { table, after } };
        rows.push(row);
        size += bytes;
        after = String(row[key]);
      }
      if ((found ?? []).length < ROWS) break;
    }
    after = null;
  }
  return { ok: true, data, next: null };
}

/** Remember when the last backup was made, for the note on /admin. (Without
 *  `revalidatePath`: the page that calls this must not be loading anything
 *  when it saves the file.) */
export async function noteBackup(): Promise<{ ok: boolean }> {
  await requireAdmin();
  const now = new Date().toISOString();
  const { error } = await createAdminClient()
    .from("app_settings")
    .upsert({ key: LAST_BACKUP, value: now, updated_at: now });
  return { ok: !error };
}
