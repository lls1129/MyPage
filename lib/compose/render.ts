// The one renderer. Draws a RenderSpec onto a canvas — used for the
// editor stage, the live preview, and the uploaded finished picture.
// Browser-only (canvas).

import {
  DIAMOND_PATH,
  HEART_PATH,
  OVERLAY_SHAPE_SVG,
  STAR_PATH,
  type CoverOverlay,
  type OverlayColor,
} from "@/app/components/cover-overlays";
import { applyFilterPreset } from "./color-filter";
import {
  captionFont,
  layout,
  mul,
  overlayMatrix,
  stickerFont,
  strokeLineWidth,
  type Fonts,
  type Layout,
  type Rect,
  type ViewMode,
} from "./geometry";
import type { RenderSpec } from "./spec";

/** Caption fill + soft outline per color (same palette as the old
 *  OVERLAY_TEXT_CLASSES). */
const TEXT_STYLE: Record<OverlayColor, { fill: string; shadow: string }> = {
  cream: { fill: "#FFFAF3", shadow: "rgba(64,40,82,0.55)" },
  pink: { fill: "#F4C0D1", shadow: "rgba(157,23,77,0.55)" },
  lavender: { fill: "#CECBF6", shadow: "rgba(82,40,140,0.55)" },
  ink: { fill: "#0F0D2E", shadow: "rgba(255,255,255,0.65)" },
  amber: { fill: "#FAC775", shadow: "rgba(120,60,0,0.55)" },
  skynavy: { fill: "#E3E1F7", shadow: "rgba(64,40,82,0.65)" },
  white: { fill: "#FFFFFF", shadow: "rgba(0,0,0,0.55)" },
};

/** The colour something gets when it's painted with this one. */
export function shadeOf(of: "caption" | "highlight" | "stroke", color: OverlayColor): string {
  return of === "caption" ? TEXT_STYLE[color].fill : OVERLAY_SHAPE_SVG[color][of === "stroke" ? "stroke" : "fill"];
}

/** Text glyph stickers (✿ ✦ …) take this color; emoji ignore it. */
const STICKER_INK = "#4B1528";

export type DrawOptions = {
  mode: ViewMode;
  fonts: Fonts;
  /** Editor only: dim everything outside the crop window. */
  showCropWindow?: boolean;
  /** Clip overlays to the crop window (always true for "final"). */
  clipOverlays?: boolean;
  /** Draw after overlays, in output space (selection UI). */
  decorate?: (ctx: CanvasRenderingContext2D, L: Layout) => void;
};

/**
 * Render `spec` using the decoded `img`. Resizes `canvas` to the output
 * size and returns the layout (for pointer mapping).
 *
 * `base` (editor only): a canvas that already holds the photo + filter
 * at this exact layout (from renderBase) — skips the expensive part so
 * drags redraw at frame rate.
 */
export function renderToCanvas(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  img: CanvasImageSource & { width: number; height: number },
  spec: RenderSpec,
  opts: DrawOptions & { base?: HTMLCanvasElement | null }
): Layout {
  const { W, H } = sourceSize(img);
  const L = layout(spec, W, H, opts.mode);
  if (canvas.width !== L.outW) canvas.width = L.outW;
  if (canvas.height !== L.outH) canvas.height = L.outH;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | null;
  if (!ctx) throw new Error("canvas 2d unavailable");

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, L.outW, L.outH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // 1 + 2. Photo, then filter on photo pixels only (overlays are drawn
  // after, untinted).
  if (opts.base && opts.base.width === L.outW && opts.base.height === L.outH) {
    ctx.drawImage(opts.base, 0, 0);
  } else {
    drawPhoto(ctx, img, L, spec.filter);
  }

  // 3. Overlays.
  const clip = opts.mode.kind !== "full" || opts.clipOverlays;
  ctx.save();
  setMat(ctx, L.M);
  ctx.beginPath();
  if (clip) ctx.rect(L.crop.x, L.crop.y, L.crop.w, L.crop.h);
  else ctx.rect(0, 0, W, H);
  ctx.clip();
  for (const o of spec.overlays) drawOverlay(ctx, L, o, opts.fonts);
  ctx.restore();

  // 4. Editor chrome.
  if (opts.showCropWindow && opts.mode.kind === "full") drawCropWindow(ctx, L);
  if (opts.decorate) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    opts.decorate(ctx, L);
    ctx.restore();
  }
  return L;
}

export function sourceSize(img: CanvasImageSource & { width: number; height: number }) {
  return {
    W: (img as HTMLImageElement).naturalWidth || img.width,
    H: (img as HTMLImageElement).naturalHeight || img.height,
  };
}

