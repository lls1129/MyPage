"use server";

import { revalidatePath } from "next/cache";
import { purgeRenderedFor } from "@/lib/compose/server";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { chunks } from "@/lib/supabase/chunks";
import { removePictures } from "@/lib/supabase/pictures";
import { replaceOnPins } from "@/lib/supabase/pins";
import { dateChangeFromForm, storedDateFromInput } from "@/lib/photo-date";
import { slugify } from "@/lib/slug";
import { changeTags, parseTags } from "@/lib/tags";

export async function updatePhotoMeta(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const caption = String(formData.get("caption") ?? "").trim();
  const tagsRaw = String(formData.get("tags") ?? "");
  // Empty string means "uncategorized"; a uuid means assign to that album.
  const albumIdRaw = formData.get("album_id");
  const albumId =
    typeof albumIdRaw === "string" && albumIdRaw !== ""
      ? albumIdRaw
      : null;
  if (!id) return { ok: false, error: "Missing id." };
  const taken = dateChangeFromForm(formData.get("taken_at"), formData.get("taken_at_was"));
  if (!taken.ok) return { ok: false, error: taken.error };

  const admin = createAdminClient();
  const { error } = await admin
    .from("photos")
    .update({
      caption,
      tags: parseTags(tagsRaw),
      album_id: albumId,
      ...(taken.date !== undefined ? { taken_at: taken.date } : {}),
    })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true };
}


export async function togglePhotoHidden(id: string, nextHidden: boolean) {
  await requireAdmin();
  if (!id) return { ok: false, error: "Missing id." };

  const admin = createAdminClient();
  const { error } = await admin
    .from("photos")
    .update({ hidden: nextHidden })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/photos");
  return { ok: true };
}





// Delete = move to "recently deleted" (/admin/deleted), where photos can
// be put back. See lib/supabase/pictures.ts for the rules.
export async function deletePhoto(id: string) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "Missing id." };
  return deletePhotos([id]);
}

