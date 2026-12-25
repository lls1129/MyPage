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

import type { Album } from "@/lib/supabase/albums";
import {
  FILTERS,
  FRAMES,
  FRAME_SIZES,
  frameInsetFor,
  frameMatBgFor,
  frameOuterRadiusFor,
  frameOverlayFor,
  framePadFor,
  resolveDecoration,
} from "../components/cover-decorations";
import { applyQuickEdit } from "@/lib/compose/jobs";
import { useRouter } from "next/navigation";
import { finishedOf } from "@/lib/compose/finished";
import { toggleFavorite, useFavorites } from "@/lib/favorites";
import { photoDateLabel } from "@/lib/photo-date";
import { lockBodyScroll } from "@/lib/scroll-lock";
import { darkBars } from "@/lib/theme-client";
import type { PhotoVersion } from "@/lib/versions";
import { VersionStrip } from "../components/VersionStrip";
import { useSwipe } from "./useSwipe";
import { VideoView } from "./VideoView";

const SLIDE_MS = 4500;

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
  onCopy,
  onConvertToAstro,
  onDelete,
  busy,
  paused = false,
  versions,
  onOpenVersion,
  albumLink,
  autoPlay = false,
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
  onCopy?: (photo: Photo) => void;
  onConvertToAstro?: (photo: Photo) => void;
  onDelete?: (photo: Photo) => void;
  busy?: boolean;
  /** An editor is open on top: leave the keyboard to it and hold still. */
  paused?: boolean;
  /** Photos with more than one version, by original file. */
  versions?: Record<string, PhotoVersion[]>;
  onOpenVersion?: (id: string) => void;
  albumLink?: { href: string; label: string };
  /** Start the slideshow as soon as the viewer opens. */
  autoPlay?: boolean;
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
        const res = await applyQuickEdit("photo", photoId, patch);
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

  const several = photos.length > 1;
  const picture = useRef<HTMLDivElement>(null);
  const swipe = useSwipe(picture, several ? (step) => (step === 1 ? goNext() : goPrev()) : null);

  // Slideshow: advance every SLIDE_MS while playing. Any manual
  // navigation restarts the countdown (the effect re-runs on index).
  const [playing, setPlaying] = useState(autoPlay);
  useEffect(() => {
    // (A video goes on when it has ended.)
    if (!playing || paused || !several || photo?.video_url) return;
    const t = window.setTimeout(goNext, SLIDE_MS);
    return () => window.clearTimeout(t);
  }, [playing, paused, index, several, goNext, photo?.video_url]);
  // Warm the next picture so the slide change doesn't flash.
  useEffect(() => {
    const next = photos[(index + 1) % photos.length];
    const pic = next ? finishedOf(next) : null;
    if (pic) {
      const img = new Image();
      img.src = optimizedSrc(pic.src, 1920);
    }
  }, [index, photos]);

  useEffect(() => {
    if (paused) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      // What has the focus uses these keys itself.
      else if (e.target instanceof HTMLVideoElement || (e.key === " " && e.target instanceof Element && e.target.closest("button, a, input, textarea"))) return;
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === "ArrowRight") goNext();
      else if (e.key === " ") {
        e.preventDefault();
        const film = document.querySelector<HTMLVideoElement>("video[data-film]");
        if (!film || playing) setPlaying((p) => !p);
        else if (film.paused) film.play().catch(() => {});
        else film.pause();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, goPrev, goNext, paused, playing]);
  // Shared, counted lock: the editor on top takes its own.
  useEffect(() => lockBodyScroll(), []);
  useEffect(() => darkBars(), []);

  if (!photo || !mounted) return null;

  const album = photo.album_id ? albumMap.get(photo.album_id) ?? null : null;
  const decor = resolveDecoration(photo, album);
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

  const dateLabel = photoDateLabel(photo.taken_at ?? photo.created_at);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={photo.caption || "photo"}
      // (An iPhone gives the strips behind its clock and Safari's buttons the
      // colour of what fills the screen, unless that is blurred glass.)
      className="theme-keep fixed inset-0 z-[100] bg-skynavy-900 flex flex-col"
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
          {several ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPlaying((p) => !p);
              }}
              aria-pressed={playing}
              title={playing ? "pause slideshow (space)" : "play slideshow (space)"}
              className="relative overflow-hidden rounded-pill px-3 py-2 text-sm font-semibold bg-cream/10 text-cream border border-cream/20 hover:bg-cream/20"
            >
              {playing ? "❚❚ pause" : "▶ slideshow"}
              {playing && !photo.video_url ? (
                <span
                  key={index}
                  aria-hidden
                  className="slide-progress absolute left-0 bottom-0 h-[2px] bg-pink-200"
                  style={{ animationDuration: `${SLIDE_MS}ms` }}
                />
              ) : null}
            </button>
          ) : null}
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
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-h-full flex flex-col items-center justify-center px-4 pb-6 gap-4" {...swipe}>
        <div className="relative w-full max-w-[1100px] flex items-center justify-center">
          {several ? <NavArrow direction="prev" onClick={goPrev} /> : null}

          {(() => {
            // The finished picture already contains crop / rotation /
            // flip / filter / overlays — the lightbox just shows it,
            // inside its (CSS) frame, sized to fit the viewport.
            // (A video is shown whole; the finished picture is its cover.)
            const cover = finishedOf(photo);
            if (!cover) return null;
            const pic = photo.video_url ? { ...cover, w: photo.width, h: photo.height } : cover;
            const haveDims = !!(pic.w && pic.h);
            return (
              <div
                ref={picture}
                className={
                  "relative overflow-hidden rounded-md shadow-soft " +
                  outerRadiusClass +
                  " " +
                  padClass +
                  " " +
                  matBgClass
                }
                style={{
                  aspectRatio: haveDims ? `${pic.w} / ${pic.h}` : undefined,
                  // Fit both the width and the viewport height (the meta
                  // panel + top bar take ~280px). svh: what is left on a
                  // phone while the browser shows its own bars.
                  width: haveDims
                    ? `min(100%, calc((100svh - 280px) * ${pic.w} / ${pic.h}))`
                    : undefined,
                }}
              >
                {photo.video_url ? (
                  <VideoView key={photo.id} src={photo.video_url} cover={optimizedSrc(pic.src, 1920)} label={photo.caption || "video"} inSlideshow={playing && !paused} onEnded={goNext} />
                ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={photo.id}
                  src={optimizedSrc(pic.src, 1920)}
                  srcSet={optimizedSrcSet(pic.src, [828, 1200, 1920, 2048, 3840])}
                  sizes="(min-width: 1100px) 1100px, 100vw"
                  alt={photo.caption || ""}
                  width={pic.w ?? undefined}
                  height={pic.h ?? undefined}
                  className={
                    "block w-full h-full object-contain " +
                    (playing ? "slide-in " : "") +
                    (isSolidFrame && outerRadiusClass ? "rounded-[inherit]" : "")
                  }
                  style={haveDims ? undefined : { maxHeight: "calc(100svh - 280px)" }}
                />
                )}
                {frameClass ? (
                  <span aria-hidden className={"absolute inset-0 pointer-events-none " + frameClass} />
                ) : null}
              </div>
            );
          })()}

          {several ? <NavArrow direction="next" onClick={goNext} /> : null}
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

          <VersionStrip
            versions={versions?.[photo.image_url]}
            currentId={photo.id}
            onOpen={onOpenVersion}
            dark
          />

          <ShareSaveRow photo={photo} />

          {isAdmin && (onEdit || onToggleHidden || onRotateLeft || onRotateRight || onCopy || onConvertToAstro || onDelete) ? (
            <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-cream/10">
              {onRotateLeft && !photo.video_url ? (
                <ActionBtn onClick={() => onRotateLeft(photo)} disabled={busy}>
                  ↶ rotate
                </ActionBtn>
              ) : null}
              {onRotateRight && !photo.video_url ? (
                <ActionBtn onClick={() => onRotateRight(photo)} disabled={busy}>
                  ↷ rotate
                </ActionBtn>
              ) : null}
              {onEdit ? (
                <ActionBtn onClick={() => onEdit(photo)} disabled={busy}>
                  ✎ edit
                </ActionBtn>
              ) : null}
              {onCopy ? (
                <ActionBtn onClick={() => onCopy(photo)} disabled={busy}>
                  ⧉ make a copy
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
              {onConvertToAstro && !photo.video_url ? (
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
            {index + 1} of {photos.length}
            <span className="pointer-coarse:hidden">{several ? " · arrow keys to browse" : ""} · esc to close</span>
            {several ? <span className="hidden pointer-coarse:inline"> · swipe to browse</span> : null}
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
    (photo.caption || (photo.video_url ? "video" : "photo"))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "photo";
  const ext =
    pictureUrl(photo).split("?")[0].match(/\.([a-z0-9]{2,5})$/i)?.[1] ?? "jpg";
  return `${base}.${ext.toLowerCase()}`;
}

// Visitors save what they see: the finished picture (edits included), or
// the video.
function pictureUrl(photo: Photo): string {
  return photo.video_url || photo.rendered_url || photo.image_url;
}

function downloadUrlFor(photo: Photo): string {
  const url = pictureUrl(photo);
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}download=${encodeURIComponent(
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
    // Only the photo pages open ?photo=<id>; from anywhere else (the
    // explorer, the what's-new tour) link to /photos, which follows the
    // photo into its album.
    const here = window.location.pathname;
    const base = here === "/photos" || here.startsWith("/photos/album/") ? here : "/photos";
    const url = `${window.location.origin}${base}?photo=${encodeURIComponent(photo.id)}`;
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
      <FavButton id={photo.id} onNote={setNote} />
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

// ♡ keep this photo in the visitor's favourites (this browser only).
function FavButton({ id, onNote }: { id: string; onNote: (s: string) => void }) {
  const favs = useFavorites();
  const on = favs.includes(id);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onNote(toggleFavorite(id) ? "added to your favourites ♡" : "removed from favourites")}
      title={on ? "remove from favourites" : "add to favourites (saved in this browser)"}
      className={
        "rounded-pill px-3 py-1.5 text-xs font-semibold border transition-colors " +
        (on ? "bg-pink-400 text-white border-pink-400" : "bg-cream/10 text-cream border-cream/20 hover:bg-cream/20")
      }
    >
      {on ? "♥ favourite" : "♡ favourite"}
    </button>
  );
}
