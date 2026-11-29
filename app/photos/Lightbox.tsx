"use client";

import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { Photo } from "@/lib/supabase/photos";

function isTrivialPhotoCrop(p: Photo): boolean {
  return (
    (p.crop_x ?? 0) === 0 &&
    (p.crop_y ?? 0) === 0 &&
    (p.crop_w ?? 1) === 1 &&
    (p.crop_h ?? 1) === 1
  );
}
import type { Album } from "@/lib/supabase/albums";
import {
  FILTERS,
  FRAMES,
  FRAME_SIZES,
  filterCssFor,
  frameInsetFor,
  frameMatBgFor,
  frameOuterRadiusFor,
  frameOverlayFor,
  framePadFor,
  resolveDecoration,
} from "../components/cover-decorations";
import { setPhotoDecorations } from "./admin-actions";
import { useRouter } from "next/navigation";
import { OverlayLayerCropped } from "../components/OverlayLayer";
import { normalizeOverlays } from "../components/cover-overlays";

export function Lightbox({
  photos,
  albums = [],
  index,
  isAdmin,
  onClose,
  onChange,
  onEdit,
  onToggleHidden,
  onRotateLeft,
  onRotateRight,
  onConvertToAstro,
  onDelete,
  busy,
  albumLink,
}: {
  photos: Photo[];
  /** Used to resolve per-photo decoration inheritance — if a photo
   *  has cover_frame/cover_filter set to null, we fall back to its
   *  album's value (looked up here via album_id). */
  albums?: Album[];
  index: number;
  isAdmin?: boolean;
  onClose: () => void;
  onChange: (i: number) => void;
  onEdit?: (photo: Photo) => void;
  onToggleHidden?: (photo: Photo) => void;
  onRotateLeft?: (photo: Photo) => void;
  onRotateRight?: (photo: Photo) => void;
  onConvertToAstro?: (photo: Photo) => void;
  onDelete?: (photo: Photo) => void;
  busy?: boolean;
  albumLink?: { href: string; label: string };
}) {
  const router = useRouter();
  const albumMap = useMemo(
    () => new Map(albums.map((a) => [a.id, a])),
    [albums]
  );
  const [decorPending, setDecorPending] = useState(false);
  const decorQueue = useRef<Promise<void>>(Promise.resolve());
  const decorCount = useRef(0);
  const [decorError, setDecorError] = useState<string | null>(null);

  function applyPhotoDecoration(
    photoId: string,
    patch: {
      frame?: string | null;
      filter?: string | null;
      frame_width?: string | null;
    }
  ) {
    setDecorError(null);
    // Queued, not blocking: chips stay clickable (a quick frame-then-
    // filter used to drop the second click while the first save +
    // refresh ran). Saves run in click order; one refresh at the end.
    decorCount.current += 1;
    setDecorPending(true);
    decorQueue.current = decorQueue.current.then(async () => {
      try {
        const res = await setPhotoDecorations(photoId, patch);
        if (!res.ok) setDecorError(res.error ?? "couldn’t save decoration.");
      } catch (e) {
        setDecorError(
          e instanceof Error ? e.message : "couldn’t reach the server."
        );
      } finally {
        decorCount.current -= 1;
        if (decorCount.current === 0) {
          setDecorPending(false);
          router.refresh();
        }
      }
    });
  }
  const photo = photos[index];

  // Render into document.body so the fixed-position backdrop can't get
  // trapped by an ancestor's containing block (transform / contain / etc).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const goPrev = useCallback(() => {
    onChange((index - 1 + photos.length) % photos.length);
  }, [index, photos.length, onChange]);

  const goNext = useCallback(() => {
    onChange((index + 1) % photos.length);
  }, [index, photos.length, onChange]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === "ArrowRight") goNext();
    }
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose, goPrev, goNext]);

  if (!photo || !mounted) return null;

  const album = photo.album_id ? albumMap.get(photo.album_id) ?? null : null;
  const decor = resolveDecoration(photo, album);
  const filterCss = filterCssFor(decor.filter);
  const frameClass = frameOverlayFor(decor.frame, decor.frameWidth);
  const outerRadiusClass = frameOuterRadiusFor(
    decor.frame,
    decor.frameWidth
  );
  const isSolidFrame = !!frameInsetFor(decor.frame, decor.frameWidth);
  const padClass = isSolidFrame
    ? framePadFor(decor.frame, decor.frameWidth)
    : "";
  const matBgClass = isSolidFrame ? frameMatBgFor(decor.frame) : "";

  const date = photo.taken_at ?? photo.created_at;
  const dateLabel = date
    ? new Date(date).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.caption || "photo"}
      className="fixed inset-0 z-[100] bg-skynavy-900/95 backdrop-blur-sm flex flex-col"
      style={{
        // Honor iOS / Android safe areas so the top bar isn't trapped
        // under the status notch or browser chrome on mobile.
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
      onClick={onClose}
    >
      {/* Top bar — sticks to the top with a strong dark gradient so
          the close button stays reachable even on tall portrait
          phones where the photo would otherwise dominate. */}
      <div className="flex items-center justify-between px-3 sm:px-4 py-3 text-cream/80 gap-2 shrink-0">
        <span className="font-script text-cream/70 text-xl select-none">
          {photo.hidden ? "○ hidden" : "✿"}
        </span>
        <div className="flex items-center gap-2">
          {albumLink ? (
            <Link
              href={albumLink.href}
              className="rounded-pill px-3 py-2 text-sm font-semibold bg-cream/10 text-cream border border-cream/20 hover:bg-cream/20"
            >
              {albumLink.label} →
            </Link>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="close"
            className="rounded-full w-11 h-11 sm:w-auto sm:h-auto sm:rounded-pill sm:px-3 sm:py-2 inline-flex items-center justify-center text-base sm:text-sm font-semibold bg-cream/15 text-cream border border-cream/30 hover:bg-cream/25"
          >
            <span aria-hidden className="sm:hidden text-lg leading-none">
              ✕
            </span>
            <span aria-hidden className="hidden sm:inline">
              ✕ close
            </span>
          </button>
        </div>
      </div>

      {/* Photo + meta — stop click bubbling so clicks inside don't
          dismiss. Outer wrapper scrolls only as a fallback for tall
          portrait photos where photo + controls genuinely don't fit
          the viewport together; in the common case the photo is
          capped by viewport units so meta panel stays visible
          without any scroll needed. */}
      <div
        className="flex-1 min-h-0 overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-h-full flex flex-col items-center justify-center px-4 pb-6 gap-4">
        <div className="relative w-full max-w-[1100px] flex items-center justify-center">
          <NavArrow direction="prev" onClick={goPrev} />

          {(() => {
            // Photo + frame + overlays rotate as a single
            // composition. Wrapper takes the post-rotation aspect;
            // the rotated container inside is sized so its rotated
            // visual fills the wrapper.
            const haveDims =
              photo.width &&
              photo.height &&
              photo.width > 0 &&
              photo.height > 0;
            const trivialCrop = isTrivialPhotoCrop(photo);
            const r = ((photo.rotation ?? 0) + 360) % 360;
            const isRotated = r === 90 || r === 270;
            const cropW = haveDims
              ? (photo.width as number) * photo.crop_w
              : photo.crop_w;
            const cropH = haveDims
              ? (photo.height as number) * photo.crop_h
              : photo.crop_h;
            const cropRatio = cropH > 0 ? cropW / cropH : 1;
            // Post-rotation dimensions of the visible photo, used
            // for both the aspect-ratio'd wrapper AND for computing
            // the max-height-aware width so the wrapper never
            // stretches beyond what the photo's aspect allows.
            const postW = isRotated ? cropH : cropW;
            const postH = isRotated ? cropW : cropH;
            const aspect = haveDims ? `${postW} / ${postH}` : undefined;
            const rotationTransform = (() => {
              const parts: string[] = [];
              if (photo.rotation) parts.push(`rotate(${photo.rotation}deg)`);
              if (photo.flipped) parts.push("scaleX(-1)");
              return parts.length > 0 ? parts.join(" ") : undefined;
            })();
            const containerStyle: React.CSSProperties = {
              position: "absolute",
              top: "50%",
              left: "50%",
              width: isRotated ? `${cropRatio * 100}%` : "100%",
              height: isRotated ? `${(1 / cropRatio) * 100}%` : "100%",
              transform: `translate(-50%, -50%)${
                rotationTransform ? " " + rotationTransform : ""
              }`,
            };
            return (
              <div
                className={
                  "relative overflow-hidden " +
                  outerRadiusClass +
                  " " +
                  padClass +
                  " " +
                  matBgClass
                }
                style={{
                  aspectRatio: aspect,
                  // Width is constrained by BOTH the flex parent's
                  // 100% AND the largest width that keeps the
                  // aspect-ratio'd height under the viewport cap.
                  // Otherwise width=100% + maxHeight clamp would
                  // silently break the aspect-ratio constraint and
                  // the wrapper would extend wider than the visible
                  // photo, putting OverlayLayer / frame on empty
                  // canvas to the photo's sides. (Lightbox meta
                  // panel + top bar consume ~260px of viewport.)
                  width: haveDims
                    ? `min(100%, calc((100vh - 260px) * ${postW} / ${postH}))`
                    : undefined,
                }}
              >
                <div style={containerStyle}>
                  {/* Photo — for trivial crop, an img fills the
                      rotated container directly. For non-trivial
                      crop the img is absolutely positioned with
                      crop-offset math inside an overflow-hidden
                      sub-wrapper. */}
                  {trivialCrop ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={optimizedSrc(photo.image_url, 1920)}
                      srcSet={optimizedSrcSet(photo.image_url, [828, 1200, 1920, 2048])}
                      sizes="(min-width: 1100px) 1100px, 100vw"
                      alt={photo.caption || ""}
                      style={{ filter: filterCss || undefined }}
                      className="block w-full h-full object-contain rounded-md shadow-soft transition-transform"
                    />
                  ) : (
                    <div className="absolute inset-0 overflow-hidden rounded-md shadow-soft">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={optimizedSrc(photo.image_url, 2048)}
                        srcSet={optimizedSrcSet(photo.image_url, [1200, 1920, 2048, 3840])}
                        sizes={`${Math.round(100 / photo.crop_w)}vw`}
                        alt={photo.caption || ""}
                        style={{
                          position: "absolute",
                          width: `${100 / photo.crop_w}%`,
                          height: "auto",
                          left: `${(-photo.crop_x / photo.crop_w) * 100}%`,
                          top: `${(-photo.crop_y / photo.crop_h) * 100}%`,
                          maxWidth: "none",
                          filter: filterCss || undefined,
                        }}
                        className="block transition-transform"
                      />
                    </div>
                  )}
                  {haveDims && frameClass ? (
                    <span
                      aria-hidden
                      className={
                        "absolute inset-0 pointer-events-none " + frameClass
                      }
                    />
                  ) : null}
                  {/* Per-photo overlays painted at the photo area —
                      inherits the frame inset so stickers stay
                      anchored to the photo when admin solid-frames. */}
                  <OverlayLayerCropped
                    overlays={normalizeOverlays(photo.cover_overlays)}
                    crop={{
                      x: photo.crop_x ?? 0,
                      y: photo.crop_y ?? 0,
                      w: photo.crop_w ?? 1,
                      h: photo.crop_h ?? 1,
                    }}
                    insetClass={frameInsetFor(decor.frame, decor.frameWidth)}
                  />
                </div>
              </div>
            );
          })()}

          <NavArrow direction="next" onClick={goNext} />
        </div>

        <div className="w-full max-w-[680px] rounded-md bg-cream/5 border border-cream/10 px-5 py-4 text-cream">
          <div className="flex items-baseline justify-between gap-4 flex-wrap">
            {/* pr-1 reserves a slim gutter so the script font's
                italic "d" doesn't get visually clipped against the
                neighboring date column. */}
            <p className="font-script text-cream text-2xl leading-tight pr-1">
              {photo.caption || "untitled"}
            </p>
            {dateLabel ? (
              <p className="text-xs text-cream/60 font-semibold whitespace-nowrap">
                {dateLabel}
              </p>
            ) : null}
          </div>
          {photo.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {photo.tags.map((t) => (
                <span
                  key={t}
                  className="text-[11px] text-cream/90 bg-cream/10 border border-cream/20 rounded-pill px-2 py-[2px] font-semibold"
                >
                  {t}
                </span>
              ))}
            </div>
          ) : null}

          <ShareSaveRow photo={photo} />

          {isAdmin && (onEdit || onToggleHidden || onRotateLeft || onRotateRight || onConvertToAstro || onDelete) ? (
            <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-cream/10">
              {onRotateLeft ? (
                <ActionBtn onClick={() => onRotateLeft(photo)} disabled={busy}>
                  ↶ rotate
                </ActionBtn>
              ) : null}
              {onRotateRight ? (
                <ActionBtn onClick={() => onRotateRight(photo)} disabled={busy}>
                  ↷ rotate
                </ActionBtn>
              ) : null}
              {onEdit ? (
                <ActionBtn onClick={() => onEdit(photo)} disabled={busy}>
                  ✎ edit
                </ActionBtn>
              ) : null}
              {onToggleHidden ? (
                <ActionBtn
                  onClick={() => onToggleHidden(photo)}
                  disabled={busy}
                >
                  {photo.hidden ? "○ show" : "◐ hide"}
                </ActionBtn>
              ) : null}
              {onConvertToAstro ? (
                <ActionBtn
                  onClick={() => onConvertToAstro(photo)}
                  disabled={busy}
                >
                  ✦ to astrophotos
                </ActionBtn>
              ) : null}
              {onDelete ? (
                <ActionBtn
                  onClick={() => onDelete(photo)}
                  disabled={busy}
                  danger
                >
                  ✕ delete
                </ActionBtn>
              ) : null}
            </div>
          ) : null}

          {isAdmin ? (
            <div className="mt-3 flex flex-col gap-2">
              <DecorationChipRow
                label="frame"
                options={FRAMES}
                currentId={photo.cover_frame}
                albumValue={album?.cover_frame ?? null}
                disabled={false}
                onPick={(id) =>
                  applyPhotoDecoration(photo.id, { frame: id })
                }
              />
              <DecorationChipRow
                label="filter"
                options={FILTERS}
                currentId={photo.cover_filter}
                albumValue={album?.cover_filter ?? null}
                disabled={false}
                onPick={(id) =>
                  applyPhotoDecoration(photo.id, { filter: id })
                }
              />
              {/* Width override only useful when there's an effective
                  frame on this photo (explicit or inherited). */}
              {(photo.cover_frame === null
                ? album?.cover_frame ?? null
                : photo.cover_frame || null) ? (
                <WidthChipRow
                  currentId={photo.cover_frame_width}
                  albumValue={album?.cover_frame_width ?? null}
                  disabled={false}
                  onPick={(id) =>
                    applyPhotoDecoration(photo.id, { frame_width: id })
                  }
                />
              ) : null}
              {decorError ? (
                <p className="text-[11px] text-pink-200 font-semibold">
                  {decorError}
                </p>
              ) : null}
              {decorPending ? (
                <p className="text-[11px] text-cream/50" role="status">
                  saving…
                </p>
              ) : null}
            </div>
          ) : null}

          <p className="text-[11px] text-cream/50 mt-3">
            {index + 1} of {photos.length} · arrow keys to browse · esc to close
          </p>
        </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// Dark-theme decoration chips for the lightbox meta panel. Same
// click semantics as PhotoEditModal: null = follow album, preset
// id = override; clicking a selected chip clears the override.
function DecorationChipRow({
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
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-[10px] uppercase tracking-wide font-bold text-cream/55 mr-1 w-12 shrink-0">
        {label}
      </span>
      <ChipBtn
        active={currentId === null}
        onClick={() => onPick(null)}
        disabled={disabled}
      >
        {inheritLabel}
      </ChipBtn>
      {/* Explicit "no decoration" override — distinct from "follow
          album" because admin may want to suppress an album-level
          frame/filter on a specific photo. */}
      <ChipBtn
        active={currentId === ""}
        onClick={() => onPick("")}
        disabled={disabled}
      >
        none
      </ChipBtn>
      {options.map((opt) => {
        const selected = currentId === opt.id;
        return (
          <ChipBtn
            key={opt.id}
            active={selected}
            onClick={() => onPick(selected ? null : opt.id)}
            disabled={disabled}
          >
            {opt.label}
          </ChipBtn>
        );
      })}
    </div>
  );
}

// Width override for the lightbox meta panel — only meaningful when
// the photo has an effective frame. NULL = follow album's width.
function WidthChipRow({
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
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-[10px] uppercase tracking-wide font-bold text-cream/55 mr-1 w-12 shrink-0">
        width
      </span>
      <ChipBtn
        active={currentId === null}
        onClick={() => onPick(null)}
        disabled={disabled}
      >
        {inheritLabel}
      </ChipBtn>
      {FRAME_SIZES.map((s) => {
        const selected = currentId === s.id;
        return (
          <ChipBtn
            key={s.id}
            active={selected}
            onClick={() => onPick(selected ? null : s.id)}
            disabled={disabled}
          >
            {s.label}
          </ChipBtn>
        );
      })}
    </div>
  );
}

function ChipBtn({
  children,
  active,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        "rounded-pill px-2.5 py-1 text-[11px] font-semibold border transition disabled:opacity-50 " +
        (active
          ? "bg-pink-300 text-white border-pink-300"
          : "bg-cream/10 text-cream border-cream/20 hover:bg-cream/20")
      }
    >
      {children}
    </button>
  );
}

// Visitor-facing save + share. Save goes through Supabase Storage's
// `?download=<name>` param, which serves the object with
// Content-Disposition: attachment — the HTML `download` attribute alone
// is ignored for cross-origin URLs. Share uses the Web Share sheet when
// the browser has one (phones), else copies a deep link that reopens
// this exact photo in the lightbox (`/photos?photo=<id>`).
function photoFileName(photo: Photo): string {
  const base =
    (photo.caption || "photo")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "photo";
  const ext =
    photo.image_url.split("?")[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? "jpg";
  return `${base}.${ext.toLowerCase()}`;
}

function downloadUrlFor(photo: Photo): string {
  const sep = photo.image_url.includes("?") ? "&" : "?";
  return `${photo.image_url}${sep}download=${encodeURIComponent(
    photoFileName(photo)
  )}`;
}

function ShareSaveRow({ photo }: { photo: Photo }) {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 2200);
    return () => clearTimeout(t);
  }, [note]);
  // Reset any lingering note when browsing to another photo.
  useEffect(() => setNote(null), [photo.id]);

  async function share() {
    const url = `${window.location.origin}${window.location.pathname}?photo=${encodeURIComponent(photo.id)}`;
    const title = photo.caption || "a photo from my world";
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        // AbortError = user dismissed the sheet; nothing to report.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setNote("link copied ✦");
    } catch {
      setNote("couldn’t copy — " + url);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 mt-4">
      <a
        href={downloadUrlFor(photo)}
        download={photoFileName(photo)}
        className="rounded-pill px-3 py-1.5 text-xs font-semibold border transition-colors bg-cream/10 text-cream border-cream/20 hover:bg-cream/20"
      >
        ↓ save
      </a>
      <ActionBtn onClick={share}>❤ share</ActionBtn>
      {note ? (
        <span className="text-[11px] text-cream/70 font-semibold" role="status">
          {note}
        </span>
      ) : null}
    </div>
  );
}