function drawPhoto(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  L: Layout,
  filter: string | null
) {
  setMat(ctx, L.M);
  ctx.drawImage(img, 0, 0, L.W, L.H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (filter) {
    const data = ctx.getImageData(0, 0, L.outW, L.outH);
    applyFilterPreset(data.data, filter);
    ctx.putImageData(data, 0, 0);
  }
}

/** Photo + filter only, for the editor's per-frame cache. */
export function renderBase(
  target: HTMLCanvasElement,
  img: CanvasImageSource & { width: number; height: number },
  spec: RenderSpec,
  mode: ViewMode
): Layout {
  const { W, H } = sourceSize(img);
  const L = layout(spec, W, H, mode);
  target.width = L.outW;
  target.height = L.outH;
  const ctx = target.getContext("2d");
  if (!ctx) throw new Error("canvas 2d unavailable");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  drawPhoto(ctx, img, L, spec.filter);
  return L;
}

function setMat(ctx: CanvasRenderingContext2D, m: number[]) {
  ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
}

export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  o: CoverOverlay,
  fonts: Fonts
) {
  const f = L.frame;
  ctx.save();
  setMat(ctx, mul(L.M, overlayMatrix(o, f)));
  switch (o.type) {
    case "sticker": {
      const size = 0.16 * f.w;
      ctx.font = stickerFont(f, fonts.emoji);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = STICKER_INK;
      shadow(ctx, L, o.scale, "rgba(0,0,0,0.35)", size * 0.017, size * 0.035);
      ctx.fillText(o.emoji, 0, 0);
      break;
    }
    case "caption": {
      const size = 0.12 * f.w;
      const st = TEXT_STYLE[o.color] ?? TEXT_STYLE.cream;
      ctx.font = captionFont(f, fonts.script);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = st.fill;
      shadow(ctx, L, o.scale, st.shadow, size * 0.023, size * 0.046);
      ctx.fillText(o.text, 0, 0);
      break;
    }
    case "highlight": {
      const w = Math.max(o.width, 0.05) * f.w;
      const h = Math.max(o.height, 0.05) * f.h;
      const col = OVERLAY_SHAPE_SVG[o.color] ?? OVERLAY_SHAPE_SVG.pink;
      ctx.beginPath();
      if (o.shape === "circle") {
        ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
      } else if (o.shape === "rect") {
        roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(0.039 * f.w, w / 2, h / 2));
      } else {
        const d = o.shape === "heart" ? HEART_PATH : o.shape === "star" ? STAR_PATH : DIAMOND_PATH;
        // Paths live in a 100×100 box, stretched to w×h like the SVG
        // (preserveAspectRatio="none") was.
        const p = new Path2D(d);
        ctx.save();
        ctx.translate(-w / 2, -h / 2);
        ctx.scale(w / 100, h / 100);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = col.fill;
        ctx.fill(p);
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = col.stroke;
        ctx.lineWidth = 2;
        ctx.stroke(p);
        ctx.restore();
        break;
      }
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = col.fill;
      ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = col.stroke;
      ctx.lineWidth = Math.max(0.003 * f.w, 1 / L.k);
      ctx.stroke();
      break;
    }
    case "stroke": {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.globalAlpha = 0.92;
      for (const seg of o.segments) {
        if (seg.points.length === 0) continue;
        const col = OVERLAY_SHAPE_SVG[seg.color] ?? OVERLAY_SHAPE_SVG.pink;
        ctx.strokeStyle = col.stroke;
        ctx.lineWidth = strokeLineWidth(seg.width, f);
        ctx.beginPath();
        const [x0, y0] = seg.points[0];
        ctx.moveTo(f.x + x0 * f.w, f.y + y0 * f.h);
        if (seg.points.length === 1) {
          ctx.lineTo(f.x + x0 * f.w + 0.01, f.y + y0 * f.h + 0.01);
        }
        for (let i = 1; i < seg.points.length; i++) {
          const [x, y] = seg.points[i];
          ctx.lineTo(f.x + x * f.w, f.y + y * f.h);
        }
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}

/** Canvas shadows are specified in OUTPUT pixels and ignore the
 *  transform, so convert from canonical units. */
function shadow(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  scale: number,
  color: string,
  offsetCanon: number,
  blurCanon: number
) {
  const k = Math.hypot(L.M[0], L.M[1]) * scale;
  ctx.shadowColor = color;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = offsetCanon * k;
  ctx.shadowBlur = 2 * blurCanon * k;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCropWindow(ctx: CanvasRenderingContext2D, L: Layout) {
  const c = L.crop;
  if (c.x <= 0.5 && c.y <= 0.5 && c.w >= L.W - 1 && c.h >= L.H - 1) return;
  ctx.save();
  setMat(ctx, L.M);
  ctx.beginPath();
  ctx.rect(0, 0, L.W, L.H);
  ctx.rect(c.x, c.y, c.w, c.h);
  ctx.fillStyle = "rgba(15,13,46,0.5)";
  ctx.fill("evenodd");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const pts = [
    [c.x, c.y],
    [c.x + c.w, c.y],
    [c.x + c.w, c.y + c.h],
    [c.x, c.y + c.h],
  ].map(([x, y]) => ({ x: L.M[0] * x + L.M[2] * y + L.M[4], y: L.M[1] * x + L.M[3] * y + L.M[5] }));
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255,250,243,0.95)";
  ctx.stroke();
  ctx.restore();
}

export type { Rect };
