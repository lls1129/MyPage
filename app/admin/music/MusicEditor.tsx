"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { clipTime } from "@/lib/clock";
import { askForMusic, MAX_SONGS, TUNES, type Music, type Song } from "@/lib/music";
import { isSongFile, readySong } from "@/lib/song-file";
import { sendBigFile } from "@/lib/supabase/browser";
import { forgetSong, saveMusic, signSongUpload } from "./actions";

const SMALL = "lift inline-flex items-center gap-1.5 rounded-pill border border-pink-100 bg-white px-3 py-1.5 text-xs font-semibold text-pink-800 hover:border-pink-200 disabled:pointer-events-none disabled:opacity-45";
const FIELD = "w-full rounded-sm border border-pink-100 bg-white px-2.5 py-1.5 text-sm text-ink placeholder:text-pink-400 focus:border-pink-400 focus:outline-none";

/** Everything is saved at once; there is no button to forget. */
export function MusicEditor({ music: first, updatedAt }: { music: Music; updatedAt: string | null }) {
  const router = useRouter();
  const [music, setMusic] = useState(first);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  /** What the server has for sure, and the changes on their way there, one
   *  after the other. Each is made to what the one before has left. */
  const sure = useRef(first);
  const base = useRef(updatedAt);
  const waiting = useRef<((m: Music) => Music)[]>([]);
  const now = () => waiting.current.reduce((m, make) => make(m), sure.current);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);

  function change(make: (m: Music) => Music): Promise<boolean> {
    waiting.current.push(make);
    setMusic(now());
    const job = line.current.then(async () => {
      const r = await saveMusic(make(sure.current), base.current).catch(() => ({ ok: false as const, error: "couldn’t reach the server. try again in a moment." }));
      waiting.current.shift();
      if (r.ok) {
        sure.current = r.music;
        base.current = r.updatedAt;
        setNote({ text: "saved ✿" });
        router.refresh();
      } else setNote({ text: r.error, error: true });
      // (What couldn't be saved goes back to how it was.)
      setMusic(now());
      return r.ok;
    });
    line.current = job;
    return job;
  }
  const edit = (id: string, more: Partial<Song>) => change((m) => ({ ...m, songs: m.songs.map((s) => (s.id === id ? { ...s, ...more } : s)) }));
  const move = (id: string, by: number) =>
    change((m) => {
      const songs = [...m.songs];
      const at = songs.findIndex((s) => s.id === id);
      const to = at + by;
      if (at < 0 || to < 0 || to >= songs.length) return m;
      [songs[at], songs[to]] = [songs[to], songs[at]];
      return { ...m, songs };
    });

  async function add(files: File[]) {
    setNote(null);
    const good = files.filter(isSongFile);
    if (good.length < files.length) setNote({ text: "that isn’t a song.", error: true });
    const { signal } = (stop.current = new AbortController());
    for (const [i, file] of good.entries()) {
      if (now().songs.length >= MAX_SONGS) {
        setNote({ text: `there’s room for ${MAX_SONGS} songs.`, error: true });
        break;
      }
      const say = (what: string) => setProgress(`${good.length > 1 ? `${i + 1} of ${good.length}, ` : ""}${file.name}: ${what}`);
      let url: string | null = null;
      try {
        say("getting it ready…");
        const song = await readySong(file, (done) => say(`getting it ready… ${Math.round(done * 100)}%`), signal);
        const place = await signSongUpload();
        if (!place.ok) throw new Error(place.error);
        url = place.url;
        await sendBigFile("videos", place, song.file, (done) => say(`uploading… ${Math.round(done * 100)}%`), signal);
        const id = place.path.split("/").pop()!.replace(".mp4", "");
        const saved = await change((m) => ({ ...m, songs: [...m.songs, { id, title: song.title, by: song.by, url: place.url, seconds: song.seconds }] }));
        if (!saved) throw null; // (what went wrong has been said)
      } catch (e) {
        if (url) await forgetSong(url).catch(() => {});
        if (signal.aborted) break;
        if (e) setNote({ text: `${file.name}: ${e instanceof Error ? e.message : "it didn’t work."}`, error: true });
      }
    }
    setProgress(null);
  }

  const busy = progress !== null;
  return (
    <div className="mt-6 flex flex-col gap-6">
      <div className="flex flex-col gap-2.5 rounded-lg border border-pink-100 bg-white p-5 shadow-soft">
        <Switch on={music.shown} onChange={(shown) => void change((m) => ({ ...m, shown }))} title="visitors can listen">
          switched off, only you see the button. (to take a song off the internet for good, delete it.)
        </Switch>
        <Switch on={music.tunes} onChange={(tunes) => void change((m) => ({ ...m, tunes }))} title="with the six tunes">
          {TUNES.map((t) => t.title).join(", ")}: made for this site, so nobody else has rights to them.
        </Switch>
      </div>

      <div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className="label mr-auto text-lavender-600">your own songs</h2>
          <button type="button" disabled={busy} onClick={() => picker.current?.click()} className="lift inline-flex items-center gap-1.5 rounded-pill bg-pink-200 px-4 py-2 text-sm font-semibold text-white shadow-soft hover:bg-pink-400 disabled:opacity-60">
            add songs
          </button>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aif,.aiff"
            aria-label="songs"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length) void add(files);
            }}
          />
        </div>
        <p className="mt-2 max-w-prose rounded-md border border-dashed border-amber-400 bg-white px-3 py-2 text-xs text-ink/80">
          everybody in the world can hear these. so only add music that you made, or that you’re allowed to share: songs from a shop, a cd or
          a streaming service usually aren’t.
        </p>
        {progress ? (
          <p role="status" data-testid="song-progress" className="mt-3 flex flex-wrap items-center gap-3 text-xs font-semibold text-lavender-600">
            {progress}
            <button type="button" onClick={() => stop.current?.abort()} className={SMALL}>
              stop
            </button>
          </p>
        ) : null}
        <p role="status" data-testid="music-note" className={`mt-3 min-h-5 text-xs font-semibold ${note?.error ? "text-pink-600" : "text-lavender-600"}`}>
          {note?.text}
        </p>
        {music.songs.length ? (
          <ul data-testid="songs" className="mt-1 flex flex-col gap-2.5">
            {music.songs.map((s, i) => (
              <li key={s.id} data-song-row={s.id} className="flex flex-wrap items-center gap-2 rounded-md border border-pink-100 bg-white p-3 shadow-soft">
                <div className="grid min-w-[220px] flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                  <Words label="title" value={s.title} onDone={(title) => title && void edit(s.id, { title })} />
                  <Words label="who made it" value={s.by} onDone={(by) => void edit(s.id, { by })} />
                </div>
                <span className="text-xs tabular-nums text-ink/65">{clipTime(s.seconds)}</span>
                <button type="button" onClick={() => askForMusic(s.id)} className={SMALL}>
                  ▶ listen
                </button>
                <button type="button" aria-label={`${s.title}: earlier`} disabled={i === 0} onClick={() => void move(s.id, -1)} className={SMALL}>
                  ↑
                </button>
                <button type="button" aria-label={`${s.title}: later`} disabled={i === music.songs.length - 1} onClick={() => void move(s.id, 1)} className={SMALL}>
                  ↓
                </button>
                <button
                  type="button"
                  aria-label={`delete ${s.title}`}
                  onClick={() => confirm(`delete “${s.title}”? this can’t be undone.`) && void change((m) => ({ ...m, songs: m.songs.filter((x) => x.id !== s.id) }))}
                  className={SMALL}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink/75">none yet.</p>
        )}
      </div>
    </div>
  );
}

function Switch({ on, onChange, title, children }: { on: boolean; onChange: (on: boolean) => void; title: string; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-pink-400" />
      <span>
        <span className="block text-sm font-semibold text-pink-800">{title}</span>
        <span className="block text-xs text-ink/75">{children}</span>
      </span>
    </label>
  );
}

/** Saved when somebody leaves the field, or presses enter. */
function Words({ label, value, onDone }: { label: string; value: string; onDone: (v: string) => void }) {
  const [now, setNow] = useState<string | null>(null);
  return (
    <input
      aria-label={label}
      placeholder={label}
      maxLength={80}
      value={now ?? value}
      onChange={(e) => setNow(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      onBlur={() => {
        if (now !== null && now.trim() !== value) onDone(now.trim());
        setNow(null);
      }}
      className={FIELD}
    />
  );
}
