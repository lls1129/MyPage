// Render spec — the complete, pure description of a "finished picture".
//
// Everything that changes the pixels of a photo / astrophoto / album
// cover is folded into one RenderSpec. The renderer (render.ts) turns a
// spec + the decoded source image into a canvas; the key (renderKey)
// fingerprints a spec so the server can tell, without rendering,
// whether the stored finished picture is still current.
//
// Deliberately NOT in the spec: the frame (and frame width / opacity).
// Frames stay a CSS border around the finished picture — they are a
// pure box decoration, so they can't drift out of alignment.
//
// This module is shared by server + client code: no DOM, no React.

import { normalizeOverlays, type CoverOverlay } from "@/app/components/cover-overlays";

/** Bump when the renderer's output changes for the same spec (e.g. a
 *  new sticker shadow). Every stored key goes stale and the admin's
 *  browser re-renders everything once. */
export const RENDERER_VERSION = 1;

export type RenderKind = "photo" | "astrophoto" | "album";

export type CropRect = { x: number; y: number; w: number; h: number };

export type RenderSpec = {
  /** Source image URL (the original upload). */
  source: string;
  /** Visible window, as fractions of the source image. `"square"` =
   *  centered largest square (an album cover with no explicit crop). */
  crop: CropRect | "square";
  /** Quarter turns only: 0 / 90 / 180 / 270. */
  rotation: number;
  flipped: boolean;
  /** Resolved filter preset id (album inheritance already applied). */
  filter: string | null;
  overlays: CoverOverlay[];
  /** Which rectangle overlay coordinates (0..1) and sizes are relative
   *  to. Photos store overlays in FULL-IMAGE fractions (the crop is a
   *  window onto them); album covers store them relative to the
   *  visible cover square. */
  overlayFrame: "image" | "crop";
};

/** Per-photo visual state as stored on the row + snapshotted in each
 *  saved version. Frame fields are included so reverting a version
 *  brings the frame back too, even though frames aren't rendered. */
export type PhotoEdits = {
  rotation: number;
  flipped: boolean;
  crop: CropRect;
  /** null = inherit album, "" = explicit none, else preset id. */
  frame: string | null;
  filter: string | null;
  frame_width: string | null;
  overlays: CoverOverlay[];
};

export type AlbumCoverEdits = {
  cover_image_url: string | null;
  crop: CropRect;
  frame: string | null;
  filter: string | null;
  frame_width: string;
  frame_opacity: number | null;
  overlays: CoverOverlay[];
};

export type AnyEdits = PhotoEdits | AlbumCoverEdits;

// ---- normalizers -------------------------------------------------------