function ActionBtn({
  children,
  onClick,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        "rounded-pill px-3 py-1.5 text-xs font-semibold border transition-colors disabled:opacity-50 disabled:cursor-wait " +
        (danger
          ? "bg-cream/5 text-pink-200 border-pink-400/40 hover:bg-pink-400/15"
          : "bg-cream/10 text-cream border-cream/20 hover:bg-cream/20")
      }
    >
      {children}
    </button>
  );
}

// Big, soft prev/next button for the lightbox. SVG chevron (not the
// thin "‹/›" text glyphs, which render inconsistently across mobile
// fonts), backdrop-blurred dark fill so it reads on any photo, and a
// 44–48px hit area that feels right under a fingertip.
function NavArrow({
  direction,
  onClick,
}: {
  direction: "prev" | "next";
  onClick: () => void;
}) {
  const isPrev = direction === "prev";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isPrev ? "previous" : "next"}
      className={
        "absolute top-1/2 -translate-y-1/2 z-10 " +
        "w-11 h-11 sm:w-12 sm:h-12 rounded-full " +
        "bg-skynavy-900/55 hover:bg-skynavy-900/80 active:bg-skynavy-900/90 " +
        "text-cream border border-cream/30 hover:border-cream/55 " +
        "shadow-[0_4px_14px_rgba(0,0,0,0.35)] backdrop-blur-sm " +
        "flex items-center justify-center transition " +
        (isPrev ? "left-2 sm:left-3" : "right-2 sm:right-3")
      }
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-5 h-5 sm:w-[22px] sm:h-[22px]"
        aria-hidden
      >
        {isPrev ? (
          <polyline points="15 5 8 12 15 19" />
        ) : (
          <polyline points="9 5 16 12 9 19" />
        )}
      </svg>
    </button>
  );
}