export async function deletePhotos(ids: string[]) {
  await requireAdmin();
  if (!Array.isArray(ids) || ids.length === 0)
    return { ok: false as const, error: "no photos selected" };
  const r = await removePictures(createAdminClient(), "photo", ids);
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

// Re-number a batch of photos by their position in the given list.
// Admin uses this for drag-and-drop reorder where dropping a photo
// at a new index has to update every neighbor's sort_order too.
// Renumbers by 10s so subsequent inserts have room to bisect.
export async function reorderPhotos(orderedIds: string[]) {
  await requireAdmin();
  if (!Array.isArray(orderedIds) || orderedIds.length === 0)
    return { ok: false as const, error: "no photos to reorder" };
  const admin = createAdminClient();
  // Update each row's sort_order. We do this as separate updates
  // rather than a batched upsert because upsert requires every
  // non-null column, and we only want to touch sort_order. N is
  // bounded by what fits on the current photo grid view, so the
  // round-trip count is fine in practice.
  let failed = 0;
  let firstError: string | null = null;
  for (let i = 0; i < orderedIds.length; i++) {
    const { error } = await admin
      .from("photos")
      .update({ sort_order: (i + 1) * 10 })
      .eq("id", orderedIds[i]);
    if (error) {
      failed += 1;
      if (!firstError) firstError = error.message;
    }
  }
  if (failed > 0)
    return {
      ok: false as const,
      error: `${failed} of ${orderedIds.length} updates failed${
        firstError ? `: ${firstError}` : ""
      }`,
    };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Reorder one photo relative to a neighbor — admin clicks ↑ or ↓
// on a tile in manual-sort mode and we swap sort_order between the
// two ids. Client computes which neighbor to swap with (since the
// client owns the displayed order).
export async function swapPhotoOrder(idA: string, idB: string) {
  await requireAdmin();
  if (!idA || !idB || idA === idB)
    return { ok: false as const, error: "need two distinct photo ids" };
  const admin = createAdminClient();
  const { data: rows, error } = await admin
    .from("photos")
    .select("id, sort_order")
    .in("id", [idA, idB]);
  if (error) return { ok: false as const, error: error.message };
  if (!rows || rows.length !== 2)
    return { ok: false as const, error: "couldn't find both photos" };
  const a = rows.find((r) => r.id === idA);
  const b = rows.find((r) => r.id === idB);
  if (!a || !b)
    return { ok: false as const, error: "couldn't find both photos" };
  const aOrder = (a.sort_order as number) ?? 0;
  const bOrder = (b.sort_order as number) ?? 0;
  // If both happen to be 0 (or equal), seed them with distinct
  // values so the swap is well-defined and the very next swap is
  // a real swap, not another collision.
  const nextA = aOrder === bOrder ? bOrder + 10 : bOrder;
  const nextB = aOrder === bOrder ? aOrder : aOrder;
  const [{ error: e1 }, { error: e2 }] = await Promise.all([
    admin.from("photos").update({ sort_order: nextA }).eq("id", idA),
    admin.from("photos").update({ sort_order: nextB }).eq("id", idB),
  ]);
  if (e1 || e2)
    return {
      ok: false as const,
      error: (e1 ?? e2)?.message ?? "swap failed",
    };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Bulk hide / unhide. Single batched update — RLS hides hidden rows
// from non-admin views automatically once written.
export async function setPhotosHidden(ids: string[], hidden: boolean) {
  await requireAdmin();
  if (!Array.isArray(ids) || ids.length === 0)
    return { ok: false as const, error: "no photos selected" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("photos")
    .update({ hidden })
    .in("id", ids);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Bulk "taken on": a day typed as 2026-12-20, or null to remove the date.
export async function setPhotosDate(ids: string[], day: string | null) {
  await requireAdmin();
  if (!Array.isArray(ids) || ids.length === 0)
    return { ok: false as const, error: "no photos selected" };
  const taken_at = day === null ? null : storedDateFromInput(String(day));
  if (day !== null && !taken_at)
    return { ok: false as const, error: "that isn't a date" };
  const { error } = await createAdminClient()
    .from("photos")
    .update({ taken_at })
    .in("id", ids);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true as const };
}

// Bulk tags: some to add, some to take off. A photo's other tags stay.
export async function changePhotosTags(ids: string[], change: { add?: string[]; remove?: string[] }) {
  await requireAdmin();
  if (!Array.isArray(ids) || ids.length === 0)
    return { ok: false as const, error: "no photos selected" };
  const [add, remove] = [change.add, change.remove].map((list) => parseTags((list ?? []).join(",")));
  if (!add.length && !remove.length) return { ok: false as const, error: "type a tag first" };

  const admin = createAdminClient();
  // Photos that end up with the same tags are saved together.
  const groups = new Map<string, { tags: string[]; ids: string[] }>();
  for (const part of chunks(ids)) {
    const { data, error } = await admin.from("photos").select("id, tags").in("id", part);
    if (error) return { ok: false as const, error: error.message };
    for (const { id, tags: had } of (data ?? []) as { id: string; tags: string[] | null }[]) {
      const tags = changeTags(had ?? [], add, remove);
      const key = JSON.stringify(tags);
      if (key === JSON.stringify(had ?? [])) continue;
      if (!groups.has(key)) groups.set(key, { tags, ids: [] });
      groups.get(key)!.ids.push(id);
    }
  }
  const saved = await Promise.all(
    Array.from(groups.values()).flatMap((g) =>
      chunks(g.ids).map((part) => admin.from("photos").update({ tags: g.tags }).in("id", part))
    )
  );
  revalidatePath("/", "layout");
  const error = saved.find((r) => r.error)?.error;
  return error ? { ok: false as const, error: error.message } : { ok: true as const };
}

// Bulk move to an album (or to uncategorized when albumId === null).
export async function setPhotosAlbum(
  ids: string[],
  albumId: string | null
) {
  await requireAdmin();
  if (!Array.isArray(ids) || ids.length === 0)
    return { ok: false as const, error: "no photos selected" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("photos")
    .update({ album_id: albumId })
    .in("id", ids);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Create a new album in the "photos" library. Returns the new row so
// the caller can update its UI immediately.
export async function createPhotoAlbum(name: string) {
  await requireAdmin();
  const trimmed = name.trim();
  if (!trimmed) return { ok: false as const, error: "name required" };
  const slug = slugify(trimmed);
  if (!slug) return { ok: false as const, error: "name produces an empty slug" };
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("albums")
    .insert({ name: trimmed, slug, kind: "photos" })
    .select()
    .single();
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  return { ok: true as const, album: data };
}

// Rename a photo album. Regenerates the slug from the new name so the
// /photos/album/[slug] URL matches what the admin typed; old URLs 404.
export async function renamePhotoAlbum(id: string, newName: string) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "missing album id" };
  const trimmed = newName.trim();
  if (!trimmed) return { ok: false as const, error: "name required" };
  const slug = slugify(trimmed);
  if (!slug) return { ok: false as const, error: "name produces an empty slug" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("albums")
    .update({ name: trimmed, slug })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Set the square crop rectangle for a photo album's cover. Coords are
// normalized to source W/H, and the UI is responsible for keeping the
// rect square in source pixels (w*sourceW == h*sourceH). Default
// (0,0,1,1) means "no crop" — the renderer falls back to object-cover.
export async function setPhotoAlbumCoverCrop(
  id: string,
  crop: { x: number; y: number; w: number; h: number }
) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "missing album id" };
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  const admin = createAdminClient();
  const { error } = await admin
    .from("albums")
    .update({
      cover_crop_x: clamp(crop.x),
      cover_crop_y: clamp(crop.y),
      cover_crop_w: clamp(crop.w),
      cover_crop_h: clamp(crop.h),
    })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Set or clear the cover image URL for a photo album. Pass null to
// clear (cover falls back to auto-picked most-recent photo). When the
// cover changes (pin a new image OR clear), the existing crop is no
// longer meaningful — reset it to the trivial default so the new
// cover renders as object-cover until admin re-crops.
export async function setPhotoAlbumCover(
  id: string,
  coverUrl: string | null
) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "missing album id" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("albums")
    .update({
      cover_image_url: coverUrl,
      cover_crop_x: 0,
      cover_crop_y: 0,
      cover_crop_w: 1,
      cover_crop_h: 1,
    })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Hide or unhide a photo album. Hidden albums vanish from public
// listings but stay visible to admin with a "hidden" badge.
export async function setPhotoAlbumHidden(id: string, hidden: boolean) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "missing album id" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("albums")
    .update({ hidden })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Delete a photo album. Photos in the album fall back to uncategorized
// via the album_id FK's ON DELETE SET NULL.
export async function deletePhotoAlbum(id: string) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "missing album id" };
  const admin = createAdminClient();
  await purgeRenderedFor(admin, "album", id);
  const { error } = await admin.from("albums").delete().eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  return { ok: true as const };
}

// Set decoration presets (frame, filter) on a photo album cover.
// Partial: only fields present in the patch are updated, so the UI
// can change one knob without touching the other. Pass `null` to
// clear a field.
export async function setPhotoAlbumCoverDecorations(
  id: string,
  patch: {
    frame?: string | null;
    filter?: string | null;
    frame_width?: string;
    frame_opacity?: number | null;
  }
) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "missing album id" };
  const updates: Record<string, string | number | null> = {};
  if ("frame" in patch) updates.cover_frame = patch.frame ?? null;
  if ("filter" in patch) updates.cover_filter = patch.filter ?? null;
  if ("frame_width" in patch && patch.frame_width)
    updates.cover_frame_width = patch.frame_width;
  if ("frame_opacity" in patch)
    updates.cover_frame_opacity = patch.frame_opacity ?? null;
  if (Object.keys(updates).length === 0) return { ok: true as const };
  const admin = createAdminClient();
  const { error } = await admin.from("albums").update(updates).eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Set the album's title placement (where name+count renders on the
// card). Accepts any string; the renderer falls back to "below" for
// unknown values so a typo can't blank the title.
export async function setPhotoAlbumTitlePlacement(
  id: string,
  placement: string
) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "missing album id" };
  if (typeof placement !== "string" || placement.length === 0)
    return { ok: false as const, error: "missing title placement" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("albums")
    .update({ title_placement: placement })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Patch the album's title_style jsonb. Caller passes a flat object;
// we merge with the existing value so partial updates don't clobber
// fields the UI isn't currently editing.
export async function setPhotoAlbumTitleStyle(
  id: string,
  style: Record<string, unknown>
) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "missing album id" };
  if (!style || typeof style !== "object")
    return { ok: false as const, error: "style must be an object" };
  const admin = createAdminClient();
  const { data: cur, error: readErr } = await admin
    .from("albums")
    .select("title_style")
    .eq("id", id)
    .single();
  if (readErr) return { ok: false as const, error: readErr.message };
  const merged = {
    ...((cur?.title_style ?? {}) as Record<string, unknown>),
    ...style,
  };
  const { error } = await admin
    .from("albums")
    .update({ title_style: merged })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Copy a title placement + style to every photo album. Used by the
// "apply to all albums" checkbox in the admin's title settings —
// admin tweaks one album's look + opts in to broadcast.
export async function setAllPhotoAlbumsTitle(
  placement: string | null,
  style: Record<string, unknown> | null
) {
  await requireAdmin();
  const updates: Record<string, unknown> = {};
  if (placement && placement.length > 0) updates.title_placement = placement;
  if (style) updates.title_style = style;
  if (Object.keys(updates).length === 0) return { ok: true as const };
  const admin = createAdminClient();
  const { error } = await admin
    .from("albums")
    .update(updates)
    .eq("kind", "photos");
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  return { ok: true as const };
}

// Replace a photo album's cover_overlays array. Client computes
// the next array (add / remove / reposition / restyle), ships the
// whole thing. Shape validated by the renderer's normalizer so we
// don't need to deep-validate here — typed `unknown[]` to keep the
// action permissive and let the UI evolve without action churn.
export async function setPhotoAlbumCoverOverlays(
  id: string,
  overlays: unknown
) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "missing album id" };
  if (!Array.isArray(overlays))
    return { ok: false as const, error: "overlays must be an array" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("albums")
    .update({ cover_overlays: overlays })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Replace a photo album's cover_history. The client computes the
// next array using the helpers in lib/cover-history.ts and ships
// the whole thing — keeps the server side trivially correct, and
// dragging a crop on one device shows up as a recent on another.
export async function setPhotoAlbumCoverHistory(
  id: string,
  entries: unknown
) {
  await requireAdmin();
  if (!id) return { ok: false as const, error: "missing album id" };
  if (!Array.isArray(entries))
    return { ok: false as const, error: "history must be an array" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("albums")
    .update({ cover_history: entries })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Assign a photo to an album (or null to make it uncategorized).
export async function setPhotoAlbum(
  photoId: string,
  albumId: string | null
) {
  await requireAdmin();
  if (!photoId) return { ok: false as const, error: "missing photo id" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("photos")
    .update({ album_id: albumId })
    .eq("id", photoId);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/photos");
  if (albumId) revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true as const };
}

// Move a photo row from `photos` into `astrophotos`. The file in Storage
// stays where it is — only the DB row migrates. The destination album's
// object_name defaults to the source caption (admin can edit afterward).
export async function convertPhotoToAstrophoto(id: string) {
  await requireAdmin();
  if (!id) return { ok: false, error: "Missing id." };

  const admin = createAdminClient();
  const { data: row, error: fetchErr } = await admin
    .from("photos")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (fetchErr) return { ok: false, error: fetchErr.message };
  if (!row) return { ok: false, error: "Photo not found." };
  if (row.video_url) return { ok: false, error: "a video can’t become an astrophoto." };

  const caption: string = row.caption ?? "";
  const objectName = caption.trim().slice(0, 80) || "untitled";

  const { data: made, error: insertErr } = await admin
    .from("astrophotos")
    .insert({
      image_url: row.image_url,
      object_name: objectName,
      caption,
      taken_at: row.taken_at,
      hidden: row.hidden,
      rotation: row.rotation ?? 0,
      flipped: Boolean(row.flipped),
      width: row.width,
      height: row.height,
    })
    .select("id")
    .single();
  if (insertErr) return { ok: false, error: insertErr.message };
  await replaceOnPins(admin, id, made.id as string);

  // The new astrophoto row starts without edits; its picture is
  // rendered fresh, so drop this row's history + finished pictures.
  await purgeRenderedFor(admin, "photo", id);
  const { error: deleteErr } = await admin.from("photos").delete().eq("id", id);
  if (deleteErr) {
    return {
      ok: false,
      error: `Inserted into astrophotos but couldn't delete original: ${deleteErr.message}`,
    };
  }

  revalidatePath("/photos");
  revalidatePath("/astronomy");
  return { ok: true };
}
