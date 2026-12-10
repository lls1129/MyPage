// Geometry for the composition renderer + editor.
//
// ONE coordinate pipeline, used for both drawing and pointer input:
//
//   overlay-local ──L──▶ canonical (source image pixels) ──M──▶ output (canvas pixels)
//
// M = view matrix (crop window, rotation, flip, scale). L = per-overlay
// placement (position, rotation, scale). Drawing uses ctx.setTransform(M·L);
// pointer input applies the exact inverse. Because both directions come
// from the same matrices, the editor cannot disagree with the picture.

import {
  strokeBoundingBox,
  type CoverOverlay,
  type StrokeOverlay,
} from "@/app/components/cover-overlays";
import type { RenderSpec } from "./spec";

// ---- 2D affine matrices (DOMMatrix order: x' = a x + c y + e) ---------

export type Mat = [number, number, number, number, number, number];

export const I: Mat = [1, 0, 0, 1, 0, 0];

export function mul(p: Mat, q: Mat): Mat {
  return [
    p[0] * q[0] + p[2] * q[1],
    p[1] * q[0] + p[3] * q[1],
    p[0] * q[2] + p[2] * q[3],
    p[1] * q[2] + p[3] * q[3],
    p[0] * q[4] + p[2] * q[5] + p[4],
    p[1] * q[4] + p[3] * q[5] + p[5],
  ];
}

/** mulAll(A, B, C) = A·B·C (C applied first). */
export function mulAll(...ms: Mat[]): Mat {
  return ms.reduce((acc, m) => mul(acc, m), I);
}

export const T = (x: number, y: number): Mat => [1, 0, 0, 1, x, y];
export const S = (sx: number, sy = sx): Mat => [sx, 0, 0, sy, 0, 0];
export function R(deg: number): Mat {
  const t = (deg * Math.PI) / 180;
  // Exact values for quarter turns so 90° doesn't leave 6e-17 noise.
  const q = ((deg % 360) + 360) % 360;
  const c = q === 0 ? 1 : q === 90 ? 0 : q === 180 ? -1 : q === 270 ? 0 : Math.cos(t);
  const s = q === 0 ? 0 : q === 90 ? 1 : q === 180 ? 0 : q === 270 ? -1 : Math.sin(t);
  return [c, s, -s, c, 0, 0];
}

export function inv(m: Mat): Mat {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!det) return I;
  const a = m[3] / det;
  const b = -m[1] / det;
  const c = -m[2] / det;
  const d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}

export function apply(m: Mat, x: number, y: number): { x: number; y: number } {
  return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
}

/** Linear part only (for direction vectors / deltas). */
export function applyVec(m: Mat, x: number, y: number): { x: number; y: number } {
  return { x: m[0] * x + m[2] * y, y: m[1] * x + m[3] * y };
}

// ---- view layout ------------------------------------------------------

export type Rect = { x: number; y: number; w: number; h: number };

export type Layout = {
  /** Source image size (decoded, orientation applied). */
  W: number;
  H: number;
  /** Crop window in canonical px. */
  crop: Rect;
  /** Rectangle the overlays' 0..1 coordinates refer to. */
  frame: Rect;
  /** canonical → output */
  M: Mat;
  outW: number;
  outH: number;
  /** output px per canonical px */
  k: number;
};

export function cropRectPx(spec: RenderSpec, W: number, H: number): Rect {
  if (spec.crop === "square") {
    const s = Math.min(W, H);
    return { x: (W - s) / 2, y: (H - s) / 2, w: s, h: s };
  }
  const c = spec.crop;
  return { x: c.x * W, y: c.y * H, w: c.w * W, h: c.h * H };
}

export type ViewMode =
  /** The finished picture: the crop window only. `maxEdge` caps the
   *  longer output side (never upscales). */
  | { kind: "final"; maxEdge: number }
  /** Editor: the whole source image (crop shown as a window), scaled
   *  so the output is `width` px wide. */
  | { kind: "full"; width: number }
  /** Editor preview of the finished picture at a given width. */
  | { kind: "final-fit"; width: number };

