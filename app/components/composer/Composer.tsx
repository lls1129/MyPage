"use client";

// The one picture editor — photos, astrophotos and album covers.
//
// Everything is a local draft (with undo / redo) until "save", which
// stores the edits, records a version in the history, and renders +
// uploads the finished picture. The stage and the preview both use the
// real renderer, so what you see here is byte-for-byte what visitors get.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  listVersions,
  restoreVersion,
  saveEdits,
  type VersionInfo,
} from "@/app/compose-actions";
import { enqueueRenderJobs, makeCopy } from "@/lib/compose/jobs";
import { loadSource, readyFonts } from "@/lib/compose/load";
import { renderToCanvas } from "@/lib/compose/render";
import type { Fonts } from "@/lib/compose/geometry";
import {
  albumSpec,
  isTrivialCrop,
  photoSpec,
  type AlbumCoverEdits,
  type CropRect,
  type PhotoEdits,
  type RenderKind,
  type RenderSpec,
} from "@/lib/compose/spec";
import { optimizedSrc } from "@/lib/image-url";
import {
  FILTERS,
  FRAMES,
  FRAME_SIZES,
} from "../cover-decorations";
import {
  newOverlayId,
  OVERLAY_LIMIT,
  STICKER_QUICK_PICKS,
  type CoverOverlay,
  type HighlightShape,
  type OverlayColor,
} from "../cover-overlays";
import { ComposerStage, type Tool } from "./ComposerStage";
import { FramedPicture } from "./FramedPicture";
import { Icon } from "../Icon";

// ---- draft model -----------------------------------------------------------

type Draft = {
  crop: CropRect;
  rotation: number;
  flipped: boolean;
  /** photos: null = follow album, "" = none. albums: null = none. */
  filter: string | null;
  frame: string | null;
  frame_width: string | null;
  frame_opacity: number | null;
  overlays: CoverOverlay[];
};

type AlbumDecor = {
  cover_frame: string | null;
  cover_filter: string | null;
  cover_frame_width?: string | null;
} | null;

export type ComposerTarget =
  | {
      kind: "photo" | "astrophoto";
      id: string;
      imageUrl: string;
      initial: PhotoEdits;
      /** The photo's album — its frame / filter are inherited. */
      album: AlbumDecor;
    }
  | {
      kind: "album";
      id: string;
      /** Effective cover image (pinned, or auto-picked). */
      source: string;
      initial: AlbumCoverEdits;
    };

function draftFrom(t: ComposerTarget): Draft {
  if (t.kind === "album") {
    const e = t.initial;
    return {
      crop: e.crop,
      rotation: 0,
      flipped: false,
      filter: e.filter,
      frame: e.frame,
      frame_width: e.frame_width,
      frame_opacity: e.frame_opacity,
      overlays: e.overlays,
    };
  }
  const e = t.initial;
  return {
    crop: e.crop,
    rotation: e.rotation,
    flipped: e.flipped,
    filter: e.filter,
    frame: e.frame,
    frame_width: e.frame_width,
    frame_opacity: null,
    overlays: e.overlays,
  };
}

function editsFrom(t: ComposerTarget, d: Draft): PhotoEdits | AlbumCoverEdits {
  if (t.kind === "album") {
    return {
      cover_image_url: t.initial.cover_image_url,
      crop: d.crop,
      frame: d.frame,
      filter: d.filter,
      frame_width: d.frame_width || "medium",
      frame_opacity: d.frame_opacity,
      overlays: d.overlays,
    };
  }
  return {
    rotation: d.rotation,
    flipped: d.flipped,
    crop: d.crop,
    frame: d.frame,
    filter: d.filter,
    frame_width: d.frame_width,
    overlays: d.overlays,
  };
}

function specFrom(t: ComposerTarget, d: Draft): RenderSpec {
  if (t.kind === "album") return albumSpec(t.source, editsFrom(t, d) as AlbumCoverEdits);
  return photoSpec(t.imageUrl, editsFrom(t, d) as PhotoEdits, t.album?.cover_filter ?? null);
}

