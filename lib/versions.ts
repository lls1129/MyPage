// Versions of one photo. "Make a copy" adds a row that shows the same
// original file with its own edits, so rows with the same image_url are
// versions of each other. (Uploading a file twice gives two originals:
// separate photos, not versions.)

import { finishedOf, type FinishedRow } from "./compose/finished";

export type PhotoVersion = {
  id: string;
  /** Finished picture. */
  src: string;
  href: string;
  hidden: boolean;
};

type Row = FinishedRow & {
  id: string;
  image_url: string;
  hidden: boolean;
  album_id?: string | null;
};

const HREF = {
  photo: (id: string) => `/photos?photo=${encodeURIComponent(id)}`,
  astrophoto: (id: string) => `/astronomy/photo/${encodeURIComponent(id)}`,
};

/**
 * For every shown photo that exists in more than one version: all of its
 * versions, by original file. `all` is newest first, which puts the
 * original before its copies.
 *
 * `openAlbums` are the albums this visitor can open. A version inside any
 * other (hidden) album is left out.
 */
export function versionsOf(
  kind: keyof typeof HREF,
  shown: Row[],
  all: Row[],
  openAlbums: { id: string }[]
): Record<string, PhotoVersion[]> {
  const open = new Set(openAlbums.map((a) => a.id));
  const wanted = new Set(shown.map((p) => p.image_url));
  const groups = new Map<string, PhotoVersion[]>();
  for (const p of all) {
    if (!wanted.has(p.image_url)) continue;
    if (p.album_id && !open.has(p.album_id)) continue;
    const group = groups.get(p.image_url) ?? [];
    group.push({
      id: p.id,
      src: finishedOf(p)?.src ?? p.image_url,
      href: HREF[kind](p.id),
      hidden: p.hidden,
    });
    groups.set(p.image_url, group);
  }
  return Object.fromEntries([...groups].filter(([, group]) => group.length > 1));
}
