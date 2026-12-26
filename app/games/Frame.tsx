"use client";

// What all games share: the title, the numbers, the buttons, a board that
// fits the screen, and how a game ends.

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "../components/Icon";
import { gameOf, type GameSlug } from "@/lib/games/list";
import type { Way } from "@/lib/games/moons";
import { useSound, wake } from "@/lib/games/sound";
import { askForMusic, MUSIC_EVENT } from "@/lib/music";

export const ROUND = "lift inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-pink-100 bg-white text-pink-800 hover:border-pink-200";
export const QUIET = "lift inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border border-pink-100 bg-white px-3.5 py-1.5 text-sm font-semibold text-pink-800 hover:border-pink-200 disabled:pointer-events-none disabled:opacity-45";
export const LOUD = "lift inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border border-pink-200 bg-pink-200 px-4 py-2 text-sm font-semibold text-white shadow-soft hover:border-pink-400";

/** For music (on a phone, where it has no button of its own) and sounds. */
export function SoundButtons() {
  const [sound, toggleSound] = useSound();
  useEffect(() => {
    if (!sound) return;
    const ask = () => void wake();
    const touches = ["pointerdown", "pointerup", "keydown"] as const;
    touches.forEach((e) => document.addEventListener(e, ask));
    return () => touches.forEach((e) => document.removeEventListener(e, ask));
  }, [sound]);
  return (
    <>
      <button type="button" onClick={() => askForMusic()} aria-label="music" title="music" className={`${ROUND} music-here`}>
        <Icon name="note" />
      </button>
      <button type="button" onClick={toggleSound} aria-pressed={sound} aria-label="sounds" title={sound ? "sounds are on" : "sounds are off"} className={ROUND}>
        <Icon name={sound ? "sound" : "quiet"} />
      </button>
    </>
  );
}

/**
 * On a phone all of it stands below each other, with the board as high up as
 * possible. On a laptop the board is on the left, everything else beside it.
 */
export function Frame({ slug, numbers, buttons, choices, help, keys, children }: {
  slug: GameSlug;
  /** What is counted. */
  numbers: React.ReactNode;
  buttons: React.ReactNode;
  /** Easier or harder, and the like. */
  choices?: React.ReactNode;
  help: React.ReactNode;
  /** How it is played with a keyboard. */
  keys: React.ReactNode;
  children: React.ReactNode;
}) {
  const game = gameOf(slug);
  return (
    <section data-game={slug} className="grid grid-cols-1 gap-x-10 gap-y-3 wide:grid-cols-[minmax(0,1fr)_minmax(210px,290px)] wide:grid-rows-[auto_auto_auto_1fr] wide:gap-y-4">
      <header className="flex items-center gap-2.5 wide:col-start-2">
        <Link href="/games" aria-label="all games" className={ROUND}>
          ←
        </Link>
        <h1 className="min-w-0 flex-1 font-script text-[32px] leading-none text-pink-600 wide:text-[38px]">{game.name}</h1>
        <SoundButtons />
      </header>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 wide:col-start-2 wide:flex-col wide:items-start wide:gap-y-4">
        <div className="flex gap-4 wide:gap-6">{numbers}</div>
        <div className="flex flex-wrap gap-1.5">{buttons}</div>
      </div>
      <div className="flex flex-col items-center wide:col-start-1 wide:row-span-4 wide:row-start-1">{children}</div>
      <div className="flex flex-col gap-4 wide:col-start-2">
        {choices}
        <div className="max-w-prose text-[13px] leading-relaxed text-ink/80">
          {help}
          <p className="mt-2 text-ink/65 pointer-coarse:hidden">{keys}</p>
        </div>
      </div>
    </section>
  );
}

/** A button that is only its sign on a phone, where there's little room. */
export const Act = ({ sign, label, ...rest }: { sign: string; label: string; disabled?: boolean; onClick: () => void }) => (
  <button type="button" aria-label={label} title={label} className={QUIET} {...rest}>
    {sign}
    <span className="hidden wide:inline">{label}</span>
  </button>
);

export const Count = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <p className="leading-none">
    <span className="label block text-[10px] text-lavender-600">{label}</span>
    <span className="mt-1 block font-semibold tabular-nums text-pink-800">{children}</span>
  </p>
);

