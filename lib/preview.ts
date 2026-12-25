// What a link to this site looks like when somebody shares it in a chat:
// the page's title, a line of text and a picture. Pages without a picture of
// their own get the general one (app/opengraph-image.tsx).

import type { Metadata } from "next";
import { finishedOf, type Finished } from "./compose/finished";
import { optimizedSrc } from "./image-url";
import { photoDateLabel } from "./photo-date";
import type { AlbumWithCover } from "./supabase/albums";
import type { Photo } from "./supabase/photos";

/** For every page. Next doesn't merge this: a page that sets `openGraph`
 *  has to repeat it. */
export const OPEN_GRAPH = { siteName: "my world", type: "website" } as const;

/** Some apps don't show pictures of several MB, so previews get a small one. */
const WIDTH = 1200;

function smaller({ src, w, h }: Finished, alt: string) {
  const url = optimizedSrc(src, WIDTH);
  if (!w || !h) return { url, alt };
  const scale = url === src ? 1 : Math.min(1, WIDTH / w);
  return { url, alt, width: Math.round(w * scale), height: Math.round(h * scale) };
}

export function linkPreview(title: string, description: string, picture: Finished | null): Metadata {
  return {
    title: `${title} · my world`,
    description,
    ...(picture ? { openGraph: { ...OPEN_GRAPH, images: [smaller(picture, title)] } } : {}),
  };
}

export function photoPreview(photo: Photo, album: { name: string } | null): Metadata {
  const from = album ? `from “${album.name}”` : "";
  const text = [photoDateLabel(photo.taken_at), photo.caption && from].filter(Boolean).join(" · ");
  return linkPreview(photo.caption || `a photo ${from}`.trim(), text || "little moments, kept here", finishedOf(photo));
}

export function albumPreview(album: AlbumWithCover, what: "photo" | "astrophoto"): Metadata {
  const text = `${album.count} ${what}${album.count === 1 ? "" : "s"}, kept here`;
  return linkPreview(album.name, text, finishedOf(album, album.cover_image_url));
}
