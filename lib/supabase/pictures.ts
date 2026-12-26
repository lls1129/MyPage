// Removing, restoring and really deleting photos + astrophotos. One place
// for both libraries, so the rules about files can't drift apart.

import "server-only";
import { BIO_KEY, readBio } from "@/lib/bio";
import { picturesIn } from "@/lib/blog";
import { purgeRenderedFor } from "@/lib/compose/server";
import { canUndoDelete, isLive } from "@/lib/deleted";
import type { createAdminClient } from "./admin";
import { chunks } from "./chunks";
import { isMissingTable, withoutDeleted } from "./missing";
import { storageRefFromUrl } from "./storage-utils";

type Admin = ReturnType<typeof createAdminClient>;
type Row = Record<string, unknown> & { id: string; image_url: string; removed_at?: string | null };

export type PictureKind = "photo" | "astrophoto";
export const PICTURE_TABLE = { photo: "photos", astrophoto: "astrophotos" } as const;

export type RemoveResult =
  | {
      ok: true;
      /** They're in "recently deleted" (false: gone for good). */
      undoable: boolean;
      /** Albums that keep showing one of these as their chosen cover. */
      stillCoverFor: string[];
      /** Albums whose automatic cover changes to another picture. */
      autoShiftedFor: string[];
    }
  | { ok: false; error: string };

/** The delete button: move to "recently deleted" when the database can
 *  do that, otherwise delete for good. */
export async function removePictures(admin: Admin, kind: PictureKind, ids: string[]): Promise<RemoveResult> {
  const table = PICTURE_TABLE[kind];
  const rows: Row[] = [];
  for (const part of chunks(ids)) {
    const { data, error } = await admin.from(table).select("*").in("id", part);
    if (error) return { ok: false, error: error.message };
    rows.push(...((data ?? []) as Row[]).filter(isLive));
  }
  // Already gone (deleted in another tab): that's what was asked for.
  if (rows.length === 0) return { ok: true, undoable: false, stillCoverFor: [], autoShiftedFor: [] };

  const covers = await coverImpact(admin, kind, rows);
  if (!canUndoDelete(rows[0])) {
    const r = await destroyPictures(admin, kind, rows);
    return r.ok ? { ok: true, undoable: false, ...covers } : r;
  }
  const removed_at = new Date().toISOString();
  for (const part of chunks(rows.map((r) => r.id))) {
    const { error } = await admin.from(table).update({ removed_at }).in("id", part);
    if (error) return { ok: false, error: error.message };
  }
  return { ok: true, undoable: true, ...covers };
}

