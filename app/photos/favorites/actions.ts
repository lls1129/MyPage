"use server";

import { fetchPhotosByIds } from "@/lib/supabase/photos";

export type FavPhoto = {
  id: string;
  caption: string;
  src: string;
  w: number | null;
  h: number | null;
  video_url: string | null;
  video_seconds: number | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Public data for a visitor's favourites (hidden photos never returned).
 *  Unknown / deleted ids are simply missing from the result. */
export async function getFavoritePhotos(ids: unknown): Promise<FavPhoto[]> {
  if (!Array.isArray(ids)) return [];
  const clean = ids.filter((x): x is string => typeof x === "string" && UUID.test(x)).slice(0, 500);
  const map = await fetchPhotosByIds(clean);
  const out: FavPhoto[] = [];
  for (const id of clean) {
    const p = map.get(id);
    if (!p || p.hidden) continue;
    const rendered = !!p.rendered_url;
    out.push({
      id: p.id,
      caption: p.caption ?? "",
      src: p.rendered_url || p.image_url,
      w: (rendered ? p.rendered_w : p.width) ?? null,
      h: (rendered ? p.rendered_h : p.height) ?? null,
      video_url: p.video_url ?? null,
      video_seconds: p.video_seconds ?? null,
    });
  }
  return out;
}