export function layout(spec: RenderSpec, W: number, H: number, mode: ViewMode): Layout {
  const crop = cropRectPx(spec, W, H);
  const frame = spec.overlayFrame === "crop" ? crop : { x: 0, y: 0, w: W, h: H };
  const view = mode.kind === "full" ? { x: 0, y: 0, w: W, h: H } : crop;
  const rot = ((Math.round(spec.rotation / 90) * 90) % 360 + 360) % 360;
  const quarter = rot === 90 || rot === 270;
  const baseW = quarter ? view.h : view.w;
  const baseH = quarter ? view.w : view.h;
  let k: number;
  if (mode.kind === "final") k = Math.min(1, mode.maxEdge / Math.max(baseW, baseH));
  else k = mode.width / baseW;
  const outW = Math.max(1, Math.round(baseW * k));
  const outH = Math.max(1, Math.round(baseH * k));
  // Same order the old CSS viewer used: rotate(θ) scaleX(-1) on the
  // cropped composition → flip first, then rotate, about the center.
  const M = mulAll(
    T(outW / 2, outH / 2),
    S(outW / baseW, outH / baseH),
    R(rot),
    spec.flipped ? S(-1, 1) : I,
    T(-(view.x + view.w / 2), -(view.y + view.h / 2))
  );
  return { W, H, crop, frame, M, outW, outH, k };
}

// ---- overlay placement -------------------------------------------------

/** Font sizes as a fraction of the overlay frame's width (unchanged
 *  from the CSS renderer: stickers 16cqw, captions 12cqw). */
export const STICKER_EM = 0.16;
export const CAPTION_EM = 0.12;

/** Overlay-local → canonical. */
export function overlayMatrix(o: CoverOverlay, f: Rect): Mat {
  if (o.type === "stroke") {
    const p = strokePivot(o, f);
    return mulAll(T(p.x, p.y), R(o.rotation), S(o.scale), T(-p.x, -p.y));
  }
  return mulAll(T(f.x + o.x * f.w, f.y + o.y * f.h), R(o.rotation), S(o.scale));
}

/** Strokes rotate/scale about their bounding-box center — same pivot
 *  the old renderer + editor used, so saved drawings keep their place. */
export function strokePivot(o: StrokeOverlay, f: Rect): { x: number; y: number } {
  const b = strokeBoundingBox(o.segments, o.scale);
  return { x: f.x + b.cx * f.w, y: f.y + b.cy * f.h };
}

export function strokeLineWidth(width: number, f: Rect): number {
  return Math.max(width * Math.min(f.w, f.h), 0.5);
}

export type TextMeasure = (text: string, font: string) => { w: number; h: number };

export function stickerFont(f: Rect, emojiFamily: string): string {
  return `${STICKER_EM * f.w}px ${emojiFamily}`;
}

export function captionFont(f: Rect, scriptFamily: string): string {
  return `500 ${CAPTION_EM * f.w}px ${scriptFamily}`;
}

export type Fonts = { emoji: string; script: string };

