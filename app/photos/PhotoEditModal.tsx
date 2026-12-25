"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import type { Photo } from "@/lib/supabase/photos";
import type { Album } from "@/lib/supabase/albums";
import { updatePhotoMeta } from "./admin-actions";
import { Composer } from "../components/composer/LazyComposer";
import { DateField } from "../components/DateField";
import { photoEditsFromRow } from "@/lib/compose/spec";
import { refreshFinishedPicture } from "@/lib/compose/jobs";
import { lockBodyScroll } from "@/lib/scroll-lock";

export function PhotoEditModal({
  photo,
  albums,
  onClose,
}: {
  photo: Photo;
  albums: Album[];
  onClose: () => void;
}) {
  const router = useRouter();
  // Unsaved picture edits survive an accidental backdrop click / Esc.
  const [pictureDirty, setPictureDirty] = useState(false);
  const savePicture = useRef<(() => Promise<boolean>) | null>(null);
  const rawClose = onClose;
  const close = useCallback(() => {
    if (pictureDirty && !confirm("Discard your unsaved picture edits?")) return;
    rawClose();
  }, [pictureDirty, rawClose]);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);
  useEffect(() => lockBodyScroll(), []);

  if (!mounted) return null;

  return createPortal(
    // Outer layer owns the backdrop + scroll. When the expanded
    // overlay editor makes the card taller than the viewport, the
    // whole layer scrolls (min-h-full + items-center keeps it
    // centered while short) instead of clipping the card's top and
    // bottom off-screen with no way to reach them.
    <div
      className="fixed inset-0 z-[110] bg-skynavy-900/85 backdrop-blur-sm overflow-y-auto"
      onClick={close}
    >
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          className="w-full max-w-[640px] rounded-lg bg-white border border-pink-100 shadow-soft p-6"
          onClick={(e) => e.stopPropagation()}
        >
        <div className="flex items-baseline justify-between gap-3">
          <p className="label text-lavender-600">{photo.video_url ? "edit video" : "edit photo"}</p>
          <button
            type="button"
            onClick={close}
            aria-label="close"
            className="text-pink-600 text-sm font-semibold hover:text-pink-800"
          >
            ✕
          </button>
        </div>

        <form
          action={async (formData) => {
            setError(null);
            if (savePicture.current && !(await savePicture.current())) {
              setError("couldn’t save the picture edits.");
              return;
            }
            const result = await updatePhotoMeta(formData);
            if (!result.ok) {
              setError(result.error ?? "Update failed.");
              return;
            }
            // Moving to another album can change the inherited filter.
            await refreshFinishedPicture("photo", photo.id);
            router.refresh();
            rawClose();
          }}
          className="flex flex-col gap-4 mt-4"
        >
          <input type="hidden" name="id" value={photo.id} />

          <div className="flex flex-col gap-2">
            <label htmlFor="caption" className="label text-pink-600">
              caption
            </label>
            <input
              id="caption"
              name="caption"
              type="text"
              maxLength={240}
              defaultValue={photo.caption}
              placeholder="a sentence or two…"
              className="bg-pink-50 border border-pink-100 rounded-sm px-3 py-2 text-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-200"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="tags" className="label text-pink-600">
              tags
            </label>
            <input
              id="tags"
              name="tags"
              type="text"
              defaultValue={photo.tags.join(", ")}
              placeholder="travel, nature"
              className="bg-pink-50 border border-pink-100 rounded-sm px-3 py-2 text-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-200"
            />
            <p className="text-[11px] text-lavender-600">comma-separated.</p>
          </div>

          <DateField takenAt={photo.taken_at} />

          <div className="flex flex-col gap-2">
            <label htmlFor="album_id" className="label text-pink-600">
              album
            </label>
            <select
              id="album_id"
              name="album_id"
              defaultValue={photo.album_id ?? ""}
              className="bg-pink-50 border border-pink-100 rounded-sm px-3 py-2 text-sm text-ink focus:outline-none focus:border-pink-200"
            >
              <option value="">— uncategorized —</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            {albums.length === 0 ? (
              <p className="text-[11px] text-lavender-600">
                no albums yet. create one on the /photos page first.
              </p>
            ) : null}
          </div>

          {photo.video_url ? <p className="text-xs text-ink/75">what you change here is the picture in the album. the video itself stays as it is.</p> : null}
          <Composer
            target={{
              kind: "photo",
              id: photo.id,
              imageUrl: photo.image_url,
              width: photo.width,
              height: photo.height,
              initial: photoEditsFromRow(photo as unknown as Record<string, unknown>),
              album: albums.find((a) => a.id === photo.album_id) ?? null,
            }}
            onDirtyChange={setPictureDirty}
            saveRef={savePicture}
          />

          {error ? (
            <p className="text-xs text-pink-600 font-semibold">{error}</p>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={close}
              className="lift rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-4 py-2 text-sm font-semibold"
            >
              cancel
            </button>
            <SaveButton />
          </div>
        </form>
        </div>
      </div>
    </div>,
    document.body
  );
}

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="lift rounded-pill bg-pink-200 text-white border border-pink-200 shadow-soft hover:border-pink-400 px-4 py-2 text-sm font-semibold disabled:opacity-60 disabled:cursor-wait"
    >
      {pending ? "saving…" : "save"}
    </button>
  );
}
