"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { PlaySign } from "../components/PlaySign";

/** A video in the viewer or in a post. Nothing of it is fetched before someone
 *  plays it. In a slideshow it plays by itself, without sound, and then goes on. */
export function VideoView({
  src,
  cover,
  label,
  seconds,
  inSlideshow = false,
  onEnded,
}: {
  src: string;
  cover?: string;
  label: string;
  /** Said on the picture until it plays. */
  seconds?: number;
  inSlideshow?: boolean;
  onEnded?: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [begun, setBegun] = useState(false);
  const [failed, setFailed] = useState(false);
  const next = useEffectEvent(() => onEnded?.());

  useEffect(() => {
    const el = video.current;
    if (!inSlideshow || !el) return;
    el.muted = true;
    let over = false;
    let late = 0;
    // When it can't be played, the slideshow goes on after a moment. (Being
    // stopped while it still loads looks the same from here.)
    el.play().catch(() => {
      if (!over) late = window.setTimeout(next, 4000);
    });
    return () => {
      over = true;
      window.clearTimeout(late);
      el.pause();
      el.muted = false;
    };
  }, [inSlideshow]);

  return (
    <>
      <video
        ref={video}
        data-film
        src={src}
        poster={cover}
        aria-label={label}
        controls={begun}
        playsInline
        preload="none"
        onPlay={(e) => {
          setBegun(true);
          // One at a time, when a post has several.
          for (const other of document.querySelectorAll<HTMLVideoElement>("video[data-film]")) if (other !== e.currentTarget) other.pause();
        }}
        onError={() => setFailed(true)}
        onEnded={() => inSlideshow && onEnded?.()}
        className="block h-full w-full rounded-[inherit] bg-black object-contain"
      />
      {begun || failed ? null : (
        <button
          type="button"
          aria-label="play the video"
          onClick={() => video.current?.play().catch(() => {})}
          className="group absolute inset-0 flex items-center justify-center"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-cream/80 bg-skynavy-900/55 text-cream shadow-[0_6px_24px_rgba(0,0,0,0.4)] backdrop-blur-sm transition-transform group-hover:scale-110 sm:h-20 sm:w-20">
            <svg aria-hidden viewBox="0 0 24 24" className="ml-1 h-7 w-7 sm:h-9 sm:w-9">
              <path d="M6 4.6v14.8a1.2 1.2 0 0 0 1.8 1l12-7.4a1.2 1.2 0 0 0 0-2l-12-7.4A1.2 1.2 0 0 0 6 4.6Z" fill="currentColor" />
            </svg>
          </span>
        </button>
      )}
      {begun || !seconds ? null : <PlaySign photo={{ video_url: src, video_seconds: seconds }} />}
      {failed ? (
        <span role="alert" className="absolute inset-x-0 bottom-0 bg-skynavy-900/80 px-4 py-3 text-center text-sm font-semibold text-cream">
          this video can’t be played right now.
        </span>
      ) : null}
    </>
  );
}
