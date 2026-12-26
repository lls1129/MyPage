"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clipTime } from "@/lib/clock";
import { HUSH_EVENT, playlist, type Song } from "@/lib/music";
import { Icon } from "../Icon";
import { Disc } from "./MusicCorner";

const KEY = "mw_music";
type Kept = { id?: string; volume?: number; again?: boolean };
function kept(): Kept {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
function keep(more: Kept) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...kept(), ...more }));
  } catch {
    // Forgotten next time, then.
  }
}

const ROUND = "lift inline-flex shrink-0 items-center justify-center rounded-full border border-pink-100 bg-white text-pink-800 hover:border-pink-200";

/** `wanted`: somebody asked for the player from elsewhere, perhaps for a song. */
export default function Player({ songs, tunes, open, wanted, onPlaying }: { songs: Song[]; tunes: boolean; open: boolean; wanted: { id: string | null } | null; onPlaying: (yes: boolean) => void }) {
  const list = useMemo(() => playlist(songs, tunes), [songs, tunes]);
  const audio = useRef<HTMLAudioElement>(null);
  const [id, setId] = useState(() => kept().id);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [at, setAt] = useState(0);
  const [again, setAgain] = useState(() => kept().again === true);
  const [volume, setVolume] = useState(() => Math.min(1, Math.max(0.05, kept().volume ?? 0.7)));
  /** An iPhone leaves the volume to its own buttons. */
  const [ownVolume, setOwnVolume] = useState(false);
  const [problem, setProblem] = useState(false);
  const now = list.find((s) => s.id === id) ?? list[0];
  const place = list.indexOf(now);

  useEffect(() => onPlaying(playing), [playing, onPlaying]);
  useEffect(() => {
    const el = audio.current!;
    el.volume = volume;
    setOwnVolume(Math.abs(el.volume - volume) < 0.01);
  }, [volume]);

  const play = useCallback((song: Song) => {
    const el = audio.current;
    if (!el) return;
    setProblem(false);
    if (el.dataset.song !== song.id) {
      el.dataset.song = song.id;
      el.src = song.url;
      setAt(0);
      setId(song.id);
      keep({ id: song.id });
    }
    setWaiting(true);
    // (Another song, or a pause, before this one began: nothing is wrong.)
    el.play().catch((e: Error) => {
      setWaiting(false);
      if (e.name !== "AbortError" && e.name !== "NotAllowedError") setProblem(true);
    });
  }, []);
  const step = useCallback((by: number) => play(list[(place + by + list.length) % list.length]), [list, place, play]);

  // A game in which one has to listen.
  useEffect(() => {
    const hush = () => audio.current?.pause();
    window.addEventListener(HUSH_EVENT, hush);
    return () => window.removeEventListener(HUSH_EVENT, hush);
  }, []);

  // Asked for from another place on the page.
  const answered = useRef<typeof wanted>(null);
  useEffect(() => {
    if (!wanted || answered.current === wanted) return;
    answered.current = wanted;
    const song = list.find((s) => s.id === wanted.id);
    if (song) play(song);
  }, [wanted, list, play]);

  // A song that was taken off the site while it was playing.
  useEffect(() => {
    const el = audio.current;
    if (el?.dataset.song && !list.some((s) => s.id === el.dataset.song)) {
      el.pause();
      delete el.dataset.song;
      el.removeAttribute("src");
      setAt(0);
    }
  }, [list]);

  // A video with sound comes first. Afterwards the music goes on.
  useEffect(() => {
    let because: HTMLVideoElement | null = null;
    // (Asked at the video itself: when its window is closed, it's no longer
    // in the page by the time it stops.)
    const stops = (e: Event) => {
      if (e.target !== because) return;
      because = null;
      void audio.current?.play().catch(() => {});
    };
    const starts = ({ target }: Event) => {
      const el = audio.current;
      // Somebody wants both: then nothing has to go on later.
      if (el && target === el && !el.paused) because = null;
      if (!el || !(target instanceof HTMLVideoElement) || target.muted || target.paused) return;
      // (From one video to the next, the music is still waiting.)
      if (el.paused && !because) return;
      because = target;
      target.addEventListener("pause", stops, { once: true });
      el.pause();
    };
    document.addEventListener("play", starts, true);
    document.addEventListener("volumechange", starts, true);
    return () => {
      document.removeEventListener("play", starts, true);
      document.removeEventListener("volumechange", starts, true);
    };
  }, []);

  // The buttons on headphones, keyboards and a phone's lock screen.
  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session || !now || !playing) return;
    session.metadata = new MediaMetadata({ title: now.title, artist: now.by || "my world", album: "my world", artwork: [{ src: "/icon-512.png", sizes: "512x512", type: "image/png" }] });
    session.setActionHandler("previoustrack", () => step(-1));
    session.setActionHandler("nexttrack", () => step(1));
  }, [now, playing, step]);

  if (!now) return null;
  const long = now.seconds || (audio.current?.duration ?? 0) || 0;

  return (
    <div
      role="group"
      aria-label="music player"
      hidden={!open}
      data-testid="player"
      className="pop-up absolute bottom-14 left-0 max-h-[calc(100svh-6rem)] w-[min(310px,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-lg border border-pink-100 bg-white p-4 shadow-[0_12px_40px_rgba(75,21,40,0.18)] [&[hidden]]:hidden"
    >
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio
        ref={audio}
        preload="none"
        loop={again}
        onPlay={() => setPlaying(true)}
        onPlaying={() => setWaiting(false)}
        onWaiting={() => setWaiting(true)}
        onPause={() => {
          setPlaying(false);
          setWaiting(false);
        }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onEnded={() => step(1)}
        onError={(e) => {
          if (!e.currentTarget.getAttribute("src")) return;
          setPlaying(false);
          setWaiting(false);
          setProblem(true);
          // (So that the next try fetches it again.)
          delete e.currentTarget.dataset.song;
        }}
      />
      <div className="flex items-center gap-3">
        <Disc className={`h-14 w-14 shrink-0 ${playing && !waiting ? "record" : ""}`} />
        <div className="min-w-0 flex-1">
          <p data-testid="song" className="truncate font-script text-[25px] leading-tight text-pink-800">
            {now.title}
          </p>
          <p className="truncate text-xs text-ink/75">{now.by || "\u00a0"}</p>
        </div>
      </div>
      <label className="mt-3 flex items-center gap-2 text-[11px] font-semibold tabular-nums text-lavender-600">
        <span className="w-8">{clipTime(at)}</span>
        <input
          type="range"
          aria-label="where in the song"
          aria-valuetext={`${clipTime(at)} of ${clipTime(long)}`}
          min={0}
          max={Math.max(1, Math.floor(long))}
          step={1}
          value={Math.min(at, long)}
          onChange={(e) => {
            const el = audio.current!;
            const to = Number(e.target.value);
            setAt(to);
            if (el.dataset.song === now.id) el.currentTime = to;
          }}
          className="min-w-0 flex-1"
        />
        <span className="w-8 text-right">{clipTime(long)}</span>
      </label>
      <div className="mt-2 flex items-center justify-center gap-3">
        <button
          type="button"
          aria-pressed={again}
          aria-label="this one again and again"
          title="this one again and again"
          onClick={() => {
            setAgain(!again);
            keep({ again: !again });
          }}
          className={`${ROUND} h-9 w-9 ${again ? "border-lavender-400 bg-lavender-100" : ""}`}
        >
          ↻
        </button>
        <button type="button" aria-label="the one before" onClick={() => step(-1)} className={`${ROUND} h-10 w-10`}>
          <Icon name="next" className="rotate-180" />
        </button>
        <button
          type="button"
          aria-label={playing ? "pause" : "play"}
          onClick={() => (playing ? audio.current?.pause() : play(now))}
          className="lift inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-pink-200 text-xl text-white shadow-soft hover:bg-pink-400"
        >
          <Icon name={playing ? "pause" : "play"} />
        </button>
        <button type="button" aria-label="the next one" onClick={() => step(1)} className={`${ROUND} h-10 w-10`}>
          <Icon name="next" />
        </button>
        <span className="w-9" />
      </div>
      {ownVolume ? (
        <label className="mt-3 flex items-center gap-2 text-pink-800">
          <Icon name="quiet" />
          <input
            type="range"
            aria-label="how loud"
            min={0.05}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => {
              setVolume(Number(e.target.value));
              keep({ volume: Number(e.target.value) });
            }}
            className="min-w-0 flex-1"
          />
          <Icon name="sound" />
        </label>
      ) : null}
      {problem ? (
        <p role="alert" className="mt-3 text-xs font-semibold text-pink-600">
          this one can’t be played just now. try another.
        </p>
      ) : null}
      <ul className="mt-3 max-h-[min(232px,30svh)] overflow-y-auto overscroll-contain border-t border-pink-100 pt-2">
        {list.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              data-song={s.id}
              aria-current={s === now || undefined}
              onClick={() => (s === now && playing ? audio.current?.pause() : play(s))}
              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-semibold ${s === now ? "bg-pink-50 text-pink-800" : "text-ink/80 hover:bg-pink-50"}`}
            >
              <span aria-hidden className="w-4 text-center text-pink-400">
                {s === now ? "♥" : ""}
              </span>
              <span className="min-w-0 flex-1 truncate">{s.title}</span>
              <span className="text-[11px] tabular-nums text-ink/60">{s.seconds ? clipTime(s.seconds) : ""}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
