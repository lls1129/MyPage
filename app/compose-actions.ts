"use server";

// Server actions for finished pictures + edit history. The browser
// renders (lib/compose/render.ts); the server decides WHAT should be
// rendered (spec + key), stores the result, and keeps versions.

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLive } from "@/lib/deleted";
import type { Photo } from "@/lib/supabase/photos";
import type { Astrophoto } from "@/lib/supabase/astrophotos";
import { storageRefFromUrl } from "@/lib/supabase/storage-utils";
import {
  albumEditsToColumns,
  editsKey,
  isIdentitySpec,
  normalizeAlbumEdits,
  normalizePhotoEdits,
  photoEditsToColumns,
  type AnyEdits,
  type RenderKind,
  type RenderSpec,
} from "@/lib/compose/spec";
import {
  TABLE,
  isStale,
  loadAllTargets,
  loadTarget,
  removeRenderedFiles,
  type TargetState,
} from "@/lib/compose/server";

type Admin = ReturnType<typeof createAdminClient>;

/** Versions kept per target; older ones (and their files) are pruned. */
const VERSION_LIMIT = 30;

export type RenderJob = { kind: RenderKind; id: string; spec: RenderSpec; key: string; versionId: string | null };

export type SaveResult =
  | { ok: true; job: RenderJob | null }
  | { ok: false; error: string };

function isKind(k: unknown): k is RenderKind {
  return k === "photo" || k === "astrophoto" || k === "album";
}

function revalidateAll() {
  // Finished pictures appear on most pages (grids, lightbox deep links,
  // home tiles, search, explore, pets) — refresh the whole tree.
  revalidatePath("/", "layout");
}

/**
 * If the target's current state needs no render (no edits, or nothing
 * to show), store that directly and return null. Otherwise return the
 * job the browser must render.
 */
async function settleOrJob(
  admin: Admin,
  t: TargetState,
  versionId: string | null
): Promise<RenderJob | null> {
  if (!t.spec || !t.key) {
    await admin
      .from(TABLE[t.kind])
      .update({ rendered_url: null, rendered_key: null, rendered_w: null, rendered_h: null })
      .eq("id", t.id);
    return null;
  }
  if (isIdentitySpec(t.spec)) {
    const patch = { rendered_url: t.spec.source, rendered_key: t.key, rendered_w: null, rendered_h: null };
    await admin.from(TABLE[t.kind]).update(patch).eq("id", t.id);
    if (versionId) {
      await admin
        .from("edit_versions")
        .update({ rendered_url: t.spec.source, rendered_key: t.key })
        .eq("id", versionId);
    }
    return null;
  }
  return { kind: t.kind, id: t.id, spec: t.spec, key: t.key, versionId };
}

async function insertVersion(
  admin: Admin,
  t: TargetState,
  source: "edit" | "revert" | "upload" | "backfill" | "original"
): Promise<string | null> {
  const { data, error } = await admin
    .from("edit_versions")
    .insert({
      target_kind: t.kind,
      target_id: t.id,
      edits: t.edits,
      edits_key: editsKey(t.edits),
      source,
    })
    .select("id")
    .single();
  if (error) return null;
  await pruneVersions(admin, t.kind, t.id);
  return data.id as string;
}

/** Before the first save of a target, record how it looked until now
 *  (with its current finished picture, if that is still up to date) so
 *  the state from before the history began can always be restored. */
async function ensureOriginalVersion(admin: Admin, kind: RenderKind, id: string) {
  const { count } = await admin
    .from("edit_versions")
    .select("id", { count: "exact", head: true })
    .eq("target_kind", kind)
    .eq("target_id", id);
  if (count) return;
  const t = await loadTarget(admin, kind, id);
  if (!t) return;
  const fresh = !!t.key && t.stored.key === t.key && !!t.stored.url;
  await admin.from("edit_versions").insert({
    target_kind: kind,
    target_id: id,
    edits: t.edits,
    edits_key: editsKey(t.edits),
    source: "original",
    rendered_url: fresh ? t.stored.url : null,
    rendered_key: fresh ? t.stored.key : null,
    rendered_w: fresh ? t.stored.w : null,
    rendered_h: fresh ? t.stored.h : null,
  });
}

/** Keep the newest VERSION_LIMIT versions; delete older rows + any
 *  rendered file nothing else references. */
