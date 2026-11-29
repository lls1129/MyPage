"use client";

// Shared per-image style editor: frame / filter / width overrides,
// rotate + flip, crop, and the overlay editor (stickers, captions,
// drawings). Used by the photo edit modal and the astrophoto edit
// modal — each passes its own library's server actions, so both
// libraries get identical editing (astrophotos previously had the DB
// columns + actions but no UI).

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Album } from "@/lib/supabase/albums";
import {
  FILTERS,
  FRAMES,
  FRAME_SIZES,
  filterCssFor,
  frameInsetFor,
  frameOverlayFor,
} from "./cover-decorations";
import { OverlayEditor } from "./OverlayEditor";
import { PhotoCropper } from "./PhotoCropper";
import { normalizeOverlays, type CoverOverlay } from "./cover-overlays";

export type StyleItem = {
  id: string;
  image_url: string;
  caption: string;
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

type Res = { ok: boolean; error?: string };
export type StyleActions = {
  setDecorations: (
    id: string,
    patch: { frame?: string | null; filter?: string | null; frame_width?: string | null }
  ) => Promise<Res>;
  setOverlays: (id: string, overlays: unknown) => Promise<Res>;
  setCrop: (id: string, crop: { x: number; y: number; w: number; h: number }) => Promise<Res>;
  rotate: (id: string, direction: "left" | "right") => Promise<Res>;
  flip: (id: string) => Promise<Res>;
};

export function PhotoStyleEditor({
  item,
  album,
  actions,
  setError,
}: {
  item: StyleItem;
  /** The item's album (for "follow album" decoration defaults). */
  album: Album | null;
  actions: StyleActions;
  setError: (msg: string | null) => void;
}) {
  const router = useRouter();
  // Decoration state is local so chip clicks update visibly even
  // while the server action is still in flight. Server is the source
  // of truth on next router.refresh().
  const [frame, setFrame] = useState<string | null>(item.cover_frame);
  const [filter, setFilter] = useState<string | null>(item.cover_filter);
  const [frameWidth, setFrameWidth] = useState<string | null>(
    item.cover_frame_width
  );
  const [overlays, setOverlays] = useState<CoverOverlay[]>(() =>
    normalizeOverlays(item.cover_overlays)
  );
  // Crop is a window onto the full image (source-relative 0..1).
  // Overlays are stored in FULL-image fractions, so changing the
  // crop never touches overlay data — the crop just reframes what's
  // shown (and clips overlays that fall outside it). Local state so
  // the editor's crop-boundary indicator updates instantly.
  const [crop, setCrop] = useState({
    x: item.crop_x ?? 0,
    y: item.crop_y ?? 0,
    w: item.crop_w ?? 1,
    h: item.crop_h ?? 1,
  });
  const [cropping, setCropping] = useState(false);
  // Local rotation / flip so the preview updates instantly; the
  // server actions persist and router.refresh() reconciles.
  const [rotation, setRotation] = useState(item.rotation ?? 0);
  const [flipped, setFlipped] = useState(!!item.flipped);
  // Orientation saves are queued, not blocking: every click updates
  // the preview instantly and its server call runs after the previous
  // one finishes (rotatePhoto is relative to the stored value, so the
  // calls must not overlap). Previously the buttons were disabled for
  // the whole save + router.refresh, so a quick second click (e.g.
  // rotate twice for 180°) was silently dropped.
  const orientQueue = useRef<Promise<void>>(Promise.resolve());
  const orientCount = useRef(0);
  const [orientInFlight, setOrientInFlight] = useState(0);
  function queueOrient(call: () => Promise<{ ok: boolean; error?: string }>, failMsg: string) {
    orientCount.current += 1;
    setOrientInFlight(orientCount.current);
    orientQueue.current = orientQueue.current.then(async () => {
      try {
        const res = await call();
        if (!res.ok) setError(res.error ?? failMsg);
      } catch {
        setError(failMsg);
      } finally {
        orientCount.current -= 1;
        setOrientInFlight(orientCount.current);
        // One refresh once the queue drains, not one per click.
        if (orientCount.current === 0) router.refresh();
      }
    });
  }

  function doRotate(direction: "left" | "right") {
    setRotation((r) =>
      ((direction === "right" ? r + 90 : r + 270) + 360) % 360
    );
    queueOrient(() => actions.rotate(item.id, direction), "couldn’t rotate.");
  }

  function doFlip() {
    setFlipped((f) => !f);
    queueOrient(() => actions.flip(item.id), "couldn’t flip.");
  }
  // Width picker only makes sense when there's actually a frame on
  // this photo (either explicit or inherited from the album).
  const effectiveFrame =
    frame === null ? album?.cover_frame ?? null : frame || null;

  function applyDecoration(patch: {
    frame?: string | null;
    filter?: string | null;
    frame_width?: string | null;
  }) {
    if ("frame" in patch) setFrame(patch.frame ?? null);
    if ("filter" in patch) setFilter(patch.filter ?? null);
    if ("frame_width" in patch) setFrameWidth(patch.frame_width ?? null);
    // Same non-blocking save queue as rotate / flip: chips stay
    // clickable (picking a frame then a filter quickly used to drop
    // the second click while the first save + refresh ran), saves
    // run in click order, one refresh when the queue drains.
    queueOrient(() => actions.setDecorations(item.id, patch), "couldn’t save decoration.");
  }

  return (
    <>
      {/* Per-photo decoration override. "follow album" clears
          the override so the photo inherits the album's setting
          (which itself may be null = no decoration). Each chip
          clicks save immediately — separate from the form's
          caption / tags / album save flow. */}
      <div className="flex flex-col gap-2 rounded-md bg-pink-50/60 border border-pink-100 p-2.5">
        <DecorationRow
          label="frame"
          options={FRAMES.map((f) => ({ id: f.id, label: f.label }))}
          currentId={frame}
          albumValue={album?.cover_frame ?? null}
          disabled={false}
          onPick={(id) => applyDecoration({ frame: id })}
        />
        <DecorationRow
          label="filter"
          options={FILTERS.map((f) => ({ id: f.id, label: f.label }))}
          currentId={filter}
          albumValue={album?.cover_filter ?? null}
          disabled={false}
          onPick={(id) => applyDecoration({ filter: id })}
        />
        {effectiveFrame ? (
          <WidthRow
            currentId={frameWidth}
            albumValue={album?.cover_frame_width ?? null}
            disabled={false}
            onPick={(id) =>
              applyDecoration({ frame_width: id })
            }
          />
        ) : null}
      </div>

      {/* Orientation — rotate / flip, same actions as the album
          grid but available without leaving the editor. Both show
          live in the overlay editor, which rotates + mirrors the
          whole composition the same way the viewer does. */}
      <div className="flex items-center gap-2 flex-wrap rounded-md bg-pink-50/60 border border-pink-100 p-2.5">
        <span className="label text-pink-600">orient</span>
        {rotation % 360 !== 0 || flipped ? (
          <span className="text-[11px] text-lavender-600">
            {rotation % 360 !== 0 ? `${rotation % 360}°` : ""}
            {rotation % 360 !== 0 && flipped ? " · " : ""}
            {flipped ? "flipped" : ""}
          </span>
        ) : null}
        {orientInFlight > 0 ? (
          <span className="text-[10px] text-ink/50" role="status">
            saving…
          </span>
        ) : null}
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => doRotate("left")}
          title="rotate left"
          className="rounded-pill bg-white text-pink-800 border border-pink-200 hover:border-pink-400 px-3 py-1 text-[11px] font-semibold disabled:opacity-60"
        >
          ↺ left
        </button>
        <button
          type="button"
          onClick={() => doRotate("right")}
          title="rotate right"
          className="rounded-pill bg-white text-pink-800 border border-pink-200 hover:border-pink-400 px-3 py-1 text-[11px] font-semibold disabled:opacity-60"
        >
          ↻ right
        </button>
        <button
          type="button"
          onClick={doFlip}
          title="flip horizontally"
          className="rounded-pill bg-white text-pink-800 border border-pink-200 hover:border-pink-400 px-3 py-1 text-[11px] font-semibold disabled:opacity-60"
        >
          ⇄ flip
        </button>
      </div>

      {/* Crop — trim the source to a window. Overlays are stored
          in full-image coords, so cropping reframes them (and
          clips whatever falls outside) without moving them
          relative to the item. */}
      <div className="flex items-center gap-2 flex-wrap rounded-md bg-pink-50/60 border border-pink-100 p-2.5">
        <span className="label text-pink-600">crop</span>
        <span className="text-[11px] text-lavender-600">
          {isTrivialCrop(crop)
            ? "full image"
            : `${Math.round(crop.w * 100)}% × ${Math.round(
                crop.h * 100
              )}% window`}
        </span>
        <span className="flex-1" />
        {!isTrivialCrop(crop) ? (
          <button
            type="button"
            onClick={async () => {
              const full = { x: 0, y: 0, w: 1, h: 1 };
              const r = await actions.setCrop(item.id, full);
              if (r.ok) {
                setCrop(full);
                router.refresh();
              } else {
                setError(r.error ?? "couldn’t reset crop.");
              }
            }}
            className="rounded-pill bg-white text-pink-800 border border-pink-200 hover:border-pink-400 px-3 py-1 text-[11px] font-semibold"
          >
            reset
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setCropping(true)}
          className="rounded-pill bg-pink-200 text-white border border-pink-200 hover:bg-pink-300 hover:border-pink-300 px-3 py-1 text-[11px] font-semibold"
        >
          ✂ adjust crop
        </button>
      </div>

      {cropping ? (
        <PhotoCropper
          imageUrl={item.image_url}
          initialCrop={crop}
          onCommit={async (c) => {
            const r = await actions.setCrop(item.id, c);
            if (r.ok) {
              setCrop(c);
              router.refresh();
              return { ok: true as const };
            }
            return { ok: false as const, error: r.error ?? "couldn’t save crop." };
          }}
          onClose={() => setCropping(false)}
        />
      ) : null}

      {/* Per-photo overlays — stickers / captions / drawings.
          Editor is collapsed by default so the modal stays
          compact for the common case (caption + tags); admin
          taps the header to expand and decorate. Background is
          the photo itself, with the photo's effective frame
          applied so the editor mirrors what visitors will see. */}
      <OverlayEditor
        overlays={overlays}
        onChange={setOverlays}
        onCommit={async (next) => {
          const r = await actions.setOverlays(item.id, next);
          return r.ok
            ? ({ ok: true } as const)
            : ({
                ok: false,
                error: r.error ?? "couldn’t save overlays.",
              } as const);
        }}
        stageInsetClass={frameInsetFor(
          effectiveFrame ?? null,
          frameWidth ?? album?.cover_frame_width ?? "medium"
        )}
        stageAspect={
          item.width && item.height && item.width > 0 && item.height > 0
            ? `${item.width} / ${item.height}`
            : "1 / 1"
        }
        flipped={flipped}
        rotation={rotation}
        background={
          <PhotoOverlayBackground
            item={item}
            rotation={rotation}
            flipped={flipped}
            frame={effectiveFrame ?? null}
            frameWidth={frameWidth ?? album?.cover_frame_width ?? "medium"}
            filter={
              filter === null
                ? album?.cover_filter ?? null
                : filter || null
            }
            crop={crop}
          />
        }
      />
    </>
  );
}

// A crop is trivial (the whole image) when it starts at the origin
// and spans the full width and height.
function isTrivialCrop(c: { x: number; y: number; w: number; h: number }) {
  return c.x <= 0 && c.y <= 0 && c.w >= 1 && c.h >= 1;
}

// One decoration row for the photo edit modal. "follow album" is
// always first; when the album itself has a value, its label hints
// at what's inherited so admin knows the default they're following.
// Background for the per-photo OverlayEditor — the FULL photo (with
// frame + filter), so admin draws on the whole image; overlays are
// stored in full-image coords. When a crop is set, a dashed window +
// dimmed surround shows which part visitors will actually see, so
// admin knows what will be clipped. Used inside PhotoEditModal.
function PhotoOverlayBackground({
  item,
  rotation,
  flipped,
  frame,
  frameWidth,
  filter,
  crop,
}: {
  item: StyleItem;
  rotation: number;
  flipped: boolean;
  frame: string | null;
  frameWidth: string;
  filter: string | null;
  crop: { x: number; y: number; w: number; h: number };
}) {
  const filterCss = filterCssFor(filter);
  // Rendered in the photo's canonical orientation: OverlayEditor
  // rotates + mirrors the whole composition (this background and the
  // overlay stage together), exactly like the viewer. `rotation` /
  // `flipped` are accepted for API symmetry.
  void rotation;
  void flipped;
  return (
    <>
      <div
        className={
          "absolute overflow-hidden " +
          (frameInsetFor(frame, frameWidth) || "inset-0")
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.image_url}
          alt={item.caption || ""}
          style={{
            filter: filterCss || undefined,
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
          className="block transition-transform"
        />
      </div>
      {!isTrivialCrop(crop) ? (
        <div
          aria-hidden
          className="absolute pointer-events-none border-2 border-dashed border-cream/90 rounded-[2px]"
          style={{
            left: `${crop.x * 100}%`,
            top: `${crop.y * 100}%`,
            width: `${crop.w * 100}%`,
            height: `${crop.h * 100}%`,
            // Huge spread dims everything outside the crop window;
            // the stage container clips it (overflow-hidden).
            boxShadow: "0 0 0 9999px rgba(24, 16, 43, 0.5)",
          }}
        />
      ) : null}
      {frame ? (
        <div
          className={
            "absolute inset-0 pointer-events-none " +
            frameOverlayFor(frame, frameWidth)
          }
          aria-hidden
        />
      ) : null}
    </>
  );
}

function DecorationRow({
  label,
  options,
  currentId,
  albumValue,
  disabled,
  onPick,
}: {
  label: string;
  options: { id: string; label: string }[];
  currentId: string | null;
  albumValue: string | null;
  disabled?: boolean;
  onPick: (id: string | null) => void;
}) {
  const inheritLabel =
    albumValue && options.find((o) => o.id === albumValue)
      ? `follow album · ${options.find((o) => o.id === albumValue)?.label}`
      : "follow album";
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <p className="label text-pink-600 shrink-0 w-12">{label}</p>
      <button
        type="button"
        onClick={() => onPick(null)}
        disabled={disabled}
        className={
          "rounded-pill border px-2.5 py-0.5 text-[11px] font-semibold transition disabled:opacity-60 " +
          (currentId === null
            ? "bg-pink-300 text-white border-pink-300"
            : "bg-white text-pink-800 border-pink-200 hover:border-pink-400")
        }
      >
        {inheritLabel}
      </button>
      <button
        type="button"
        onClick={() => onPick("")}
        disabled={disabled}
        title="suppress any decoration on this photo"
        className={
          "rounded-pill border px-2.5 py-0.5 text-[11px] font-semibold transition disabled:opacity-60 " +
          (currentId === ""
            ? "bg-pink-300 text-white border-pink-300"
            : "bg-white text-pink-800 border-pink-200 hover:border-pink-400")
        }
      >
        none
      </button>
      {options.map((opt) => {
        const selected = currentId === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onPick(selected ? null : opt.id)}
            disabled={disabled}
            className={
              "rounded-pill border px-2.5 py-0.5 text-[11px] font-semibold transition disabled:opacity-60 " +
              (selected
                ? "bg-pink-300 text-white border-pink-300"
                : "bg-white text-pink-800 border-pink-200 hover:border-pink-400")
            }
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

// Frame-thickness picker for the photo edit modal. Like
// DecorationRow but without the explicit "none" chip — width has
// no "off" state (every frame has some thickness). NULL = follow
// album's width; explicit thin/medium/thick = override.
function WidthRow({
  currentId,
  albumValue,
  disabled,
  onPick,
}: {
  currentId: string | null;
  albumValue: string | null;
  disabled?: boolean;
  onPick: (id: string | null) => void;
}) {
  const inheritLabel = albumValue
    ? `follow album · ${albumValue}`
    : "follow album";
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <p className="label text-pink-600 shrink-0 w-12">width</p>
      <button
        type="button"
        onClick={() => onPick(null)}
        disabled={disabled}
        className={
          "rounded-pill border px-2.5 py-0.5 text-[11px] font-semibold transition disabled:opacity-60 " +
          (currentId === null
            ? "bg-pink-300 text-white border-pink-300"
            : "bg-white text-pink-800 border-pink-200 hover:border-pink-400")
        }
      >
        {inheritLabel}
      </button>
      {FRAME_SIZES.map((s) => {
        const selected = currentId === s.id;
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onPick(selected ? null : s.id)}
            disabled={disabled}
            className={
              "rounded-pill border px-2.5 py-0.5 text-[11px] font-semibold transition disabled:opacity-60 " +
              (selected
                ? "bg-pink-300 text-white border-pink-300"
                : "bg-white text-pink-800 border-pink-200 hover:border-pink-400")
            }
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