/** Local-space bounds of an overlay (before its own scale/rotation). */
export function overlayBounds(o: CoverOverlay, f: Rect, fonts: Fonts, measure: TextMeasure): Rect {
  switch (o.type) {
    case "sticker": {
      const m = measure(o.emoji, stickerFont(f, fonts.emoji));
      return { x: -m.w / 2, y: -m.h / 2, w: m.w, h: m.h };
    }
    case "caption": {
      const m = measure(o.text, captionFont(f, fonts.script));
      return { x: -m.w / 2, y: -m.h / 2, w: m.w, h: m.h };
    }
    case "highlight": {
      const w = Math.max(o.width, 0.05) * f.w;
      const h = Math.max(o.height, 0.05) * f.h;
      return { x: -w / 2, y: -h / 2, w, h };
    }
    case "stroke": {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, pad = 0;
      for (const s of o.segments) {
        pad = Math.max(pad, strokeLineWidth(s.width, f) / 2);
        for (const [px, py] of s.points) {
          const x = f.x + px * f.w;
          const y = f.y + py * f.h;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
      if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
      return { x: minX - pad, y: minY - pad, w: maxX - minX + 2 * pad, h: maxY - minY + 2 * pad };
    }
  }
}

/** Overlay center in canonical px (the rotation pivot). */
export function overlayCenter(o: CoverOverlay, f: Rect): { x: number; y: number } {
  if (o.type === "stroke") return strokePivot(o, f);
  return { x: f.x + o.x * f.w, y: f.y + o.y * f.h };
}

// ---- pointer → model ---------------------------------------------------

/** Output px → canonical px. */
export function outputToCanonical(L: Layout, x: number, y: number) {
  return apply(inv(L.M), x, y);
}

/** Output px → overlay-frame fraction (0..1, unclamped). */
export function outputToFrame(L: Layout, x: number, y: number) {
  const c = outputToCanonical(L, x, y);
  return { x: (c.x - L.frame.x) / L.frame.w, y: (c.y - L.frame.y) / L.frame.h };
}

/** Output-px delta → overlay-frame fraction delta. */
export function outputDeltaToFrame(L: Layout, dx: number, dy: number) {
  const v = applyVec(inv(L.M), dx, dy);
  return { dx: v.x / L.frame.w, dy: v.y / L.frame.h };
}

/** Topmost overlay under an output-px point, with `tolPx` slack. */
export function hitTest(
  L: Layout,
  overlays: CoverOverlay[],
  x: number,
  y: number,
  fonts: Fonts,
  measure: TextMeasure,
  tolPx = 6
): CoverOverlay | null {
  for (let i = overlays.length - 1; i >= 0; i--) {
    const o = overlays[i];
    const full = mul(L.M, overlayMatrix(o, L.frame));
    const p = apply(inv(full), x, y);
    const b = overlayBounds(o, L.frame, fonts, measure);
    // tolerance in local units: output px / (local→output scale)
    const scale = Math.hypot(full[0], full[1]) || 1;
    const t = tolPx / scale;
    if (p.x >= b.x - t && p.x <= b.x + b.w + t && p.y >= b.y - t && p.y <= b.y + b.h + t) {
      return o;
    }
  }
  return null;
}

/** New overlay rotation (degrees) so its "up" points from its center
 *  toward the pointer — exact under any view rotation / flip. */
export function rotationToward(L: Layout, o: CoverOverlay, x: number, y: number): number {
  const c = apply(L.M, overlayCenter(o, L.frame).x, overlayCenter(o, L.frame).y);
  const d = applyVec(inv(L.M), x - c.x, y - c.y);
  let deg = (Math.atan2(d.y, d.x) * 180) / Math.PI + 90;
  // With a mirrored view, local "up" maps through the flip as well; the
  // canonical direction above already accounts for it.
  while (deg > 180) deg -= 360;
  while (deg <= -180) deg += 360;
  return deg;
}

/** Corners of the overlay's (rotated, scaled) bounds in output px. */
export function overlayQuad(
  L: Layout,
  o: CoverOverlay,
  fonts: Fonts,
  measure: TextMeasure,
  padPx = 0
): { x: number; y: number }[] {
  const full = mul(L.M, overlayMatrix(o, L.frame));
  const b = overlayBounds(o, L.frame, fonts, measure);
  const scale = Math.hypot(full[0], full[1]) || 1;
  const p = padPx / scale;
  return [
    apply(full, b.x - p, b.y - p),
    apply(full, b.x + b.w + p, b.y - p),
    apply(full, b.x + b.w + p, b.y + b.h + p),
    apply(full, b.x - p, b.y + b.h + p),
  ];
}