async function pruneVersions(admin: Admin, kind: RenderKind, id: string) {
  const { data } = await admin
    .from("edit_versions")
    .select("id,rendered_url")
    .eq("target_kind", kind)
    .eq("target_id", id)
    .order("created_at", { ascending: false });
  if (!data || data.length <= VERSION_LIMIT) return;
  const keep = data.slice(0, VERSION_LIMIT);
  const drop = data.slice(VERSION_LIMIT);
  const { data: row } = await admin.from(TABLE[kind]).select("rendered_url").eq("id", id).maybeSingle();
  const live = new Set<string>([
    ...keep.map((v) => v.rendered_url as string | null).filter((u): u is string => !!u),
    ...(row?.rendered_url ? [row.rendered_url as string] : []),
  ]);
  await admin.from("edit_versions").delete().in("id", drop.map((v) => v.id as string));
  await removeRenderedFiles(
    admin,
    drop.map((v) => v.rendered_url as string | null).filter((u): u is string => !!u && !live.has(u))
  );
}

// ---- public actions ----------------------------------------------------

/**
 * Save a complete edit state for one target from the editor. Writes the
 * columns, records a version, and returns the render job (or null when
 * the finished picture is simply the original file).
 */
export async function saveEdits(kind: RenderKind, id: string, rawEdits: unknown): Promise<SaveResult> {
  await requireAdmin();
  if (!isKind(kind) || typeof id !== "string") return { ok: false, error: "bad target" };
  const admin = createAdminClient();
  const cols =
    kind === "album"
      ? albumEditsToColumns(normalizeAlbumEdits(rawEdits))
      : photoEditsToColumns(normalizePhotoEdits(rawEdits));
  await ensureOriginalVersion(admin, kind, id);
  const { error } = await admin.from(TABLE[kind]).update(cols).eq("id", id);
  if (error) return { ok: false, error: error.message };
  const t = await loadTarget(admin, kind, id);
  if (!t) return { ok: false, error: "not found" };
  const versionId = await insertVersion(admin, t, "edit");
  const job = await settleOrJob(admin, t, versionId);
  revalidateAll();
  return { ok: true, job };
}

/** Signed upload slot for a finished picture. */
export async function signRenderUpload(
  kind: RenderKind,
  id: string
): Promise<{ ok: true; path: string; token: string; publicUrl: string; bucket: string } | { ok: false; error: string }> {
  await requireAdmin();
  if (!isKind(kind)) return { ok: false, error: "bad target" };
  const admin = createAdminClient();
  const t = await loadTarget(admin, kind, id);
  if (!t) return { ok: false, error: "not found" };
  const path = `rendered/${kind}/${id}/${crypto.randomUUID()}.jpg`;
  const { data, error } = await admin.storage.from(t.bucket).createSignedUploadUrl(path);
  if (error) return { ok: false, error: error.message };
  const { data: pub } = admin.storage.from(t.bucket).getPublicUrl(path);
  return { ok: true, path, token: data.token, publicUrl: pub.publicUrl, bucket: t.bucket };
}

/**
 * Record an uploaded finished picture. Rejected (and the file removed)
 * if the target changed since the job was issued — a newer job wins.
 */
export async function commitRender(
  kind: RenderKind,
  id: string,
  key: string,
  url: string,
  w: number,
  h: number,
  versionId: string | null
): Promise<{ ok: true } | { ok: false; error: string; stale?: boolean }> {
  await requireAdmin();
  if (!isKind(kind)) return { ok: false, error: "bad target" };
  const admin = createAdminClient();
  const t = await loadTarget(admin, kind, id);
  if (!t) return { ok: false, error: "not found" };
  const ref = storageRefFromUrl(url);
  if (!ref || !ref.key.startsWith(`rendered/${kind}/${id}/`)) return { ok: false, error: "bad url" };
  if (t.key !== key) {
    await removeRenderedFiles(admin, [url]);
    return { ok: false, error: "changed while rendering", stale: true };
  }
  const prev = t.stored.url;
  const { error } = await admin
    .from(TABLE[kind])
    .update({ rendered_url: url, rendered_key: key, rendered_w: Math.round(w), rendered_h: Math.round(h) })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  if (versionId) {
    await admin
      .from("edit_versions")
      .update({ rendered_url: url, rendered_key: key, rendered_w: Math.round(w), rendered_h: Math.round(h) })
      .eq("id", versionId);
  }
  // The previous picture stays if a version still points at it.
  if (prev && prev !== url) {
    const { count } = await admin
      .from("edit_versions")
      .select("id", { count: "exact", head: true })
      .eq("rendered_url", prev);
    if (!count) await removeRenderedFiles(admin, [prev]);
  }
  revalidateAll();
  return { ok: true };
}

