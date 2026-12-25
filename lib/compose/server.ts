// Server-side view of finished pictures: load a target row, work out
// the spec it SHOULD be rendered with (album inheritance + auto-picked
// covers included), and compare against what's stored.

import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { storageRefFromUrl } from "@/lib/supabase/storage-utils";
import { withoutDeleted } from "@/lib/supabase/missing";
import { isLive } from "@/lib/deleted";
import {
  albumEditsFromRow,
  albumSpec,
  photoEditsFromRow,
  photoSpec,
  renderKey,
  type AnyEdits,
  type RenderKind,
  type RenderSpec,
} from "./spec";

type Admin = ReturnType<typeof createAdminClient>;

export const TABLE: Record<RenderKind, "photos" | "astrophotos" | "albums"> = {
  photo: "photos",
  astrophoto: "astrophotos",
  album: "albums",
};

export type TargetState = {
  kind: RenderKind;
  id: string;
  /** null when there's nothing to render (album with no photos). */
  spec: RenderSpec | null;
  key: string | null;
  edits: AnyEdits;
  /** Storage bucket for this target's rendered files. */
  bucket: "photos" | "astrophotos";
  imageUrl: string | null;
  stored: {
    url: string | null;
    key: string | null;
    w: number | null;
    h: number | null;
  };
  /** Paths to revalidate after the picture changes. */
  albumSlug: string | null;
};

type Row = Record<string, unknown>;

function storedOf(row: Row): TargetState["stored"] {
  return {
    url: (row.rendered_url as string | null) ?? null,
    key: (row.rendered_key as string | null) ?? null,
    w: (row.rendered_w as number | null) ?? null,
    h: (row.rendered_h as number | null) ?? null,
  };
}

/** Effective album cover: pinned, else newest non-hidden photo. */
async function albumSource(admin: Admin, album: Row): Promise<string | null> {
  if (typeof album.cover_image_url === "string" && album.cover_image_url) {
    return album.cover_image_url;
  }
  const table = album.kind === "astrophotos" ? "astrophotos" : "photos";
  const { data } = await withoutDeleted((skipDeleted) => {
    const q = admin
      .from(table)
      .select("image_url")
      .eq("album_id", album.id as string)
      .eq("hidden", false)
      .order("created_at", { ascending: false })
      .order("id")
      .limit(1);
    return skipDeleted ? q.is("removed_at", null) : q;
  });
  return (data?.[0]?.image_url as string | undefined) ?? null;
}

function photoState(kind: "photo" | "astrophoto", row: Row, album: Row | null): TargetState {
  const edits = photoEditsFromRow(row);
  const albumFilter =
    album && typeof album.cover_filter === "string" && album.cover_filter ? album.cover_filter : null;
  const spec = photoSpec(row.image_url as string, edits, albumFilter);
  return {
    kind,
    id: row.id as string,
    spec,
    key: renderKey(spec),
    edits,
    bucket: kind === "photo" ? "photos" : "astrophotos",
    imageUrl: row.image_url as string,
    stored: storedOf(row),
    albumSlug: (album?.slug as string | undefined) ?? null,
  };
}

async function albumState(admin: Admin, row: Row): Promise<TargetState> {
  const edits = albumEditsFromRow(row);
  const source = await albumSource(admin, row);
  const spec = source ? albumSpec(source, edits) : null;
  return {
    kind: "album",
    id: row.id as string,
    spec,
    key: spec ? renderKey(spec) : null,
    edits,
    bucket: row.kind === "astrophotos" ? "astrophotos" : "photos",
    imageUrl: source,
    stored: storedOf(row),
    albumSlug: (row.slug as string) ?? null,
  };
}

export async function loadTarget(admin: Admin, kind: RenderKind, id: string): Promise<TargetState | null> {
  const { data: row } = await admin.from(TABLE[kind]).select("*").eq("id", id).maybeSingle();
  if (!row) return null;
  if (kind === "album") return albumState(admin, row);
  let album: Row | null = null;
  if (row.album_id) {
    const { data } = await admin.from("albums").select("*").eq("id", row.album_id).maybeSingle();
    album = data ?? null;
  }
  return photoState(kind, row, album);
}