/** Some things to choose one from. */
export function Choice<T extends string | number>({ label, options, value, onChoose }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChoose: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(([v, name]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => v !== value && onChoose(v)}
          className={`rounded-pill border px-3 py-1 text-xs font-semibold transition-colors ${v === value ? "border-lavender-400 bg-lavender-100 text-lavender-800" : "border-lavender-100 bg-white text-lavender-800 hover:border-lavender-200"}`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/** Whoever has a virtual pet gets something for a finished round. */
export function Petals({ className }: { className: string }) {
  const [petals, setPetals] = useState<{ name: string; petals: number } | null>(null);
  useEffect(() => {
    try {
      if (!localStorage.getItem("mw_pet")) return;
    } catch {
      return;
    }
    import("@/lib/pet/keep").then((m) => setPetals(m.afterRound())).catch(() => {});
  }, []);
  return petals ? (
    <Link href="/pets/yours" data-petals className={`pop-in text-xs font-semibold underline underline-offset-2 ${className}`}>
      {petals.petals} ✿ for {petals.name}
    </Link>
  ) : null;
}

/** How a game ended, on top of its board. The button is ready to be pressed.
 *  `round`: false for a break, or an end that had been there before. */
export function Ending({ title, children, again = "↻ play again", onAgain, night = false, round = true }: { title: React.ReactNode; children?: React.ReactNode; again?: string; onAgain: () => void; night?: boolean; round?: boolean }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // (Not at once: whoever is still pressing a key shouldn't start over by
    // accident. And not while somebody types into the quick jump on top of it.)
    const t = setTimeout(() => document.querySelector("[role=dialog]") || button.current?.focus({ preventScroll: true }), 700);
    return () => clearTimeout(t);
  }, []);
  return (
    <div
      data-ending
      className={`pop-in absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-[inherit] p-5 text-center ${night ? "bg-skynavy-900/80 text-cream" : "bg-white/88 text-ink"}`}
    >
      <p role="status" className={`font-script text-[34px] leading-tight ${night ? "text-cream" : "text-pink-600"}`}>
        {title}
      </p>
      {children ? <div className={`max-w-[30ch] text-sm font-medium ${night ? "text-cream/80" : "text-ink/80"}`}>{children}</div> : null}
      <button ref={button} type="button" onClick={onAgain} className={`${LOUD} mt-2`}>
        {again}
      </button>
      {round ? <Petals className={night ? "text-cream/85" : "text-pink-600"} /> : null}
    </div>
  );
}

export const Stars = ({ got, of }: { got: number; of: number }) => (
  <span role="img" aria-label={`${got} of ${of} stars`} className="flex justify-center gap-1 text-[28px] leading-none">
    {Array.from({ length: of }, (_, i) => (
      <span key={i} aria-hidden className={i < got ? "pop-in text-amber-400" : "opacity-35"} style={{ animationDelay: `${0.2 + i * 0.18}s` }}>
        {i < got ? "★" : "☆"}
      </span>
    ))}
  </span>
);

const never = () => () => {};
/** False on the server and for the very first picture in the browser. Chance
 *  and what the browser remembers can only come after that. */
export const useReady = () => useSyncExternalStore(never, () => true, () => false);

/** Whether this visitor prefers less motion. */
export const useCalm = () =>
  useSyncExternalStore(
    (tell) => {
      const query = matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener("change", tell);
      return () => query.removeEventListener("change", tell);
    },
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  );

/** True a moment after `now` is: so that one sees how it turned out first. */
export function useSoon(now: boolean, ms = 700) {
  const [soon, setSoon] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSoon(now), now ? ms : 0);
    return () => clearTimeout(t);
  }, [now, ms]);
  return now && soon;
}

/** Calls `onAway` when one goes somewhere else, or something lies on top of a
 *  game that is running. */
export function useAway(running: boolean, onAway: () => void) {
  const latest = useRef(onAway);
  useEffect(() => {
    latest.current = onAway;
  });
  useEffect(() => {
    if (!running) return;
    const away = () => (document.hidden || document.querySelector("[role=dialog]")) && latest.current();
    const watch = new MutationObserver(away);
    watch.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("visibilitychange", away);
    // (The music player opens over the board on a phone.)
    const music = () => latest.current();
    window.addEventListener(MUSIC_EVENT, music);
    return () => {
      watch.disconnect();
      document.removeEventListener("visibilitychange", away);
      window.removeEventListener(MUSIC_EVENT, music);
    };
  }, [running]);
}

/** Whether a key is meant for the game, and not for a field, a dialog or the browser. */
export function forTheGame(e: KeyboardEvent) {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return false;
  if (document.querySelector("[role=dialog]")) return false;
  const at = e.target as HTMLElement | null;
  return !at?.closest?.("input, textarea, select, [contenteditable=true]");
}

/** Calls `onKey` for each key; if it says true, the page doesn't get it too. */
export function useKeys(onKey: (key: string, e: KeyboardEvent) => boolean | void) {
  const latest = useRef(onKey);
  useEffect(() => {
    latest.current = onKey;
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      if (forTheGame(e) && latest.current(e.key, e)) e.preventDefault();
    };
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, []);
}

/** Whoever walks over the board with the arrows wants space and enter there
 *  too, and not on the button that was pressed last. */
export function toTheBoard() {
  const at = document.activeElement;
  if (at instanceof HTMLElement && at.closest("[data-game]") && at.matches("button, a")) at.blur();
}

const ARROWS: Record<string, Way> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down" };
export const wayOf = (key: string): Way | undefined => ARROWS[key.length === 1 ? key.toLowerCase() : key];

/** Every spot a finger went over. A busy phone tells of several at once, and
 *  the event itself only knows the last of them. */
export function allSpots(e: React.PointerEvent): { clientX: number; clientY: number }[] {
  const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
  return all.length ? all : [e];
}

/** Swipes on a board, by finger or mouse. A short touch is a tap. */
export function useSwipes(onSwipe: (way: Way, from: Element) => void, onTap?: (on: Element) => void, far = 22) {
  const start = useRef<{ x: number; y: number; id: number; on: Element } | null>(null);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      // (Buttons on the board are pressed as ever.)
      if (e.button || (e.target as Element).closest("button, a")) return;
      start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: e.target as Element };
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s = start.current;
      if (!s || s.id !== e.pointerId) return;
      const [dx, dy] = [e.clientX - s.x, e.clientY - s.y];
      if (Math.max(Math.abs(dx), Math.abs(dy)) < far) return;
      start.current = null;
      onSwipe(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down", s.on);
    },
    onPointerUp: (e: React.PointerEvent) => {
      const s = start.current;
      if (!s || s.id !== e.pointerId) return;
      start.current = null;
      onTap?.(s.on);
    },
    onPointerCancel: () => {
      start.current = null;
    },
  };
}

/** A line that is read out when it changes, for people who don't see the board. */
export const Told = ({ children }: { children: React.ReactNode }) => (
  <p aria-live="polite" className="sr-only">
    {children}
  </p>
);
