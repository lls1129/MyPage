"use client";

// Live "try it" pieces for the temporary what's-new tour (page.tsx).
// Each one drives the real feature, not a mock-up.

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Photo } from "@/lib/supabase/photos";
import type { Album } from "@/lib/supabase/albums";
import { Lightbox } from "@/app/photos/Lightbox";
import { Composer } from "@/app/components/composer/LazyComposer";
import { finishedOf } from "@/lib/compose/finished";
import { photoEditsFromRow } from "@/lib/compose/spec";
import { useFavorites } from "@/lib/favorites";
import { askForMusic } from "@/lib/music";
import { optimizedSrc } from "@/lib/image-url";
import { Icon } from "../components/Icon";

const PRIMARY =
  "lift inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-sm font-semibold bg-pink-200 text-white shadow-soft hover:bg-pink-400 disabled:opacity-60";
const SECONDARY =
  "lift inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-sm font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200";

/** A few photos that open the real viewer; one button starts it as a
 *  slideshow. Favourites made in the viewer show up in the count. */
export function PhotoDemo({ photos, albums }: { photos: Photo[]; albums: Album[] }) {
  const [open, setOpen] = useState<{ index: number; auto: boolean } | null>(null);
  const favs = useFavorites();

  if (photos.length === 0) {
    return <p className="text-sm text-ink/60">no photos to show yet.</p>;
  }
  return (
    <>
      <ul className="grid grid-cols-4 sm:grid-cols-8 gap-2" data-testid="tour-photos">
        {photos.map((p, i) => {
          const pic = finishedOf(p);
          if (!pic) return null;
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setOpen({ index: i, auto: false })}
                aria-label={p.caption ? `open “${p.caption}”` : "open photo"}
                className="lift block w-full aspect-square overflow-hidden rounded-md border border-pink-100 bg-pink-50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={optimizedSrc(pic.src, 256)} alt="" loading="lazy" className="w-full h-full object-cover" />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen({ index: 0, auto: true })}
          className={PRIMARY}
          data-testid="tour-slideshow"
        >
          ▶ play a slideshow
        </button>
        {/* Plain <a>: /photos/random is a redirect, not a page. */}
        <a href="/photos/random" className={SECONDARY}>
          <Icon name="dice" /> surprise me
        </a>
        <Link href="/photos/favorites" className={SECONDARY} data-testid="tour-favs">
          <span aria-hidden>♡</span> my favourites · {favs.length}
        </Link>
      </div>
      {open ? (
        <Lightbox
          photos={photos}
          albums={albums}
          index={open.index}
          autoPlay={open.auto}
          onClose={() => setOpen(null)}
          onChange={(i) => setOpen((o) => (o ? { ...o, index: i } : o))}
        />
      ) : null}
    </>
  );
}

/** Opens the player in the corner. */
export const PlayMusic = () => (
  <button type="button" onClick={() => askForMusic()} className={SECONDARY}>
    <Icon name="note" className="text-pink-400" /> open the player
  </button>
);

/** Opens the ⌘K palette (it listens for this event); the chips open it
 *  with something already typed. */
export function QuickJump() {
  const open = (query = "") => window.dispatchEvent(new CustomEvent("mw-open-palette", { detail: query }));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => open()} className={PRIMARY} data-testid="tour-palette">
        open quick jump
      </button>
      <span className="text-xs text-ink/60 ml-1">or try typing</span>
      {["midnight", "snow", "favourite", "surprise", "meals"].map((word) => (
        <button
          key={word}
          type="button"
          onClick={() => open(word)}
          className="rounded-pill px-3 py-1 text-xs font-semibold bg-lavender-50 text-lavender-800 border border-lavender-100 hover:border-lavender-200"
        >
          {word}
        </button>
      ))}
    </div>
  );
}

/** Admin: the real photo editor on a real photo, in sandbox mode —
 *  every tool works, nothing can be saved. Opened on request because the
 *  canvas captures touch (it would get in the way of scrolling). */
export function EditorSandbox({ photo, albums }: { photo: Photo; albums: Album[] }) {
  const [open, setOpen] = useState(false);
  const target = useMemo(
    () => ({
      kind: "photo" as const,
      id: photo.id,
      imageUrl: photo.image_url,
      initial: photoEditsFromRow(photo as unknown as Record<string, unknown>),
      album: albums.find((a) => a.id === photo.album_id) ?? null,
    }),
    [photo, albums]
  );
  if (!open) {
    return (
      <div>
        <button type="button" onClick={() => setOpen(true)} className={PRIMARY} data-testid="tour-sandbox-open">
          ✎ open the editor sandbox
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3" data-testid="tour-sandbox">
      <div className="max-w-[640px]">
        <Composer target={target} sandbox />
      </div>
      <div>
        <button type="button" onClick={() => setOpen(false)} className={SECONDARY}>
          close the sandbox
        </button>
      </div>
    </div>
  );
}