/** Every target, with its expected spec — for stale detection. */
export async function loadAllTargets(admin: Admin): Promise<TargetState[]> {
  const [{ data: allPhotos }, { data: allAstros }, { data: albums }] = await Promise.all([
    admin.from("photos").select("*"),
    admin.from("astrophotos").select("*"),
    admin.from("albums").select("*"),
  ]);
  // Deleted pictures need no rendering, and can't be an album's cover.
  const photos = allPhotos?.filter(isLive);
  const astros = allAstros?.filter(isLive);
  const albumById = new Map<string, Row>((albums ?? []).map((a) => [a.id as string, a]));
  const out: TargetState[] = [];
  for (const r of photos ?? []) out.push(photoState("photo", r, albumById.get(r.album_id as string) ?? null));
  for (const r of astros ?? []) out.push(photoState("astrophoto", r, albumById.get(r.album_id as string) ?? null));
  // Auto-picked covers: newest non-hidden row per album, from the lists
  // we already have (same rule as withCovers).
  const newest = new Map<string, { url: string; at: string; id: string }>();
  for (const r of [...(photos ?? []), ...(astros ?? [])]) {
    if (!r.album_id || r.hidden) continue;
    const cur = newest.get(r.album_id as string);
    const [at, id] = [r.created_at as string, r.id as string];
    if (!cur || at > cur.at || (at === cur.at && id < cur.id)) {
      newest.set(r.album_id as string, { url: r.image_url as string, at, id });
    }
  }
  for (const a of albums ?? []) {
    const edits = albumEditsFromRow(a);
    const source = edits.cover_image_url ?? newest.get(a.id as string)?.url ?? null;
    const spec = source ? albumSpec(source, edits) : null;
    out.push({
      kind: "album",
      id: a.id as string,
      spec,
      key: spec ? renderKey(spec) : null,
      edits,
      bucket: a.kind === "astrophotos" ? "astrophotos" : "photos",
      imageUrl: source,
      stored: storedOf(a),
      albumSlug: (a.slug as string) ?? null,
    });
  }
  return out;
}

export function isStale(t: TargetState): boolean {
  if (!t.key) return t.stored.url !== null; // nothing to show, but something stored
  return t.stored.key !== t.key || !t.stored.url;
}

/** Only ever deletes files under rendered/ — never an original upload. */
export async function removeRenderedFiles(admin: Admin, urls: string[]) {
  const byBucket = new Map<string, string[]>();
  for (const u of new Set(urls)) {
    const ref = storageRefFromUrl(u);
    if (!ref || !ref.key.startsWith("rendered/")) continue;
    byBucket.set(ref.bucket, [...(byBucket.get(ref.bucket) ?? []), ref.key]);
  }
  for (const [bucket, keys] of byBucket) {
    await admin.storage.from(bucket).remove(keys);
  }
}

/**
 * Delete flows: drop a target's history and every finished-picture file
 * it owns (only files under rendered/ — never the original upload).
 * Reads the row's current picture itself, so call it BEFORE deleting the
 * row — or pass that picture as `current` when the row is already gone.
 */
export async function purgeRenderedFor(admin: Admin, kind: RenderKind, id: string, current?: string | null) {
  const [{ data: versions }, picture] = await Promise.all([
    admin.from("edit_versions").select("rendered_url").eq("target_kind", kind).eq("target_id", id),
    current !== undefined
      ? current
      : admin
          .from(TABLE[kind])
          .select("rendered_url")
          .eq("id", id)
          .maybeSingle()
          .then(({ data }) => (data?.rendered_url as string | null) ?? null),
  ]);
  await admin.from("edit_versions").delete().eq("target_kind", kind).eq("target_id", id);
  await removeRenderedFiles(
    admin,
    [...(versions ?? []).map((v) => v.rendered_url as string | null), picture].filter((u): u is string => !!u)
  );
}
