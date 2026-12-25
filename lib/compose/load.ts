// Browser helpers: decode a source image for canvas use, make sure the
// caption + emoji fonts are ready, and encode the finished picture.

import { optimizedSrc } from "@/lib/image-url";
import type { Fonts } from "./geometry";

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadOnce(src: string): Promise<HTMLImageElement> {
  let p = imageCache.get(src);
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      // Supabase public storage answers with `Access-Control-Allow-Origin: *`;
      // without crossOrigin the canvas would be tainted and unexportable.
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("couldn’t load image"));
      img.src = src;
    });
    p.catch(() => imageCache.delete(src));
    imageCache.set(src, p);
  }
  return p;
}

/**
 * Decode `url` for drawing. `quality: "preview"` goes through the Next
 * image optimizer (same-origin, ≤1600px — fast for the editor);
 * `"full"` loads the original for the uploaded finished picture.
 * Falls back to the other path if the first one fails.
 */
export async function loadSource(url: string, quality: "preview" | "full"): Promise<HTMLImageElement> {
  const optimized = optimizedSrc(url, 1920);
  const tries = quality === "preview" ? [optimized, url] : [url, optimizedSrc(url, 3840)];
  let lastErr: unknown;
  for (const src of [...new Set(tries)]) {
    try {
      const img = await loadOnce(src);
      if (img.naturalWidth > 0) return img;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error("couldn’t load image");
}

let fontsPromise: Promise<Fonts> | null = null;

/** Caption (Caveat via next/font) + emoji font stacks, loaded. */
export function readyFonts(): Promise<Fonts> {
  if (fontsPromise) return fontsPromise;
  fontsPromise = (async () => {
    const root = getComputedStyle(document.documentElement);
    const caveat = root.getPropertyValue("--font-caveat").trim() || "cursive";
    const quick = root.getPropertyValue("--font-quicksand").trim();
    const signs = root.getPropertyValue("--font-signs").trim();
    const fonts: Fonts = {
      script: `${caveat}, Georgia, serif`,
      // In the order of the page, so that a sticker looks like in the picker.
      emoji: `${[signs, quick].filter(Boolean).map((f) => f + ", ").join("")}"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`,
    };
    try {
      await Promise.all([
        document.fonts.load(`500 48px ${fonts.script}`, "Aa"),
        document.fonts.load(`48px ${fonts.emoji}`, "✿🌸"),
      ]);
    } catch {
      // A missing font only changes glyph shapes; still render.
    }
    return fonts;
  })();
  return fontsPromise;
}

/** Canvas-based text measurement for hit testing. */
let measureCtx: CanvasRenderingContext2D | null = null;
export function measureText(text: string, font: string): { w: number; h: number } {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  if (!measureCtx) return { w: 0, h: 0 };
  measureCtx.font = font;
  const m = measureCtx.measureText(text);
  const h =
    (m.actualBoundingBoxAscent || 0) + (m.actualBoundingBoxDescent || 0) ||
    parseFloat(font.match(/([\d.]+)px/)?.[1] ?? "0");
  return { w: m.width, h };
}

export function canvasToJpeg(canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("couldn’t encode the picture"))),
      "image/jpeg",
      quality
    )
  );
}
