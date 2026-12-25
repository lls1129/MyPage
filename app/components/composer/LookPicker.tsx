"use client";

// Filters and frames to choose from, each shown on the picture itself.

import { useEffect, useRef, useState } from "react";
import { applyFilterPreset } from "@/lib/compose/color-filter";
import type { Fonts } from "@/lib/compose/geometry";
import { renderToCanvas } from "@/lib/compose/render";
import type { RenderSpec } from "@/lib/compose/spec";
import { FILTERS, FRAMES } from "../cover-decorations";
import { FramedPicture } from "./FramedPicture";

const EDGE = 144;

/** The picture as small as a stamp: cropped and turned like the draft, but
 *  without its filter and what was put on it. */
export function useStamp(img: HTMLImageElement | null, spec: RenderSpec, fonts: Fonts | null): ImageData | null {
  const [stamp, setStamp] = useState<ImageData | null>(null);
  const plain = JSON.stringify({ ...spec, filter: null, overlays: [] });
  useEffect(() => {
    if (!img || !fonts) return;
    // (Not on every step while the crop window is being dragged.)
    const t = setTimeout(() => {
      const c = document.createElement("canvas");
      renderToCanvas(c, img, JSON.parse(plain), { mode: { kind: "final", maxEdge: EDGE }, fonts });
      setStamp(c.getContext("2d")!.getImageData(0, 0, c.width, c.height));
    }, 100);
    return () => clearTimeout(t);
  }, [img, plain, fonts]);
  return stamp;
}

function Stamp({ stamp, filter }: { stamp: ImageData; filter: string | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!;
    [c.width, c.height] = [stamp.width, stamp.height];
    const copy = new ImageData(new Uint8ClampedArray(stamp.data), stamp.width);
    applyFilterPreset(copy.data, filter);
    c.getContext("2d")!.putImageData(copy, 0, 0);
  }, [stamp, filter]);
  return <canvas ref={canvas} className="block h-full w-full object-cover" />;
}

/**
 * `inherit` given: a photo. null = as the album has it, "" = none.
 * Not given: an album cover. null = none.
 */
export function LookPicker({
  what,
  value,
  inherit,
  stamp,
  filter = null,
  onPick,
}: {
  what: "filter" | "frame";
  value: string | null;
  inherit?: string | null;
  stamp: ImageData | null;
  /** For frames: the filter the picture has. */
  filter?: string | null;
  onPick: (value: string | null) => void;
}) {
  const photo = inherit !== undefined;
  const presets: { id: string; label: string }[] = what === "filter" ? FILTERS : FRAMES;
  const nameOf = (id: string) => presets.find((p) => p.id === id)?.label ?? id;
  const options: { pick: string | null; label: string; look: string | null }[] = [
    ...(photo ? [{ pick: null, label: inherit ? `album: ${nameOf(inherit)}` : "like the album", look: inherit }] : []),
    { pick: photo ? "" : null, label: "none", look: null },
    ...presets.map((p) => ({ pick: p.id, label: p.label, look: p.id })),
  ];
  return (
    <fieldset className="min-w-0">
      <legend className="label text-pink-600 mb-1.5">{what}</legend>
      <div className="-mx-2.5 flex gap-x-2 gap-y-2.5 overflow-x-auto px-2.5 py-1 sm:flex-wrap sm:overflow-visible">
        {options.map((o) => (
          <button
            key={String(o.pick)}
            type="button"
            aria-pressed={value === o.pick}
            onClick={() => onPick(o.pick)}
            className="group flex w-[62px] shrink-0 flex-col items-center gap-1 rounded-sm"
          >
            <span className="relative block h-[62px] w-[62px] rounded-md bg-pink-100/60 outline-2 outline-offset-2 outline-transparent transition-[outline-color] group-hover:outline-pink-100 group-aria-pressed:outline-pink-400">
              {stamp ? (
                <FramedPicture frame={what === "frame" ? o.look : null} frameWidth="medium" fill className="rounded-md">
                  <Stamp stamp={stamp} filter={what === "filter" ? o.look : filter} />
                </FramedPicture>
              ) : null}
            </span>
            <span className="w-full text-center text-[10px] font-semibold leading-tight text-ink/75 group-aria-pressed:text-pink-600">{o.label}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
