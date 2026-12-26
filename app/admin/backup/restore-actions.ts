"use server";

import { revalidatePath } from "next/cache";
import { posts as FIRST_POSTS } from "@/content/blog/posts";
import { requireAdmin } from "@/lib/auth";
import { BACKUP_TABLES, type BackupRow, type BackupTable } from "@/lib/backup";
import { MAX_SONGS, MUSIC_KEY, readMusic } from "@/lib/music";
import { IN_ALBUMS, type InAlbums } from "@/lib/restore";
import { createAdminClient } from "@/lib/supabase/admin";
import { chunks } from "@/lib/supabase/chunks";
import { readSupabaseEnv } from "@/lib/supabase/env";
import { isMissingTable } from "@/lib/supabase/missing";
import { freeSlug } from "@/lib/supabase/posts";
import { storageRefFromUrl } from "@/lib/supabase/storage-utils";

type Admin = ReturnType<typeof createAdminClient>;

/** Where to upload a file so that it has its old address again. */
export type OldPlace =
  | { state: "gone"; bucket: string; path: string; token: string }
  | { state: "there" }
  | { state: "no"; error: string };

export async function placesForFiles(addresses: string[]): Promise<OldPlace[]> {
  await requireAdmin();
  const site = new URL(readSupabaseEnv().url!).origin;
  const admin = createAdminClient();
  return Promise.all(
    addresses.slice(0, 100).map(async (address): Promise<OldPlace> => {
      const ref = typeof address === "string" && address.startsWith(`${site}/`) ? storageRefFromUrl(address) : null;
      if (!ref || ref.key.split("/").some((part) => /^\.{0,2}$/.test(part))) return { state: "no", error: "that isn’t a file of this site." };
      const { data, error } = await admin.storage.from(ref.bucket).createSignedUploadUrl(ref.key);
      if (!error) return { state: "gone", bucket: ref.bucket, path: ref.key, token: data.token };
      if (/already exists/i.test(error.message)) return { state: "there" };
      if (/bucket not found|related resource/i.test(error.message)) {
        return { state: "no", error: `the storage has no “${ref.bucket}” yet. run the newest SQL in Supabase first.` };
      }
      return { state: "no", error: error.message };
    })
  );
}

export type PutBack = { ok: true; failed: { key: string; error: string }[] } | { ok: false; error: string };

