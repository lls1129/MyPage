// Renders one image the way the photo grid does: crop window, frame
// (inset + overlay), filter, overlays (full-image coords, clipped to
// the crop), with rotation + flip applied to the WHOLE composition.
// Used by the astrophoto grid + detail page so astrophotos display
// every per-photo edit (they previously showed only rotation +
// unclipped overlays).
//
// fit="natural": block box sized to the (rotated) crop aspect.
// fit="cover":   fills a fixed-aspect parent (e.g. 4:3 cards), centered
//                and trimmed like object-fit: cover.

import {
  filterCssFor,
  frameInsetFor,
  frameOverlayFor,
  resolveDecoration,
} from "./cover-decorations";
import { OverlayLayerCropped } from "./OverlayLayer";
import { normalizeOverlays } from "./cover-overlays";
import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";

export type CompositionItem = {
  image_url: string;
  width: number | null;
  height: number | null;
  rotation: number | null;
  flipped: boolean | null;
  cover_frame: string | null;
  cover_filter: string | null;
  cover_frame_width: string | null;
  cover_overlays: unknown;
  crop_x: number | null;
  crop_y: number | null;
  crop_w: number | null;
  crop_h: number | null;
};

type AlbumDecor = {
  cover_frame: string | null;
  cover_filter: string | null;
  cover_frame_width?: string;
} | null;

export function PhotoComposition({
  item,
  album,
  fit,
  alt,
  dimmed = false,
  eager = false,
  sizes = "100vw",
}: {
  /** Rendered width hint (CSS sizes) of the visible box; scaled up by
   *  the crop automatically. */
  sizes?: string;
  item: CompositionItem;
  album: AlbumDecor;
  fit: "natural" | "cover";
  alt: string;
  dimmed?: boolean;
  eager?: boolean;
}) {
  const deco = resolveDecoration(item, album);
  const crop = {
    x: item.crop_x ?? 0,
    y: item.crop_y ?? 0,
    w: item.crop_w && item.crop_w > 0 ? item.crop_w : 1,
    h: item.crop_h && item.crop_h > 0 ? item.crop_h : 1,
  };
  const trivial = crop.x <= 0 && crop.y <= 0 && crop.w >= 1 && crop.h >= 1;
  const rot = ((((item.rotation ?? 0) % 360) + 360) % 360);
  const quarter = rot === 90 || rot === 270;
  const haveDims = !!(item.width && item.height && item.width > 0 && item.height > 0);
  const cropW = haveDims ? (item.width as number) * crop.w : crop.w;
  const cropH = haveDims ? (item.height as number) * crop.h : crop.h;
  const cropRatio = cropH > 0 ? cropW / cropH : 1;
  const displayRatio = quarter ? 1 / cropRatio : cropRatio;
  const tf = [rot ? `rotate(${rot}deg)` : "", item.flipped ? "scaleX(-1)" : ""]
    .filter(Boolean)
    .join(" ");
  const inset = frameInsetFor(deco.frame, deco.frameWidth);
  const frameClass = frameOverlayFor(deco.frame, deco.frameWidth);
  const filter = filterCssFor(deco.filter) || undefined;
  const fade = dimmed ? " opacity-60" : "";

  const composition = (
    <div
      style={{
        position: "absolute",
        top: "50%",
        left: "50%",
        width: quarter ? `${cropRatio * 100}%` : "100%",
        height: quarter ? `${(1 / cropRatio) * 100}%` : "100%",
        transform: `translate(-50%, -50%)${tf ? " " + tf : ""}`,
      }}
    >
      <div className={"absolute overflow-hidden " + (inset || "inset-0")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={optimizedSrc(item.image_url, 1200)}
          srcSet={optimizedSrcSet(item.image_url, [640, 828, 1200, 1920, 2048])}
          sizes={trivial ? sizes : scaleSizes(sizes, Math.min(crop.w, crop.h))}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          style={
            trivial
              ? { filter, width: "100%", height: "100%", objectFit: "cover" }
              : {
                  filter,
                  position: "absolute",
                  width: `${100 / crop.w}%`,
                  height: `${100 / crop.h}%`,
                  left: `${(-crop.x / crop.w) * 100}%`,
                  top: `${(-crop.y / crop.h) * 100}%`,
                  maxWidth: "none",
                }
          }
          className={"block" + fade}
        />
      </div>
      {frameClass ? (
        <div className={"absolute inset-0 pointer-events-none " + frameClass} aria-hidden />
      ) : null}
      <OverlayLayerCropped
        overlays={normalizeOverlays(item.cover_overlays)}
        crop={crop}
        insetClass={inset}
        className={dimmed ? "opacity-60" : ""}
      />
    </div>
  );

  if (fit === "natural") {
    return (
      <div className="relative w-full overflow-hidden" style={{ aspectRatio: displayRatio }}>
        {composition}
      </div>
    );
  }
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ containerType: "size" }}>
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: `max(100cqw, calc(100cqh * ${displayRatio}))`,
          aspectRatio: displayRatio,
        }}
      >
        {composition}
      </div>
    </div>
  );
}

// "(min-width: 1024px) 360px, 100vw" → each width ÷ k, since only the
// crop window (fraction k of the image) is visible.
function scaleSizes(sizes: string, k: number): string {
  return sizes
    .split(",")
    .map((part) => {
      const m = part.trim().match(/^(\([^)]*\)\s+)?(.+)$/);
      if (!m) return part;
      return `${m[1] ?? ""}calc(${m[2]} / ${k.toFixed(3)})`;
    })
    .join(", ");
}
