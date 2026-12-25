"use server";

import type { Pickable, PickList } from "@/app/components/PhotoPicker";
import { requireAdmin } from "@/lib/auth";
import { finishedOf, type FinishedRow } from "@/lib/compose/finished";
import { isStale, loadAllTargets } from "@/lib/compose/server";
import { isIdentitySpec } from "@/lib/compose/spec";
import { createAdminClient } from "@/lib/supabase/admin";
import { listAlbums } from "@/lib/supabase/albums";
import { listAstrophotos } from "@/lib/supabase/astrophotos";
import { listAllPhotosAsAdmin, listPhotos } from "@/lib/supabase/photos";

const FAILED = { ok: false as const, error: "your photos couldn’t be loaded. try again in a moment." };

function pickable(row: FinishedRow & { id: string }, name: string | null, ...about: (string | null | undefined)[]): Pickable {
  return { id: row.id, src: finishedOf(row)?.src ?? "", name: name ?? "", about: about.filter(Boolean).join(" · ") };
}

/** For pins: every photo, hidden ones too. (Visitors only see on a pin what
 *  they may see anyway.) */
export async function photosForPins(): Promise<PickList> {
  await requireAdmin();
  const [photos, albums] = await Promise.all([listAllPhotosAsAdmin(), listAlbums("photos", true)]);
  if (photos.kind !== "ok") return FAILED;
  const album = new Map(albums.map((a) => [a.id, a.name]));
  return { ok: true, photos: photos.photos.map((p) => pickable(p, p.caption, album.get(p.album_id ?? ""), ...p.tags)) };
}

/** For posts, which get a copy of the picture: only what visitors can see,
 *  so that nothing hidden is published by accident. Astrophotos too. */
export async function photosForPosts(): Promise<PickList> {
  await requireAdmin();
  const [photos, astro, photoAlbums, astroAlbums, targets] = await Promise.all([
    listPhotos(),
    listAstrophotos(),
    listAlbums("photos"),
    listAlbums("astrophotos"),
    loadAllTargets(createAdminClient()),
  ]);
  if (photos.kind !== "ok" || astro.kind !== "ok") return FAILED;
  const album = new Map([...photoAlbums, ...astroAlbums].map((a) => [a.id, a.name]));
  const visible = [
    ...photos.photos.map((p) => pickable(p, p.caption, album.get(p.album_id ?? ""), ...p.tags)),
    ...astro.astrophotos.map((a) => pickable(a, a.object_name, album.get(a.album_id ?? ""), a.caption, "astrophoto")),
  ];
  // Edited a moment ago: until the finished picture is stored there is only
  // the one from before, which may show what has just been cropped away.
  const untouched = (t: (typeof targets)[number]) => !t.stored.url && !!t.spec && isIdentitySpec(t.spec);
  const unfinished = new Set(targets.filter((t) => isStale(t) && !untouched(t)).map((t) => t.id));
  const ready = visible.filter((p) => !unfinished.has(p.id));

  const hidden = targets.filter((t) => t.kind !== "album").length - visible.length;
  const waiting = visible.length - ready.length;
  const leftOut = [hidden > 0 && `${hidden} hidden`, waiting > 0 && `${waiting} whose edit isn’t finished yet`].filter(Boolean);
  return { ok: true, photos: ready, leftOut: leftOut.join(", ") };
}
