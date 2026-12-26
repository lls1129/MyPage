"use client";

// The button in the lower left corner. It lives in the root layout, which
// stays when somebody goes to another page, and so does the music. The player
// itself is only fetched when somebody wants it.

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../Icon";
import { useStepAside } from "../ui/useStepAside";
import { MUSIC_EVENT, type Song } from "@/lib/music";

const Player = dynamic(() => import("./Player"), { ssr: false });

export function MusicCorner({ songs, tunes }: { songs: Song[]; tunes: boolean }) {
  const [open, setOpen] = useState(false);
  /** Once it's there it stays: closing it doesn't stop the music. */
  const [here, setHere] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [wanted, setWanted] = useState<{ id: string | null } | null>(null);
  const corner = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const aside = useStepAside();

  useEffect(() => {
    const ask = (e: Event) => {
      setHere(true);
      setOpen(true);
      setWanted({ id: (e as CustomEvent<string | null>).detail });
    };
    window.addEventListener(MUSIC_EVENT, ask);
    return () => window.removeEventListener(MUSIC_EVENT, ask);
  }, []);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => corner.current?.contains(e.target as Node) || setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("[role=dialog]")) return;
      setOpen(false);
      if (corner.current?.contains(document.activeElement)) button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div ref={corner} data-testid="music" data-playing={playing || undefined} data-aside={(aside && !open && !playing) || undefined} className={`music-corner step-aside fixed left-4 z-[70] sm:left-6 ${playing ? "" : "max-xl:in-[body:has([data-bar])]:hidden"}`}>
      {here ? <Player songs={songs} tunes={tunes} open={open} wanted={wanted} onPlaying={setPlaying} /> : null}
      <button
        ref={button}
        type="button"
        aria-label={playing ? "music, playing" : "music"}
        title="music"
        aria-expanded={open}
        onPointerEnter={() => void import("./Player")}
        onClick={() => {
          setHere(true);
          setOpen(!open);
        }}
        className="lift relative flex h-11 w-11 items-center justify-center rounded-full border border-pink-100 bg-white text-lg text-pink-800 shadow-soft hover:border-pink-200"
      >
        {playing ? <Disc className="record h-9 w-9" /> : <Icon name="note" />}
      </button>
    </div>
  );
}

/** A small record in the colours of the theme. */
export const Disc = ({ className }: { className: string }) => (
  <svg viewBox="-20 -20 40 40" aria-hidden className={className} fill="none">
    <circle r="19" fill="var(--color-pink-400)" />
    <circle r="15.5" stroke="var(--color-pink-200)" strokeOpacity=".7" />
    <circle r="12.5" stroke="var(--color-pink-200)" strokeOpacity=".7" />
    <path d="M-6-17.5A18.5 18.5 0 0 1 6-17.5L3-9A9.5 9.5 0 0 0-3-9ZM-6 17.5A18.5 18.5 0 0 0 6 17.5L3 9A9.5 9.5 0 0 1-3 9Z" fill="#fff" fillOpacity=".28" />
    <circle r="8.5" fill="var(--color-amber-100)" />
    <path d="M0 5.6C-7.6.6-5.4-5.4-2.4-5.4-.9-5.4 0-4.2 0-3.4 0-4.2.9-5.4 2.4-5.4 5.4-5.4 7.6.6 0 5.6Z" fill="var(--color-pink-400)" />
    <circle r="1.1" fill="#fff" />
  </svg>
);