/** Render jobs for everything whose finished picture is missing or out
 *  of date. `force` re-renders everything that needs a render. */
export async function listRenderJobs(force = false): Promise<RenderJob[]> {
  await requireAdmin();
  const admin = createAdminClient();
  const all = await loadAllTargets(admin);
  const jobs: RenderJob[] = [];
  let settled = false;
  for (const t of all) {
    if (!force && !isStale(t)) continue;
    const job = await settleOrJob(admin, t, null);
    if (job) jobs.push(job);
    else settled = true;
  }
  if (settled) revalidateAll();
  return jobs;
}

/** Job for one target if it's stale (after a quick action elsewhere). */
export async function renderJobFor(kind: RenderKind, id: string): Promise<RenderJob | null> {
  await requireAdmin();
  if (!isKind(kind)) return null;
  const admin = createAdminClient();
  const t = await loadTarget(admin, kind, id);
  if (!t || !isStale(t)) return null;
  const job = await settleOrJob(admin, t, null);
  if (!job) revalidateAll();
  return job;
}

// ---- history -----------------------------------------------------------

export type VersionInfo = {
  id: string;
  created_at: string;
  source: string;
  rendered_url: string | null;
  current: boolean;
  edits: AnyEdits;
};

export async function listVersions(kind: RenderKind, id: string): Promise<VersionInfo[]> {
  await requireAdmin();
  if (!isKind(kind)) return [];
  const admin = createAdminClient();
  const t = await loadTarget(admin, kind, id);
  if (!t) return [];
  const { data } = await admin
    .from("edit_versions")
    .select("id,created_at,source,rendered_url,edits_key,edits")
    .eq("target_kind", kind)
    .eq("target_id", id)
    .order("created_at", { ascending: false });
  const cur = editsKey(t.edits);
  let marked = false;
  return (data ?? []).map((v) => {
    const current = !marked && v.edits_key === cur;
    if (current) marked = true;
    return {
      id: v.id as string,
      created_at: v.created_at as string,
      source: v.source as string,
      rendered_url: (v.rendered_url as string | null) ?? null,
      current,
      edits:
        kind === "album" ? normalizeAlbumEdits(v.edits) : normalizePhotoEdits(v.edits),
    };
  });
}

/**
 * Make an older (or newer) saved version current again. Newer versions
 * are kept, so this is reversible ("restore"). Reuses the version's
 * finished picture when it still matches; otherwise returns a job.
 */
export async function restoreVersion(versionId: string): Promise<SaveResult> {
  await requireAdmin();
  const admin = createAdminClient();
  const { data: v } = await admin.from("edit_versions").select("*").eq("id", versionId).maybeSingle();
  if (!v || !isKind(v.target_kind)) return { ok: false, error: "version not found" };
  const kind = v.target_kind as RenderKind;
  const cols =
    kind === "album"
      ? albumEditsToColumns(normalizeAlbumEdits(v.edits))
      : photoEditsToColumns(normalizePhotoEdits(v.edits));
  const { error } = await admin.from(TABLE[kind]).update(cols).eq("id", v.target_id);
  if (error) return { ok: false, error: error.message };
  const t = await loadTarget(admin, kind, v.target_id as string);
  if (!t) return { ok: false, error: "not found" };
  if (t.key && v.rendered_url && v.rendered_key === t.key) {
    await admin
      .from(TABLE[kind])
      .update({
        rendered_url: v.rendered_url,
        rendered_key: v.rendered_key,
        rendered_w: v.rendered_w,
        rendered_h: v.rendered_h,
      })
      .eq("id", t.id);
    revalidateAll();
    return { ok: true, job: null };
  }
  // Same edits but the picture no longer matches (e.g. the album's
  // filter changed since): render again, attached to this version.
  const job = await settleOrJob(admin, t, v.id as string);
  revalidateAll();
  return { ok: true, job };
}

// ---- copies --------------------------------------------------------------

export type PictureRow = { photo: Photo; astrophoto: Astrophoto };

export type CopyResult<Row> = { ok: true; row: Row; job: RenderJob | null } | { ok: false; error: string };

/** The copy needs a finished picture of its own (deleting one of the two
 *  deletes its files). Copying the file on the server means the new photo
 *  looks right from the first moment; null when that isn't possible, and
 *  the browser renders it instead. */