function num(v: unknown, fallback: number): number {
  const n = typeof v === "string" ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : fallback;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export function normRotation(r: unknown): number {
  const n = Math.round(num(r, 0) / 90) * 90;
  return ((n % 360) + 360) % 360;
}

export function normCrop(c: Partial<Record<"x" | "y" | "w" | "h", unknown>>): CropRect {
  const x = clamp01(num(c.x, 0));
  const y = clamp01(num(c.y, 0));
  let w = clamp01(num(c.w, 1));
  let h = clamp01(num(c.h, 1));
  if (w <= 0) w = 1;
  if (h <= 0) h = 1;
  return { x, y, w: Math.min(w, 1 - x) || w, h: Math.min(h, 1 - y) || h };
}

export function isTrivialCrop(c: CropRect): boolean {
  return c.x <= 0.0001 && c.y <= 0.0001 && c.w >= 0.9999 && c.h >= 0.9999;
}

function decoValue(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

/** Row (photos / astrophotos) → PhotoEdits. */
export function photoEditsFromRow(row: Record<string, unknown>): PhotoEdits {
  return {
    rotation: normRotation(row.rotation),
    flipped: Boolean(row.flipped),
    crop: normCrop({ x: row.crop_x, y: row.crop_y, w: row.crop_w, h: row.crop_h }),
    frame: decoValue(row.cover_frame),
    filter: decoValue(row.cover_filter),
    frame_width:
      typeof row.cover_frame_width === "string" && row.cover_frame_width
        ? row.cover_frame_width
        : null,
    overlays: normalizeOverlays(row.cover_overlays),
  };
}

/** Untrusted input (client / stored version) → PhotoEdits. */
export function normalizePhotoEdits(raw: unknown): PhotoEdits {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const crop = (o.crop && typeof o.crop === "object" ? o.crop : {}) as Record<string, unknown>;
  return {
    rotation: normRotation(o.rotation),
    flipped: Boolean(o.flipped),
    crop: normCrop(crop),
    frame: decoValue(o.frame),
    filter: decoValue(o.filter),
    frame_width: typeof o.frame_width === "string" && o.frame_width ? o.frame_width : null,
    overlays: normalizeOverlays(o.overlays),
  };
}

export function photoEditsToColumns(e: PhotoEdits) {
  return {
    rotation: e.rotation,
    flipped: e.flipped,
    crop_x: e.crop.x,
    crop_y: e.crop.y,
    crop_w: e.crop.w,
    crop_h: e.crop.h,
    cover_frame: e.frame,
    cover_filter: e.filter,
    cover_frame_width: e.frame_width,
    cover_overlays: e.overlays,
  };
}

export function albumEditsFromRow(row: Record<string, unknown>): AlbumCoverEdits {
  const op = num(row.cover_frame_opacity, NaN);
  return {
    cover_image_url:
      typeof row.cover_image_url === "string" && row.cover_image_url ? row.cover_image_url : null,
    crop: normCrop({
      x: row.cover_crop_x,
      y: row.cover_crop_y,
      w: row.cover_crop_w,
      h: row.cover_crop_h,
    }),
    frame: typeof row.cover_frame === "string" && row.cover_frame ? row.cover_frame : null,
    filter: typeof row.cover_filter === "string" && row.cover_filter ? row.cover_filter : null,
    frame_width:
      typeof row.cover_frame_width === "string" && row.cover_frame_width
        ? row.cover_frame_width
        : "medium",
    frame_opacity: Number.isFinite(op) ? clamp01(op) : null,
    overlays: normalizeOverlays(row.cover_overlays),
  };
}

export function normalizeAlbumEdits(raw: unknown): AlbumCoverEdits {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const crop = (o.crop && typeof o.crop === "object" ? o.crop : {}) as Record<string, unknown>;
  return albumEditsFromRow({
    cover_image_url: o.cover_image_url,
    cover_crop_x: crop.x,
    cover_crop_y: crop.y,
    cover_crop_w: crop.w,
    cover_crop_h: crop.h,
    cover_frame: o.frame,
    cover_filter: o.filter,
    cover_frame_width: o.frame_width,
    cover_frame_opacity: o.frame_opacity,
    cover_overlays: o.overlays,
  });
}

export function albumEditsToColumns(e: AlbumCoverEdits) {
  return {
    cover_image_url: e.cover_image_url,
    cover_crop_x: e.crop.x,
    cover_crop_y: e.crop.y,
    cover_crop_w: e.crop.w,
    cover_crop_h: e.crop.h,
    cover_frame: e.frame,
    cover_filter: e.filter,
    cover_frame_width: e.frame_width,
    cover_frame_opacity: e.frame_opacity,
    cover_overlays: e.overlays,
  };
}

// ---- spec builders -----------------------------------------------------

/** Same inheritance rule as resolveDecoration: null → album value,
 *  "" → explicit none. */
export function resolveFilter(photoFilter: string | null, albumFilter: string | null): string | null {
  if (photoFilter === null) return albumFilter || null;
  return photoFilter || null;
}

export function photoSpec(
  imageUrl: string,
  e: PhotoEdits,
  albumFilter: string | null
): RenderSpec {
  return {
    source: imageUrl,
    crop: isTrivialCrop(e.crop) ? { x: 0, y: 0, w: 1, h: 1 } : e.crop,
    rotation: e.rotation,
    flipped: e.flipped,
    filter: resolveFilter(e.filter, albumFilter),
    overlays: e.overlays,
    overlayFrame: "image",
  };
}

/** `source` is the effective cover (pinned, else auto-picked). */
export function albumSpec(source: string, e: AlbumCoverEdits): RenderSpec {
  return {
    source,
    crop: isTrivialCrop(e.crop) ? "square" : e.crop,
    rotation: 0,
    flipped: false,
    filter: e.filter,
    overlays: e.overlays,
    overlayFrame: "crop",
  };
}

/** A spec that changes nothing: the finished picture IS the source
 *  file, so no render or upload is needed. Albums are never identity
 *  (the cover is always a square crop). */
export function isIdentitySpec(s: RenderSpec): boolean {
  return (
    s.crop !== "square" &&
    isTrivialCrop(s.crop) &&
    s.rotation === 0 &&
    !s.flipped &&
    !s.filter &&
    s.overlays.length === 0
  );
}

// ---- key ---------------------------------------------------------------

/** JSON with sorted object keys and numbers rounded to 5 decimals, so
 *  semantically equal specs (from DB numerics vs client floats) give
 *  the same string. */
function stableStringify(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "null";
    return String(Math.round(v * 1e5) / 1e5);
  }
  if (typeof v === "string" || typeof v === "boolean") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stableStringify).join(",") + "]";
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return (
      "{" +
      Object.keys(o)
        .filter((k) => o[k] !== undefined)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + stableStringify(o[k]))
        .join(",") +
      "}"
    );
  }
  return "null";
}

/** 64-bit FNV-1a (two 32-bit lanes) → 16 hex chars. Not cryptographic;
 *  only needs to detect change. */
function fnv64(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) ^ (h2 >>> 15);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

export function renderKey(s: RenderSpec): string {
  return "v" + RENDERER_VERSION + ":" + fnv64(stableStringify(s));
}

/** Fingerprint of an edits snapshot — used to mark which saved
 *  version matches the current state. */
export function editsKey(e: AnyEdits): string {
  return fnv64(stableStringify(e));
}
