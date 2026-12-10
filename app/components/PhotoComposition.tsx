// Shows one photo / astrophoto the way visitors see it: its finished
// picture (crop, rotation, flip, filter and overlays already baked in by
// lib/compose) inside its CSS frame.
//
// fit="natural": block box at the picture's own aspect.
// fit="cover":   fills a fixed-aspect parent (e.g. 4:3 cards), trimmed
//                like object-fit: cover.

import { resolveDecoration } from "./cover-decorations";
import { FramedPicture } from "./composer/FramedPicture";
import { finishedOf } from "@/lib/compose/finished";
import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";

export type CompositionItem = {
  image_url: string;
  width: number | null;
  height: number | null;
  cover_frame: string | null;
  cover_filter: string | null;
  cover_frame_width: string | null;
  rendered_url?: string | null;
  rendered_w?: number | null;
  rendered_h?: number | null;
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
  sizes?: string;
  item: CompositionItem;
  album: AlbumDecor;
  fit: "natural" | "cover";
  alt: string;
  dimmed?: boolean;
  eager?: boolean;
}) {
  const deco = resolveDecoration(item, album);
  const pic = finishedOf(item);
  if (!pic) return null;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={optimizedSrc(pic.src, 1200)}
      srcSet={optimizedSrcSet(pic.src, [640, 828, 1200, 1920, 2048])}
      sizes={sizes}
      alt={alt}
      width={pic.w ?? undefined}
      height={pic.h ?? undefined}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={
        "block w-full " + (fit === "cover" ? "h-full object-cover" : "h-auto") + (dimmed ? " opacity-60" : "")
      }
    />
  );
  return (
    <FramedPicture frame={deco.frame} frameWidth={deco.frameWidth} fill={fit === "cover"}>
      {img}
    </FramedPicture>
  );
}