/** Effective frame for display (inheritance applied). */
function effectiveFrame(t: ComposerTarget, d: Draft) {
  if (t.kind === "album") {
    return { frame: d.frame, width: d.frame_width || "medium", opacity: d.frame_opacity };
  }
  const frame = d.frame === null ? t.album?.cover_frame ?? null : d.frame || null;
  const width = d.frame_width ?? t.album?.cover_frame_width ?? "medium";
  return { frame, width, opacity: null };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const COLOR_OPTIONS: { id: OverlayColor; label: string }[] = [
  { id: "white", label: "white" },
  { id: "cream", label: "cream" },
  { id: "pink", label: "pink" },
  { id: "lavender", label: "lavender" },
  { id: "amber", label: "amber" },
  { id: "skynavy", label: "navy" },
  { id: "ink", label: "ink" },
];

const HISTORY_CAP = 60;

// ---- component -------------------------------------------------------------

export function Composer({
  target,
  onSaved,
  onDirtyChange,
  saveRef,
  renderPreview,
  sandbox = false,
}: {
  target: ComposerTarget;
  /** Called with the saved edit state after a save / restore. */
  onSaved?: (edits: PhotoEdits | AlbumCoverEdits) => void;
  onDirtyChange?: (dirty: boolean) => void;
  /** Lets a surrounding form save the picture as part of its own save. */
  saveRef?: React.MutableRefObject<(() => Promise<boolean>) | null>;
  /** Wrap the framed preview (e.g. album card with its title). */
  renderPreview?: (picture: React.ReactNode) => React.ReactNode;
  /** Try-it mode: everything works but nothing can be saved (no save
   *  bar, no history, no "unsaved changes" warning). */
  sandbox?: boolean;
}) {
  const router = useRouter();
  const source = target.kind === "album" ? target.source : target.imageUrl;
  const isAlbum = target.kind === "album";

  const [baseline, setBaseline] = useState<Draft>(() => draftFrom(target));
  const [draft, setDraft] = useState<Draft>(baseline);
  const [past, setPast] = useState<Draft[]>([]);
  const [future, setFuture] = useState<Draft[]>([]);
  const gestureSnap = useRef<Draft | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [fonts, setFonts] = useState<Fonts | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const [tool, setTool] = useState<Tool>("select");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [brush, setBrush] = useState<{ color: OverlayColor; width: number }>({ color: "pink", width: 0.015 });
  const [adder, setAdder] = useState<"sticker" | "caption" | "highlight" | null>(null);
  const [stickerInput, setStickerInput] = useState("");
  const [captionInput, setCaptionInput] = useState("");

  const [status, setStatus] = useState<{ kind: "idle" | "saving" | "rendering" | "saved" | "copied" | "error"; msg?: string }>({ kind: "idle" });
  const [showHistory, setShowHistory] = useState(false);

  const dirty = !same(draft, baseline);
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    if (!dirty || sandbox) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty, sandbox]);

  useEffect(() => {
    let off = false;
    setImg(null);
    setLoadErr(null);
    Promise.all([loadSource(source, "preview"), readyFonts()])
      .then(([i, f]) => {
        if (off) return;
        setImg(i);
        setFonts(f);
      })
      .catch((e) => !off && setLoadErr(e instanceof Error ? e.message : String(e)));
    return () => {
      off = true;
    };
  }, [source]);

  const spec = useMemo(() => specFrom(target, draft), [target, draft]);

  // Dev-only test hook (real-input browser tests read the draft).
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __composer?: unknown }).__composer = { draft, selectedId, tool, ready: !!(img && fonts) };
    }
  }, [draft, selectedId, tool, img, fonts]);

  // ---- history (undo / redo) ---------------------------------------------

  const apply = useCallback((next: Draft | ((d: Draft) => Draft)) => {
    const cur = draftRef.current;
    const n = typeof next === "function" ? next(cur) : next;
    if (same(n, cur)) return;
    setPast((p) => [...p.slice(-HISTORY_CAP + 1), cur]);
    setFuture([]);
    setDraft(n);
  }, []);

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const prev = p[p.length - 1];
      setFuture((f) => [draftRef.current, ...f].slice(0, HISTORY_CAP));
      setDraft(prev);
      return p.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setPast((p) => [...p, draftRef.current].slice(-HISTORY_CAP));
      setDraft(next);
      return f.slice(1);
    });
  }, []);

  function setOverlays(next: CoverOverlay[]) {
    apply((d) => ({ ...d, overlays: next }));
  }

  function patchOverlay(id: string, patch: Partial<CoverOverlay>) {
    setOverlays(draft.overlays.map((o) => (o.id === id ? ({ ...o, ...patch } as CoverOverlay) : o)));
  }

  function removeOverlay(id: string) {
    setOverlays(draft.overlays.filter((o) => o.id !== id));
    if (selectedId === id) setSelectedId(null);
  }

  // Keyboard: undo / redo / delete, unless typing.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const a = document.activeElement as HTMLElement | null;
      if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || a.isContentEditable)) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && k === "y") {
        e.preventDefault();
        redo();
      } else if ((k === "delete" || k === "backspace") && selectedId && tool === "select") {
        e.preventDefault();
        removeOverlay(selectedId);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---- adders --------------------------------------------------------------

  function addOverlay(o: CoverOverlay) {
    if (draft.overlays.length >= OVERLAY_LIMIT) return;
    setOverlays([...draft.overlays, o]);
    setSelectedId(o.id);
    setTool("select");
    setAdder(null);
  }

  const base = { x: 0.5, y: 0.5, scale: 1, rotation: 0 };
  // Photos: overlays live in full-image coords, so "center" should be
  // the center of the visible crop, not of the whole image.
  const center =
    isAlbum || isTrivialCrop(draft.crop)
      ? { x: 0.5, y: 0.5 }
      : { x: draft.crop.x + draft.crop.w / 2, y: draft.crop.y + draft.crop.h / 2 };

  // ---- save / restore -------------------------------------------------------

  async function save(): Promise<boolean> {
    setStatus({ kind: "saving" });
    try {
      const edits = editsFrom(target, draft);
      const r = await saveEdits(target.kind as RenderKind, target.id, edits);
      if (!r.ok) {
        setStatus({ kind: "error", msg: r.error });
        return false;
      }
      if (r.job) {
        setStatus({ kind: "rendering" });
        await enqueueRenderJobs([r.job]);
      }
      setBaseline(draft);
      setStatus({ kind: "saved" });
      router.refresh();
      onSaved?.(edits);
      return true;
    } catch (e) {
      setStatus({ kind: "error", msg: e instanceof Error ? e.message : String(e) });
      return false;
    }
  }
  useEffect(() => {
    if (!saveRef) return;
    saveRef.current = () => (same(draftRef.current, baseline) ? Promise.resolve(true) : save());
    return () => {
      saveRef.current = null;
    };
  });

  function discard() {
    apply(baseline);
    setSelectedId(null);
    setTool("select");
  }

  async function restore(v: VersionInfo) {
    if (dirty && !confirm("Discard your unsaved changes and restore this version?")) return;
    setStatus({ kind: "saving" });
    const r = await restoreVersion(v.id);
    if (!r.ok) {
      setStatus({ kind: "error", msg: r.error });
      return;
    }
    if (r.job) {
      setStatus({ kind: "rendering" });
      await enqueueRenderJobs([r.job]);
    }
    const next = draftFrom(
      target.kind === "album"
        ? { ...target, initial: v.edits as AlbumCoverEdits }
        : { ...target, initial: v.edits as PhotoEdits }
    );
    setPast((p) => [...p, draftRef.current]);
    setFuture([]);
    setDraft(next);
    setBaseline(next);
    setSelectedId(null);
    setStatus({ kind: "saved" });
    router.refresh();
    onSaved?.(v.edits);
  }

  // Another version of this photo with these edits. This one stays the
  // way it was last saved.
  async function saveAsCopy(edits: PhotoEdits) {
    if (target.kind === "album") return;
    setStatus({ kind: "saving" });
    try {
      await makeCopy(target.kind, target.id, edits);
      setStatus({ kind: "copied" });
      router.refresh();
    } catch (e) {
      setStatus({ kind: "error", msg: e instanceof Error ? e.message : String(e) });
    }
  }

  const selected = draft.overlays.find((o) => o.id === selectedId) ?? null;
  const ef = effectiveFrame(target, draft);
  const busy = status.kind === "saving" || status.kind === "rendering";

  // ---- render ----------------------------------------------------------------

  return (
    <div className="flex flex-col gap-3" data-testid="composer">
      {/* Tool bar */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <ToolPill label="✋ select" active={tool === "select"} onClick={() => setTool("select")} />
        <ToolPill
          label="✎ draw"
          active={tool === "draw"}
          disabled={draft.overlays.length >= OVERLAY_LIMIT && tool !== "draw"}
          onClick={() => {
            setTool(tool === "draw" ? "select" : "draw");
            setSelectedId(null);
            setAdder(null);
          }}
        />
        <ToolPill
          label={<><Icon name="plaster" /> erase</>}
          active={tool === "erase"}
          onClick={() => {
            setTool(tool === "erase" ? "select" : "erase");
            setSelectedId(null);
            setAdder(null);
          }}
        />
        <ToolPill
          label="✂ crop"
          active={tool === "crop"}
          onClick={() => {
            setTool(tool === "crop" ? "select" : "crop");
            setSelectedId(null);
            setAdder(null);
          }}
        />
        <span className="flex-1" />
        <ToolPill label="↶ undo" disabled={past.length === 0} onClick={undo} />
        <ToolPill label="↷ redo" disabled={future.length === 0} onClick={redo} />
      </div>

      {/* Stage */}
      {loadErr ? (
        <p className="text-[12px] text-pink-600">couldn’t load this image for editing: {loadErr}</p>
      ) : img && fonts ? (
        <ComposerStage
          img={img}
          spec={spec}
          fonts={fonts}
          tool={tool}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onOverlays={(next) => setDraft((d) => ({ ...d, overlays: next }))}
          onCrop={(c) => setDraft((d) => ({ ...d, crop: c }))}
          onGestureStart={() => {
            gestureSnap.current = draftRef.current;
          }}
          onGestureEnd={() => {
            const snap = gestureSnap.current;
            gestureSnap.current = null;
            if (snap && !same(snap, draftRef.current)) {
              setPast((p) => [...p.slice(-HISTORY_CAP + 1), snap]);
              setFuture([]);
            }
          }}
          brush={brush}
          squareCrop={isAlbum}
        />
      ) : (
        <div className="w-full aspect-[4/3] rounded-md bg-pink-50 animate-pulse" />
      )}

      {/* Tool options */}
      {tool === "select" ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="label text-pink-600 mr-1">add</span>
            {(["sticker", "caption", "highlight"] as const).map((a) => (
              <ToolPill
                key={a}
                label={"+ " + a}
                active={adder === a}
                disabled={draft.overlays.length >= OVERLAY_LIMIT}
                onClick={() => setAdder(adder === a ? null : a)}
              />
            ))}
            <span className="text-[10px] text-ink/55 ml-auto">
              {draft.overlays.length} of {OVERLAY_LIMIT}
            </span>
            <ToolPill
              label="✕ clear all"
              disabled={draft.overlays.length === 0}
              onClick={() => {
                setOverlays([]);
                setSelectedId(null);
              }}
            />
          </div>
          {adder === "sticker" ? (
            <Panel>
              <div className="flex flex-wrap items-center gap-1.5">
                {STICKER_QUICK_PICKS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => addOverlay({ id: newOverlayId(), type: "sticker", emoji: e, ...base, ...center })}
                    className="rounded-md bg-white border border-pink-200 hover:border-pink-400 px-2 py-1 text-base leading-none"
                  >
                    {e}
                  </button>
                ))}
              </div>
              <InlineInput
                value={stickerInput}
                onChange={setStickerInput}
                placeholder="…or paste any emoji"
                maxLength={6}
                onSubmit={(v) => {
                  addOverlay({ id: newOverlayId(), type: "sticker", emoji: v, ...base, ...center });
                  setStickerInput("");
                }}
              />
            </Panel>
          ) : null}
          {adder === "caption" ? (
            <Panel>
              <InlineInput
                value={captionInput}
                onChange={setCaptionInput}
                placeholder="short script-font caption…"
                maxLength={32}
                onSubmit={(v) => {
                  addOverlay({ id: newOverlayId(), type: "caption", text: v, color: "cream", ...base, ...center });
                  setCaptionInput("");
                }}
              />
            </Panel>
          ) : null}
          {adder === "highlight" ? (
            <Panel>
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    ["circle", "● circle"],
                    ["rect", "▢ rectangle"],
                    ["heart", "♡ heart"],
                    ["star", "★ star"],
                    ["diamond", "◆ diamond"],
                  ] as [HighlightShape, string][]
                ).map(([id, label]) => (
                  <ToolPill
                    key={id}
                    label={label}
                    onClick={() =>
                      addOverlay({
                        id: newOverlayId(),
                        type: "highlight",
                        shape: id,
                        color: "pink",
                        width: isAlbum ? 0.4 : 0.4 * draft.crop.w,
                        height: isAlbum ? 0.4 : 0.4 * draft.crop.h,
                        ...base,
                        ...center,
                      })
                    }
                  />
                ))}
              </div>
            </Panel>
          ) : null}
          {selected ? (
            <SelectedControls
              overlay={selected}
              onChange={(patch) => patchOverlay(selected.id, patch)}
              onRemove={() => removeOverlay(selected.id)}
              onToFront={() => setOverlays([...draft.overlays.filter((o) => o.id !== selected.id), selected])}
            />
          ) : draft.overlays.length > 0 ? (
            <p className="text-[10px] text-ink/55">
              tap an overlay to select it · drag to move · top handle rotates · corner handle resizes
            </p>
          ) : null}
        </div>
      ) : null}

      {tool === "draw" ? (
        <Panel>
          <p className="text-[10px] text-ink/70">drag on the picture to draw. every stroke until you leave draw mode is one layer.</p>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] text-ink/70 font-semibold w-12 shrink-0">color</span>
            {COLOR_OPTIONS.map((c) => (
              <ToolPill key={c.id} small label={c.label} active={brush.color === c.id} onClick={() => setBrush((b) => ({ ...b, color: c.id }))} />
            ))}
          </div>
          <SliderRow
            label="brush"
            value={brush.width}
            min={0.005}
            max={0.05}
            step={0.005}
            onChange={(width) => setBrush((b) => ({ ...b, width }))}
            format={(v) => `${Math.round(v * 1000) / 10}%`}
          />
        </Panel>
      ) : null}

      {tool === "erase" ? (
        <Panel>
          <p className="text-[10px] text-ink/70">tap a sticker, caption, highlight or drawing to remove it.</p>
        </Panel>
      ) : null}

      {tool === "crop" ? (
        <Panel>
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-[10px] text-ink/70 flex-1">
              drag the window to move it, drag a corner to resize{isAlbum ? " (covers stay square)" : ""}.
            </p>
            <ToolPill label="reset" disabled={isTrivialCrop(draft.crop)} onClick={() => apply((d) => ({ ...d, crop: { x: 0, y: 0, w: 1, h: 1 } }))} />
            <ToolPill label="done" active onClick={() => setTool("select")} />
          </div>
        </Panel>
      ) : null}

      {/* Orientation (photos only) */}
      {!isAlbum ? (
        <Row label="orient">
          {draft.rotation || draft.flipped ? (
            <span className="text-[11px] text-lavender-600">
              {draft.rotation ? `${draft.rotation}°` : ""}
              {draft.rotation && draft.flipped ? " · " : ""}
              {draft.flipped ? "flipped" : ""}
            </span>
          ) : null}
          <span className="flex-1" />
          <ToolPill label="↺ left" onClick={() => apply((d) => ({ ...d, rotation: (d.rotation + 270) % 360 }))} />
          <ToolPill label="↻ right" onClick={() => apply((d) => ({ ...d, rotation: (d.rotation + 90) % 360 }))} />
          <ToolPill label="⇄ flip" onClick={() => apply((d) => ({ ...d, flipped: !d.flipped }))} />
        </Row>
      ) : null}

      {/* Filter + frame */}
      <div className="flex flex-col gap-2 rounded-md bg-pink-50/60 border border-pink-100 p-2.5">
        <ChoiceRow
          label="filter"
          inherit={isAlbum ? undefined : target.album?.cover_filter ?? null}
          value={draft.filter}
          options={FILTERS.map((f) => ({ id: f.id, label: f.label }))}
          onPick={(filter) => apply((d) => ({ ...d, filter }))}
        />
        <ChoiceRow
          label="frame"
          inherit={isAlbum ? undefined : target.album?.cover_frame ?? null}
          value={draft.frame}
          options={FRAMES.map((f) => ({ id: f.id, label: f.label }))}
          onPick={(frame) => apply((d) => ({ ...d, frame }))}
        />
        {ef.frame ? (
          <ChoiceRow
            label="width"
            inherit={isAlbum ? undefined : target.album?.cover_frame_width ?? "medium"}
            noNone
            value={draft.frame_width}
            options={FRAME_SIZES.map((s) => ({ id: s.id, label: s.label }))}
            onPick={(frame_width) => apply((d) => ({ ...d, frame_width: frame_width || (isAlbum ? "medium" : null) }))}
          />
        ) : null}
        {isAlbum && ef.frame ? (
          <div className="flex items-center gap-2 flex-wrap">
            <p className="label text-pink-600 shrink-0 w-12">fade</p>
            {[0.3, 0.5, 0.7, 0.85, 1].map((v) => (
              <ToolPill
                key={v}
                small
                label={`${Math.round(v * 100)}%`}
                active={(draft.frame_opacity ?? 1) === v}
                onClick={() => apply((d) => ({ ...d, frame_opacity: v === 1 ? null : v }))}
              />
            ))}
          </div>
        ) : null}
      </div>

      {/* Finished-picture preview: the real renderer + the real frame. */}
      {img && fonts ? (
        <div className="flex items-start gap-3">
          {(() => {
            const pic = (
              <FramedPicture frame={ef.frame} frameWidth={ef.width} frameOpacity={ef.opacity} className="rounded-md">
                <PreviewCanvas img={img} spec={spec} fonts={fonts} />
              </FramedPicture>
            );
            return renderPreview ? renderPreview(pic) : <div className="w-[132px] shrink-0">{pic}</div>;
          })()}
          <p className="text-[10px] text-ink/60 leading-snug pt-1">
            preview — exactly what visitors will see{isAlbum ? " on the album card" : ""}.
            {!isAlbum && !isTrivialCrop(draft.crop) ? " the dimmed area on the editor is cropped away." : ""}
          </p>
        </div>
      ) : null}

      {/* Save bar (sandbox: nothing to save, just a way to start over) */}
      {sandbox ? (
        <div className="flex items-center gap-2 flex-wrap border-t border-pink-100 pt-3" data-testid="composer-sandbox-bar">
          <span className="text-[11px] text-ink/60">sandbox — nothing here is saved</span>
          <span className="flex-1" />
          <ToolPill label="start over" disabled={!dirty} onClick={discard} />
        </div>
      ) : (
        <div className="flex items-center gap-2 flex-wrap border-t border-pink-100 pt-3">
          <StatusText status={status} dirty={dirty} />
          <span className="flex-1" />
          <ToolPill label={showHistory ? "hide history" : <><Icon name="history" /> history</>} active={showHistory} onClick={() => setShowHistory((v) => !v)} />
          <ToolPill label="discard" disabled={!dirty || busy} onClick={discard} />
          {!isAlbum ? (
            <ToolPill
              label="⧉ save as a copy"
              disabled={busy}
              onClick={() => {
                const edits = editsFrom(target, draft) as PhotoEdits;
                // The edits move to the copy (undo still has them).
                discard();
                void saveAsCopy(edits);
              }}
            />
          ) : null}
          <button
            type="button"
            onClick={() => void save()}
            disabled={!dirty || busy}
            data-testid="composer-save"
            className="rounded-pill bg-pink-400 text-white border border-pink-400 hover:bg-pink-600 px-4 py-1 text-[12px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {status.kind === "saving" ? "saving…" : status.kind === "rendering" ? "rendering…" : "save picture"}
          </button>
        </div>
      )}

      {showHistory && !sandbox ? (
        <HistoryPanel
          kind={target.kind as RenderKind}
          id={target.id}
          refreshKey={JSON.stringify(baseline)}
          busy={busy}
          onRestore={restore}
          onCopy={isAlbum ? undefined : (v) => void saveAsCopy(v.edits as PhotoEdits)}
        />
      ) : null}
    </div>
  );
}