async function copyFinishedPicture(
  admin: Admin,
  kind: keyof PictureRow,
  row: Record<string, unknown>,
  newId: string
): Promise<string | null> {
  const url = row.rendered_url as string | null | undefined;
  if (!url) return null;
  if (url === row.image_url) return url; // no edits: the original itself
  const ref = storageRefFromUrl(url);
  if (!ref || !ref.key.startsWith("rendered/")) return null;
  const to = `rendered/${kind}/${newId}/${crypto.randomUUID()}.jpg`;
  const { error } = await admin.storage.from(ref.bucket).copy(ref.key, to);
  return error ? null : admin.storage.from(ref.bucket).getPublicUrl(to).data.publicUrl;
}

/**
 * Another version of a photo: a new row that shows the same original
 * file with its own edits, caption, album and visibility, so changing or
 * deleting one never touches the other.
 *
 * `rawEdits` starts the copy from other edits than the photo's current
 * ones (an unsaved draft, or an older version from its history).
 */
export async function copyPicture<K extends keyof PictureRow>(
  kind: K,
  id: string,
  rawEdits?: unknown
): Promise<CopyResult<PictureRow[K]>> {
  await requireAdmin();
  if ((kind !== "photo" && kind !== "astrophoto") || typeof id !== "string") return { ok: false, error: "bad target" };
  const admin = createAdminClient();
  const table = TABLE[kind];
  const { data: row, error } = await admin.from(table).select("*").eq("id", id).maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!row || !isLive(row)) return { ok: false, error: "that photo is no longer there" };

  // Just after the versions it belongs with: lists are newest first, so
  // that is a moment before the oldest of them. The copy then sits next to
  // the photo, and never becomes an album's automatic (newest) cover.
  const { data: family } = await admin
    .from(table)
    .select("created_at")
    .eq("image_url", row.image_url)
    .order("created_at", { ascending: true })
    .limit(1);
  const oldest = Date.parse((family?.[0]?.created_at as string | undefined) ?? row.created_at);

  const newId = crypto.randomUUID();
  const copy: Record<string, unknown> = {
    ...row,
    ...(rawEdits === undefined ? {} : photoEditsToColumns(normalizePhotoEdits(rawEdits))),
    id: newId,
    created_at: new Date(oldest - 1).toISOString(),
  };
  // Other edits need their own render anyway, so only the plain copy
  // starts from the finished picture that's already there.
  const picture = rawEdits === undefined ? await copyFinishedPicture(admin, kind, row, newId) : null;
  if ("rendered_url" in row) {
    copy.rendered_url = picture;
    copy.rendered_key = picture ? row.rendered_key : null;
    copy.rendered_w = picture ? row.rendered_w : null;
    copy.rendered_h = picture ? row.rendered_h : null;
  }
  const { data: inserted, error: insertError } = await admin.from(table).insert(copy).select("*").single();
  if (insertError) {
    if (picture) await removeRenderedFiles(admin, [picture]);
    return { ok: false, error: insertError.message };
  }
  const t = await loadTarget(admin, kind, newId);
  const job = t && isStale(t) ? await settleOrJob(admin, t, null) : null;
  revalidateAll();
  return { ok: true, row: inserted, job };
}

export type QuickPatch = {
  frame?: string | null;
  filter?: string | null;
  frame_width?: string | null;
  frame_opacity?: number | null;
  /** Relative quarter turn (photos). */
  rotate?: "left" | "right";
  /** Toggle horizontal flip (photos). */
  flip?: true;
};

/**
 * One-tap edits from outside the editor (grid rotate buttons, lightbox
 * frame / filter chips…). Same path as saveEdits: columns + a history
 * version + a render job, so nothing bypasses the finished picture.
 */
export async function quickEdit(kind: RenderKind, id: string, patch: QuickPatch): Promise<SaveResult> {
  await requireAdmin();
  if (!isKind(kind)) return { ok: false, error: "bad target" };
  const admin = createAdminClient();
  const t = await loadTarget(admin, kind, id);
  if (!t) return { ok: false, error: "not found" };
  const e = { ...t.edits } as Record<string, unknown>;
  if ("frame" in patch) e.frame = patch.frame ?? null;
  if ("filter" in patch) e.filter = patch.filter ?? null;
  if ("frame_width" in patch) e.frame_width = patch.frame_width ?? null;
  if (kind === "album" && "frame_opacity" in patch) e.frame_opacity = patch.frame_opacity ?? null;
  if (kind !== "album") {
    const rot = (e.rotation as number) ?? 0;
    if (patch.rotate) e.rotation = (rot + (patch.rotate === "right" ? 90 : 270)) % 360;
    if (patch.flip) e.flipped = !e.flipped;
  }
  return saveEdits(kind, id, e);
}
