// What viewers show for a photo / astrophoto / album: the finished
// picture when there is one, else the original (only before the first
// render — the admin's browser fills those in automatically).

export type FinishedRow = {
  image_url?: string | null;
  rendered_url?: string | null;
  rendered_w?: number | null;
  rendered_h?: number | null;
  width?: number | null;
  height?: number | null;
};

export type Finished = { src: string; w: number | null; h: number | null };

export function finishedOf(row: FinishedRow, fallbackUrl?: string | null): Finished | null {
  const src = row.rendered_url || fallbackUrl || row.image_url || null;
  if (!src) return null;
  if (row.rendered_url && row.rendered_w && row.rendered_h) {
    return { src, w: row.rendered_w, h: row.rendered_h };
  }
  // No-edit photos: the finished picture IS the original.
  const w = row.width && row.width > 0 ? row.width : null;
  const h = row.height && row.height > 0 ? row.height : null;
  return { src, w, h };
}