// ---- pieces ------------------------------------------------------------------

function PreviewCanvas({ img, spec, fonts }: { img: HTMLImageElement; spec: RenderSpec; fonts: Fonts }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    // Debounce slightly so dragging doesn't re-filter the preview every frame.
    const t = setTimeout(() => {
      renderToCanvas(c, img, spec, { mode: { kind: "final-fit", width: 264 }, fonts });
    }, 60);
    return () => clearTimeout(t);
  }, [img, spec, fonts]);
  return <canvas ref={ref} data-testid="composer-preview" className="block w-full h-auto" />;
}

function HistoryPanel({
  kind,
  id,
  refreshKey,
  busy,
  onRestore,
  onCopy,
}: {
  kind: RenderKind;
  id: string;
  refreshKey: string;
  busy: boolean;
  onRestore: (v: VersionInfo) => void;
  /** Start another version of the photo from an old save. */
  onCopy?: (v: VersionInfo) => void;
}) {
  const [versions, setVersions] = useState<VersionInfo[] | null>(null);
  useEffect(() => {
    let off = false;
    listVersions(kind, id).then((v) => !off && setVersions(v));
    return () => {
      off = true;
    };
  }, [kind, id, refreshKey]);
  if (!versions) return <p className="text-[11px] text-ink/55">loading history…</p>;
  if (versions.length === 0) {
    return <p className="text-[11px] text-ink/55">no saved versions yet — every save from here on is kept.</p>;
  }
  return (
    <div className="flex flex-col gap-1.5" data-testid="composer-history">
      <p className="text-[10px] text-ink/55">
        every save is kept (newest {versions.length}). restoring never deletes newer versions, so you can always go back.
      </p>
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {versions.map((v) => (
          <div key={v.id} className="flex flex-col gap-1">
            <button
              type="button"
              disabled={busy || v.current}
              onClick={() => onRestore(v)}
              className={
                "flex flex-col gap-1 rounded-md border p-1 text-left transition " +
                (v.current ? "border-pink-400 bg-pink-50" : "border-pink-100 bg-white hover:border-pink-300")
              }
              title={v.current ? "current version" : "restore this version"}
            >
              <span className="block aspect-square w-full overflow-hidden rounded bg-pink-50">
                {v.rendered_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={optimizedSrc(v.rendered_url, 256)} alt="" className="w-full h-full object-cover" loading="lazy" />
                ) : null}
              </span>
              <span className="text-[9px] text-ink/70 leading-tight">
                {new Date(v.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                <br />
                {v.current ? "● current" : v.source === "edit" ? "restore" : v.source}
              </span>
            </button>
            {onCopy ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => onCopy(v)}
                title="make a copy of the photo that looks like this"
                className="self-start text-[9px] font-semibold text-pink-600 hover:text-pink-800 disabled:opacity-40"
              >
                ⧉ copy
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function StatusText({ status, dirty }: { status: { kind: string; msg?: string }; dirty: boolean }) {
  if (status.kind === "error") return <span className="text-[11px] text-pink-600 font-semibold">{status.msg ?? "couldn’t save."}</span>;
  if (status.kind === "rendering") return <span className="text-[11px] text-ink/60">making the finished picture…</span>;
  if (dirty) return <span className="text-[11px] text-amber-800 font-semibold">unsaved changes</span>;
  if (status.kind === "saved") return <span className="text-[11px] text-lavender-600">✓ saved</span>;
  if (status.kind === "copied")
    return <span className="text-[11px] text-lavender-600">✓ saved as a new photo — this one didn’t change</span>;
  return <span className="text-[11px] text-ink/50">no changes</span>;
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-2 rounded-md bg-pink-50/60 border border-pink-100 px-2.5 py-2">{children}</div>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 flex-wrap rounded-md bg-pink-50/60 border border-pink-100 p-2.5">
      <span className="label text-pink-600">{label}</span>
      {children}
    </div>
  );
}

function ToolPill({
  label,
  active,
  disabled,
  small,
  onClick,
}: {
  label: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  small?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={
        "rounded-pill border font-semibold transition whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed " +
        (small ? "px-2 py-0.5 text-[10px] " : "px-2.5 py-0.5 text-[11px] ") +
        (active ? "bg-pink-300 text-white border-pink-300" : "bg-white text-pink-800 border-pink-200 hover:border-pink-400")
      }
    >
      {label}
    </button>
  );
}

function InlineInput({
  value,
  onChange,
  placeholder,
  maxLength,
  onSubmit,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  maxLength: number;
  onSubmit: (v: string) => void;
}) {
  const v = value.trim();
  return (
    <div className="flex items-stretch gap-2 flex-wrap">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        className="bg-white border border-pink-200 rounded-pill px-3 py-1 text-[11px] flex-1 min-w-[160px] focus:outline-none focus:border-pink-400"
        onKeyDown={(e) => {
          if (e.key === "Enter" && v) {
            e.preventDefault();
            onSubmit(v);
          }
        }}
      />
      <ToolPill label="add" disabled={!v} onClick={() => v && onSubmit(v)} />
    </div>
  );
}

/** One chip row. `inherit` present → photo semantics (null = follow
 *  album, "" = none); absent → album semantics (null = none). */
function ChoiceRow({
  label,
  inherit,
  value,
  options,
  noNone,
  onPick,
}: {
  label: string;
  inherit?: string | null;
  value: string | null;
  options: { id: string; label: string }[];
  noNone?: boolean;
  onPick: (v: string | null) => void;
}) {
  const photo = inherit !== undefined;
  const inheritName = inherit ? options.find((o) => o.id === inherit)?.label ?? inherit : null;
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <p className="label text-pink-600 shrink-0 w-12">{label}</p>
      {photo ? (
        <ToolPill small label={inheritName ? `follow album · ${inheritName}` : "follow album"} active={value === null} onClick={() => onPick(null)} />
      ) : null}
      {noNone ? null : (
        <ToolPill small label="none" active={photo ? value === "" : value === null} onClick={() => onPick(photo ? "" : null)} />
      )}
      {options.map((o) => (
        <ToolPill key={o.id} small label={o.label} active={value === o.id} onClick={() => onPick(o.id)} />
      ))}
    </div>
  );
}

function SelectedControls({
  overlay: o,
  onChange,
  onRemove,
  onToFront,
}: {
  overlay: CoverOverlay;
  onChange: (patch: Partial<CoverOverlay>) => void;
  onRemove: () => void;
  onToFront: () => void;
}) {
  return (
    <Panel>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[10px] uppercase tracking-wide font-bold text-pink-700">
          {o.type === "sticker"
            ? `sticker · ${o.emoji}`
            : o.type === "caption"
              ? `caption · "${o.text}"`
              : o.type === "stroke"
                ? `drawing · ${o.segments.length} stroke${o.segments.length === 1 ? "" : "s"}`
                : `${o.shape} highlight`}
        </span>
        <span className="flex gap-1.5">
          <ToolPill small label="bring to front" onClick={onToFront} />
          <ToolPill small label="✕ remove" onClick={onRemove} />
        </span>
      </div>
      <SliderRow label="size" value={o.scale} min={0.1} max={5} step={0.05} onChange={(scale) => onChange({ scale })} format={(v) => `${v.toFixed(2)}×`} />
      <SliderRow label="rotate" value={o.rotation} min={-180} max={180} step={1} onChange={(rotation) => onChange({ rotation })} format={(v) => `${Math.round(v)}°`} />
      {o.type === "highlight" ? (
        <>
          <SliderRow label="width" value={o.width} min={0.05} max={1} step={0.01} onChange={(width) => onChange({ width })} format={(v) => `${Math.round(v * 100)}%`} />
          <SliderRow label="height" value={o.height} min={0.05} max={1} step={0.01} onChange={(height) => onChange({ height })} format={(v) => `${Math.round(v * 100)}%`} />
        </>
      ) : null}
      {o.type === "caption" || o.type === "highlight" ? (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] text-ink/70 font-semibold w-12 shrink-0">color</span>
          {COLOR_OPTIONS.map((c) => (
            <ToolPill key={c.id} small label={c.label} active={o.color === c.id} onClick={() => onChange({ color: c.id } as Partial<CoverOverlay>)} />
          ))}
        </div>
      ) : null}
      {o.type === "caption" ? (
        <input
          type="text"
          value={o.text}
          onChange={(e) => e.target.value && onChange({ text: e.target.value })}
          maxLength={32}
          className="bg-white border border-pink-200 rounded-pill px-3 py-1 text-[11px] focus:outline-none focus:border-pink-400"
        />
      ) : null}
    </Panel>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
}) {
  return (
    <label className="flex items-center gap-2 text-[11px]">
      <span className="font-semibold text-ink/70 w-12 shrink-0">{label}</span>
      <input type="range" value={value} min={min} max={max} step={step} onChange={(e) => onChange(parseFloat(e.target.value))} className="flex-1 accent-pink-400" />
      <span className="tabular-nums text-ink/65 w-12 text-right">{format(value)}</span>
    </label>
  );
}
