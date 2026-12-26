"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ClipEditor } from "@/app/admin/photos/upload/ClipEditor";
import { lockBodyScroll } from "@/lib/scroll-lock";
import { MAX_SECONDS, type Clip } from "@/lib/video";

/** Before a video goes into a post: which part of it, which picture is shown
 *  until it plays, and the words under it. */
export function PostVideoDialog({ file, onClose, onDone }: { file: File; onClose: () => void; onDone: (clip: Clip, words: string) => void }) {
  const [clip, setClip] = useState<Clip>();
  const [words, setWords] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => lockBodyScroll(), []);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => before?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tooLong = !!clip && clip.end - clip.start > MAX_SECONDS + 0.05;
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-skynavy-900/85 p-4 backdrop-blur-sm">
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="a video for your post"
        data-testid="post-video"
        className="flex max-h-[88svh] w-full max-w-[600px] flex-col rounded-lg border border-pink-100 bg-white shadow-soft outline-none!"
      >
        <header className="flex items-baseline justify-between gap-3 border-b border-pink-100 px-5 py-4">
          <p className="label text-lavender-600">a video for your post</p>
          <button type="button" onClick={onClose} aria-label="close" className="text-sm font-semibold text-pink-600 hover:text-pink-800">
            ✕
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4 sm:p-5">
          <ClipEditor file={file} clip={clip} onChange={setClip} still="the picture before it plays" />
          <label className="flex flex-col gap-1.5">
            <span className="label text-pink-600">words under it</span>
            <input
              value={words}
              maxLength={200}
              onChange={(e) => setWords(e.target.value)}
              placeholder="you can leave this empty"
              className="w-full rounded-sm border border-pink-100 bg-white px-3 py-2 text-sm text-ink placeholder:text-pink-400 focus:border-pink-300 focus:outline-none"
            />
          </label>
          <p className="text-[11px] text-lavender-600">where and when it was filmed isn’t published. getting it ready takes about as long as it plays; you can go on writing.</p>
        </div>
        <footer className="flex items-center justify-end gap-2 border-t border-pink-100 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="lift rounded-pill border border-pink-100 bg-white px-4 py-2 text-sm font-semibold text-pink-800 hover:border-pink-200"
          >
            cancel
          </button>
          <button
            type="button"
            disabled={!clip || tooLong}
            onClick={() => onDone(clip!, words)}
            className="lift rounded-pill border border-pink-200 bg-pink-200 px-4 py-2 text-sm font-semibold text-white shadow-soft hover:border-pink-400 disabled:opacity-60"
          >
            put it into the post
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
}
