"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { optimizedSrc } from "@/lib/image-url";
import { matcher } from "@/lib/match";
import { lockBodyScroll } from "@/lib/scroll-lock";
import { PlaySign } from "./PlaySign";

export type Pickable = {
  id: string;
  /** The picture as it looks on the site. */
  src: string;
  name: string;
  /** More words to find it by: tags, album. */
  about: string;
  /** For a video: the film, and the picture as it was taken from it. */
  film?: { url: string; seconds: number | null; still: string; width: number; height: number };
};
export type PickList =
  | { ok: true; photos: Pickable[]; /** What isn't in it: "2 hidden". */ leftOut?: string }
  | { ok: false; error: string };

/** A window to choose photos that are already on the site. */
export function PhotoPicker({
  title,
  action,
  load,
  initialSelected = [],
  onClose,
  onSave,
}: {
  title: string;
  /** What the button says for this many photos. */
  action: (count: number) => string;
  /** Asked once, when the window opens. */
  load: () => Promise<PickList>;
  initialSelected?: string[];
  onClose: () => void;
  /** The chosen ones, in the order they were tapped. */
  onSave: (ids: string[], photos: Pickable[]) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [mounted, setMounted] = useState(false);
  const [photos, setPhotos] = useState<Pickable[] | null>(null);
  const [leftOut, setLeftOut] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set(initialSelected));
  const [question, setQuestion] = useState("");
  const [saving, setSaving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => setMounted(true), []);
  useEffect(() => lockBodyScroll(), []);
  useEffect(() => {
    if (!mounted) return;
    const before = document.activeElement as HTMLElement | null;
    // With a finger only to the window itself: a phone's keyboard would cover
    // half of the photos. But never leave it in the text behind the window.
    (window.matchMedia("(hover: hover)").matches ? search : box).current?.focus();
    return () => before?.focus({ preventScroll: true });
  }, [mounted]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    load()
      .catch((): PickList => ({ ok: false, error: "couldn’t reach the server." }))
      .then((result) => {
        if (cancelled) return;
        if (!result.ok) setError(result.error);
        else setLeftOut(result.leftOut ?? "");
        setPhotos(result.ok ? result.photos : []);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    const ids = Array.from(selected);
    const chosen = ids.map((id) => photos?.find((p) => p.id === id)).filter((p): p is Pickable => Boolean(p));
    const result = await onSave(ids, chosen);
    setSaving(false);
    if (!result.ok) {
      setError(result.error ?? "Save failed.");
      return;
    }
    onClose();
  }

  if (!mounted) return null;

  const matches = matcher(question);
  const shown = question.trim() ? photos?.filter((p) => matches(p.name, p.about)) : photos;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] bg-skynavy-900/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid="photo-picker"
        className="outline-none! w-full max-w-[760px] max-h-[85vh] flex flex-col rounded-lg bg-white border border-pink-100 shadow-soft"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-5 py-4 border-b border-pink-100">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <p className="label text-lavender-600">{title}</p>
              <p className="text-xs text-ink/70 mt-0.5" role="status">
                tap to choose · {selected.size} selected
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="close"
              className="text-pink-600 text-sm font-semibold hover:text-pink-800"
            >
              ✕
            </button>
          </div>
          <input
            ref={search}
            type="search"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            aria-label="find a photo"
            placeholder="find by caption, tag or album…"
            className="mt-3 w-full bg-pink-50 border border-pink-100 rounded-pill px-3.5 py-1.5 text-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-300"
          />
        </header>

        <div className="overflow-auto p-4 sm:p-5 flex-1 min-h-0">
          {!shown ? (
            <p className="text-sm text-lavender-600 text-center">loading…</p>
          ) : shown.length === 0 ? (
            <p className="text-sm text-lavender-600 text-center">
              {photos?.length ? `nothing matches “${question.trim()}”` : "no photos yet. upload some from /admin."}
            </p>
          ) : (
            <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 sm:gap-3">
              {shown.map((p) => {
                const on = selected.has(p.id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => toggle(p.id)}
                      aria-pressed={on}
                      aria-label={p.name || p.about || "photo"}
                      title={p.name || p.about}
                      data-pick={p.id}
                      className={
                        "block relative w-full aspect-square overflow-hidden rounded-md border-2 transition-colors " +
                        (on
                          ? "border-pink-400 ring-2 ring-pink-200"
                          : "border-pink-100 hover:border-pink-200")
                      }
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={optimizedSrc(p.src, 256)} alt="" loading="lazy" className="w-full h-full object-cover" />
                      <PlaySign photo={{ video_url: p.film?.url, video_seconds: p.film?.seconds }} small />
                      <span
                        aria-hidden
                        className={
                          "absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border " +
                          (on
                            ? "bg-pink-200 text-white border-pink-400"
                            : "bg-cream/85 text-pink-400 border-pink-100")
                        }
                      >
                        {on ? "✓" : ""}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {leftOut ? <p className="mt-4 text-[11px] text-ink/60 text-center">not in this list: {leftOut}</p> : null}
        </div>

        {error ? (
          <p role="alert" className="px-5 pb-2 text-xs text-pink-600 font-semibold">
            {error}
          </p>
        ) : null}

        <footer className="flex items-center justify-end gap-2 px-5 py-3 border-t border-pink-100">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="lift rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || (!selected.size && !initialSelected.length)}
            className="lift rounded-pill bg-pink-200 text-white border border-pink-200 shadow-soft hover:border-pink-400 px-4 py-2 text-sm font-semibold disabled:opacity-60"
          >
            {saving ? "saving…" : action(selected.size)}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}