/** Put rows back that the site no longer has. Those it has stay as they are. */
export async function putBack(table: BackupTable, rows: BackupRow[]): Promise<PutBack> {
  await requireAdmin();
  if (!Object.hasOwn(BACKUP_TABLES, table)) return { ok: false, error: "unknown table" };
  const key = BACKUP_TABLES[table];
  if (!Array.isArray(rows) || !rows.every((r) => r && typeof r === "object" && typeof r[key] === "string")) {
    return { ok: false, error: "those aren’t rows of a backup" };
  }
  const admin = createAdminClient();
  const fitting = await makeFit(admin, table, rows.map((r) => ({ ...r })));
  if (typeof fitting === "string") return { ok: false, error: fitting };

  const failed: { key: string; error: string }[] = [];
  const problem = fitting.length ? await insert(admin, table, fitting) : null;
  if (problem && fitting.length === 1 && rows.length === 1) failed.push({ key: String(rows[0][key]), error: problem });
  else if (problem) {
    // One of them doesn't fit. The others shouldn't suffer from it.
    for (const row of fitting) {
      const error = await insert(admin, table, [row]);
      if (error) failed.push({ key: String(row[key]), error });
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, failed };
}

/** What was in an album goes back into it, unless it's in another one now. */
export async function putIntoAlbum(table: InAlbums, album: string, ids: string[]): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin();
  if (!IN_ALBUMS.includes(table)) return { ok: false, error: "unknown table" };
  const admin = createAdminClient();
  for (const part of chunks(ids)) {
    const { error } = await admin.from(table).update({ album_id: album }).in("id", part).is("album_id", null);
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Solves what would clash with the site as it is now. Returns what went
 *  wrong, if something did. */
async function makeFit(admin: Admin, table: BackupTable, rows: BackupRow[]): Promise<BackupRow[] | string> {
  if ((IN_ALBUMS as readonly string[]).includes(table)) {
    // An album that isn't there can't be pointed to.
    const wanted = [...new Set(rows.map((r) => r.album_id).filter((id) => typeof id === "string"))];
    const there = new Set<unknown>();
    for (const part of chunks(wanted)) {
      const { data, error } = await admin.from("albums").select("id").in("id", part);
      if (error) return error.message;
      for (const a of data) there.add(a.id);
    }
    return rows.map((r) => (r.album_id && !there.has(r.album_id) ? { ...r, album_id: null } : r));
  }
  if (table === "albums") {
    // Another album may have the same name, and with it the address, by now.
    const { data, error } = await admin.from("albums").select("id,kind,slug");
    if (error) return error.message;
    const here = new Set(data.map((a) => a.id));
    const taken = new Set(data.map((a) => `${a.kind}/${a.slug}`));
    for (const r of rows) {
      if (here.has(r.id)) continue;
      const wanted = r.slug;
      for (let n = 2; taken.has(`${r.kind}/${r.slug}`); n++) r.slug = `${wanted}-${n}`;
      taken.add(`${r.kind}/${r.slug}`);
    }
  }
  if (table === "app_settings") {
    const music = rows.filter((r) => r.key === MUSIC_KEY);
    if (!music.length) return rows;
    const { data, error } = await admin.from("app_settings").select("value,updated_at").eq("key", MUSIC_KEY).maybeSingle();
    if (error) return error.message;
    if (!data) return [...rows.filter((r) => r.key !== MUSIC_KEY), { ...music[0], value: { ...(music[0].value as object), songs: music.flatMap((r) => readMusic(r.value).songs) } }];
    // The list is there: what it doesn't have goes to its end.
    const now = readMusic(data.value);
    const known = new Set(now.songs.map((s) => s.url));
    const songs = music.flatMap((r) => readMusic(r.value).songs).filter((s) => !known.has(s.url));
    if (now.songs.length + songs.length > MAX_SONGS) return `there’s room for ${MAX_SONGS} songs.`;
    const saved = await admin
      .from("app_settings")
      .update({ value: { ...now, songs: [...now.songs, ...songs] }, updated_at: new Date().toISOString() })
      .eq("key", MUSIC_KEY)
      .eq("updated_at", data.updated_at)
      .select("key");
    if (saved.error) return saved.error.message;
    if (!saved.data.length) return "the music was changed at the same moment. try again.";
    return rows.filter((r) => r.key !== MUSIC_KEY);
  }
  if (table === "blog_posts") {
    await clearFirstPosts(admin, rows);
    const taken = new Set<unknown>();
    for (const r of rows) {
      if (r.removed_at) continue;
      const wanted = String(r.slug);
      r.slug = await freeSlug(admin, wanted, String(r.id));
      for (let n = 2; taken.has(r.slug); n++) r.slug = await freeSlug(admin, `${wanted}-${n}`, String(r.id));
      taken.add(r.slug);
    }
  }
  return rows;
}

/** The SQL gives every new database the blog's first post. As long as nobody
 *  has changed it there, it makes room for the one from the backup. */
async function clearFirstPosts(admin: Admin, rows: BackupRow[]) {
  for (const first of FIRST_POSTS) {
    const own = rows.find((r) => r.slug === first.slug && !r.removed_at);
    if (!own) continue;
    const { data } = await admin.from("blog_posts").select("id,title,posted_on,created_at,updated_at").eq("slug", first.slug).is("removed_at", null).neq("id", own.id);
    for (const p of data ?? []) {
      const untouched = p.title === first.title && p.posted_on === first.date && p.created_at === p.updated_at;
      if (untouched) await admin.from("blog_posts").delete().eq("id", p.id);
    }
  }
}

/** Adds the rows that aren't there. Returns what went wrong, if something did. */
async function insert(admin: Admin, table: BackupTable, rows: BackupRow[]): Promise<string | null> {
  for (;;) {
    const { error } = await admin.from(table).upsert(rows, { onConflict: BACKUP_TABLES[table], ignoreDuplicates: true, defaultToNull: false });
    if (!error) return null;
    if (isMissingTable(error)) return `the database has no “${table}” yet. run the newest SQL in Supabase first.`;
    // A column only the backup knows can be left out as long as it's empty.
    const unknown = /find the '([^']+)' column/.exec(error.message)?.[1];
    if (!unknown || !rows.some((r) => unknown in r)) return error.message;
    if (rows.some((r) => r[unknown] != null)) return `the database doesn’t know “${unknown}” yet. run the newest SQL in Supabase first.`;
    rows = rows.map(({ [unknown]: _, ...rest }) => rest);
  }
}