export async function restorePictures(
  admin: Admin,
  kind: PictureKind,
  ids: string[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  for (const part of chunks(ids)) {
    const { error } = await admin.from(PICTURE_TABLE[kind]).update({ removed_at: null }).in("id", part);
    if (error) return { ok: false, error: error.message };
  }
  return { ok: true };
}

/** "Delete forever". Only touches what is already in "recently deleted". */
export async function destroyDeletedPictures(
  admin: Admin,
  kind: PictureKind,
  ids: string[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  for (const part of chunks(ids)) {
    const { data, error } = await admin
      .from(PICTURE_TABLE[kind])
      .select("*")
      .in("id", part)
      .not("removed_at", "is", null);
    if (error) return { ok: false, error: error.message };
    const r = await destroyPictures(admin, kind, (data ?? []) as Row[]);
    if (!r.ok) return r;
  }
  return { ok: true };
}

/** Rows, edit history and files. The row goes first: if that fails,
 *  nothing else has been touched yet. */
async function destroyPictures(
  admin: Admin,
  kind: PictureKind,
  rows: Row[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  const keep = await filesStillInUse(admin, rows.map((r) => r.image_url), {
    table: PICTURE_TABLE[kind],
    ids: rows.map((r) => r.id),
  });
  for (const row of rows) {
    const { error } = await admin.from(PICTURE_TABLE[kind]).delete().eq("id", row.id);
    if (error) return { ok: false, error: error.message };
    await purgeRenderedFor(admin, kind, row.id, (row.rendered_url as string | null) ?? null);
    if (!keep.has(row.image_url)) await removeUploadedFile(admin, row.image_url);
  }
  await removeUnusedFilms(admin, rows.map((r) => r.video_url).filter((url) => typeof url === "string"));
  return { ok: true };
}

/** The films of deleted videos and posts, unless a copy or a post still
 *  plays them. */
export async function removeUnusedFilms(admin: Admin, urls: string[]) {
  for (const url of new Set(urls)) {
    const [photos, posts] = await Promise.all([
      admin.from("photos").select("id").eq("video_url", url).limit(1),
      admin.from("blog_posts").select("id").like("body", `%${url.split("/").pop()}%`).limit(1),
    ]);
    if (photos.error || (posts.error && !isMissingTable(posts.error))) continue;
    if (!photos.data.length && !posts.data?.length) await removeUploadedFile(admin, url);
  }
}

/** Files that were uploaded for a photo that then didn't come about. */
export async function forgetFiles(admin: Admin, picture: string | null, film: string | null) {
  if (film) await removeUnusedFilms(admin, [film]);
  if (picture && !(await filesStillInUse(admin, [picture], { table: "photos", ids: [] })).has(picture)) await removeUploadedFile(admin, picture);
}

/** Delete an uploaded file by its public address. Addresses outside this
 *  site's storage (sample pictures) are left alone. */
export async function removeUploadedFile(admin: Admin, url: string) {
  const ref = storageRefFromUrl(url);
  if (ref) await admin.storage.from(ref.bucket).remove([ref.key]);
}

/**
 * Which of these picture addresses does something else on the site still
 * show? Copies share one original file, albums can pin a cover or keep it
 * in their cover history, and so on. When a lookup fails the answer is
 * "all of them": an unused file costs a little space, a missing one
 * breaks a page.
 */
export async function filesStillInUse(
  admin: Admin,
  urls: string[],
  leaving: { table: string; ids: string[] }
): Promise<Set<string>> {
  const all = Array.from(new Set(urls));
  const used = new Set<string>();
  const gone = new Set(leaving.ids);
  try {
    for (const table of ["photos", "astrophotos", "pets", "meals"]) {
      for (const part of chunks(all, 20)) {
        const { data, error } = await admin.from(table).select("id,image_url").in("image_url", part);
        if (error) {
          if (isMissingTable(error)) break;
          return new Set(all);
        }
        for (const r of data ?? []) {
          if (table !== leaving.table || !gone.has(r.id as string)) used.add(r.image_url as string);
        }
      }
    }
    const { data: albums, error } = await admin.from("albums").select("cover_image_url,cover_history");
    if (error) return new Set(all);
    for (const a of albums ?? []) {
      if (a.cover_image_url) used.add(a.cover_image_url as string);
      if (Array.isArray(a.cover_history)) {
        for (const h of a.cover_history as { url?: string }[]) if (h?.url) used.add(h.url);
      }
    }
    const { data: posts, error: postsError } = await admin.from("blog_posts").select("id,body");
    if (postsError && !isMissingTable(postsError)) return new Set(all);
    for (const p of posts ?? []) {
      if (leaving.table === "blog_posts" && gone.has(p.id as string)) continue;
      for (const url of picturesIn((p.body as string) ?? "")) used.add(url);
    }
    const { data: bio, error: bioError } = await admin.from("app_settings").select("value").eq("key", BIO_KEY).maybeSingle();
    if (bioError) return new Set(all);
    if (bio) {
      const { picture, text } = readBio(bio.value);
      for (const url of picture ? [picture, ...picturesIn(text)] : picturesIn(text)) used.add(url);
    }
    return used;
  } catch {
    return new Set(all);
  }
}

/** What deleting these does to album covers, for the note afterwards. */
async function coverImpact(
  admin: Admin,
  kind: PictureKind,
  rows: Row[]
): Promise<{ stillCoverFor: string[]; autoShiftedFor: string[] }> {
  const { data: albums } = await admin
    .from("albums")
    .select("id,name,cover_image_url")
    .eq("kind", PICTURE_TABLE[kind]);
  const urls = new Set(rows.map((r) => r.image_url));
  const ids = new Set(rows.map((r) => r.id));
  const stillCoverFor: string[] = [];
  const autoShiftedFor: string[] = [];
  for (const album of albums ?? []) {
    if (album.cover_image_url) {
      if (urls.has(album.cover_image_url as string)) stillCoverFor.push(album.name as string);
      continue;
    }
    if (!rows.some((r) => r.album_id === album.id && !r.hidden)) continue;
    const { data: newest } = await withoutDeleted((skipDeleted) => {
      const q = admin
        .from(PICTURE_TABLE[kind])
        .select("id")
        .eq("album_id", album.id as string)
        .eq("hidden", false)
        .order("created_at", { ascending: false })
        .order("id")
        .limit(1);
      return skipDeleted ? q.is("removed_at", null) : q;
    });
    if (newest?.[0] && ids.has(newest[0].id as string)) autoShiftedFor.push(album.name as string);
  }
  return { stillCoverFor, autoShiftedFor };
}
