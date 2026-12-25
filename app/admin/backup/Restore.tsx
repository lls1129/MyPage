"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Icon } from "@/app/components/Icon";
import { PlaySign } from "@/app/components/PlaySign";
import { sizeLabel } from "@/lib/backup";
import { photoDateLabel } from "@/lib/photo-date";
import { ORDER, filesToLookFor, inParcels, missingFrom, readBackup, withType, type Backup, type Group, type Thing } from "@/lib/restore";
import { sendBigFile } from "@/lib/supabase/browser";
import { chunks } from "@/lib/supabase/chunks";
import { readSupabaseEnv } from "@/lib/supabase/env";
import { openZip, type ZipFile } from "@/lib/unzip";
import { btn, quiet } from "./BackupButton";
import { loadData } from "./load-data";
import { placesForFiles, putBack, putIntoAlbum } from "./restore-actions";

/** Makes the finished pictures the backup didn't have. */
const RenderWorker = dynamic(() => import("@/app/components/composer/RenderWorker").then((m) => m.RenderWorker), { ssr: false });

type Found = { backup: Backup; groups: Group[] };
type State =
  | { step: "choose"; error?: string }
  | { step: "busy"; what: string; share: number | null; note?: string }
  | { step: "list"; found: Found }
  | { step: "done"; backup: Backup; more: boolean; count: number; failed: { name: string; error: string }[] };

/** Files on their way at the same time. */
const AT_ONCE = 3;

/** Brings back what a backup has and the site doesn't. */
export function Restore({ ready }: { ready: boolean }) {
  const [state, setState] = useState<State>({ step: "choose" });
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const stop = useRef<AbortController | null>(null);
  const busy = state.step === "busy";

  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    if (!busy) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [busy]);

  /** Runs something that takes a while and can be cancelled. */
  async function run(work: (signal: AbortSignal, show: (s: State) => void) => Promise<void>) {
    const { signal } = (stop.current = new AbortController());
    const show = (s: State) => signal.aborted || setState(s);
    try {
      await work(signal, show);
    } catch (e) {
      // (NotReadableError: the file was moved or changed on the computer.)
      const lost = e instanceof DOMException && e.name === "NotReadableError";
      show({ step: "choose", error: lost ? "the file can’t be read any more. choose it again." : e instanceof Error && e.message ? e.message : "something went wrong." });
    }
  }

  const read = (list: FileList | null) =>
    run(async (signal, show) => {
      if (!list?.length) return;
      show({ step: "busy", what: "opening the backup…", share: null });
      const site = new URL(readSupabaseEnv().url!).origin;
      await compare(await readBackup(await entriesOf(Array.from(list)), site), signal, show);
    });

  async function compare(backup: Backup, signal: AbortSignal, show: (s: State) => void) {
    show({ step: "busy", what: "comparing it with your site…", share: null });
    const now = await loadData(signal);
    const groups = missingFrom(backup, now);
    const lost = await lostFiles(filesToLookFor(backup, now), signal, (share) =>
      show({ step: "busy", what: "looking whether every picture is still there…", share })
    );
    if (lost.length) {
      groups.unshift({
        title: "lost files",
        things: [{ key: LOST, name: `${lost.length === 1 ? "a file" : `${lost.length} files`} your site shows, but can’t find any more`, picture: null, seconds: null, rows: [], files: lost, joins: [], album: null }],
      });
    }
    // Nobody deletes only the file on purpose; anything else may be gone
    // because it was meant to be.
    setChosen(new Set(lost.length ? [LOST] : []));
    show({ step: "list", found: { backup, groups } });
  }

  const bring = (found: Found) =>
    run(async (signal, show) => {
      const things = found.groups.flatMap((g) => g.things).filter((t) => chosen.has(t.key));
      show({ step: "busy", what: "bringing things back…", share: 0 });
      const failed = await bringBack(things, found.backup, signal, (share, note) =>
        show({ step: "busy", what: "bringing things back…", share, note })
      );
      const back = new Set(things.filter((t) => !failed.has(t.key)).map((t) => t.key));
      setChosen(new Set());
      show({
        step: "done",
        backup: found.backup,
        more: found.groups.some((g) => g.things.some((t) => !back.has(t.key))),
        count: back.size,
        failed: things.flatMap((t) => (failed.has(t.key) ? [{ name: t.name, error: failed.get(t.key)! }] : [])),
      });
    });

  return (
    <section className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-6 flex flex-col gap-3" data-testid="restore">
      {state.step === "done" || (state.step === "list" && !state.found.groups.length) ? null : (
        <h2 className="font-script text-pink-600 text-3xl leading-none">bring something back</h2>
      )}
      {state.step === "choose" ? (
        <>
          <p className="text-sm text-ink/80 max-w-prose">
            choose a backup, and you’ll see what it has that your site no longer does. you pick what comes back. what is
            on the site now stays as it is.
          </p>
          <p className="text-sm text-ink/80 max-w-prose">
            deleted something lately? it may still be under{" "}
            <Link href="/admin/deleted" className="text-pink-600 underline decoration-pink-200 underline-offset-2 hover:decoration-pink-400 font-semibold">
              recently deleted
            </Link>
            .
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <FileButton label="choose a backup" className={btn} accept=".zip,application/zip" disabled={!ready} onFiles={read} />
            {/* Safari unpacks what it downloads. */}
            <FileButton label="choose an unpacked folder" className={`${quiet} max-sm:hidden`} folder disabled={!ready} onFiles={read} />
          </div>
          {state.error ? (
            <p role="alert" className="text-xs text-pink-600 font-semibold">
              {state.error}
            </p>
          ) : null}
        </>
      ) : null}

      {state.step === "busy" ? (
        <>
          <p role="status" className="text-sm font-semibold text-pink-800">
            {state.what} {state.note ? <span className="font-normal text-ink/75 tabular-nums">{state.note}</span> : null}
          </p>
          <progress
            max={1}
            value={state.share ?? undefined}
            aria-label="progress"
            className="w-full h-2 rounded-pill overflow-hidden appearance-none bg-pink-50 [&::-webkit-progress-bar]:bg-pink-50 [&::-webkit-progress-value]:bg-pink-200 [&::-webkit-progress-value]:transition-[width] [&::-moz-progress-bar]:bg-pink-200"
          />
          <p className="text-xs text-ink/75">keep this page open until it’s done.</p>
          <button
            type="button"
            className={`${quiet} self-start`}
            onClick={() => {
              stop.current?.abort();
              setState({ step: "choose" });
            }}
          >
            cancel
          </button>
        </>
      ) : null}

      {state.step === "list" ? (
        <List found={state.found} chosen={chosen} setChosen={setChosen} onBring={() => bring(state.found)} onOther={() => setState({ step: "choose" })} />
      ) : null}

      {state.step === "done" ? (
        <>
          <RenderWorker />
          <p role="status" className="text-sm text-ink/80">
            <span className="block font-script text-pink-600 text-3xl leading-tight">{state.count ? "done ✿" : "that didn’t work"}</span>
            {state.count === 1 ? "it’s back on your site." : state.count ? `${state.count} things are back on your site.` : "nothing was changed."}
          </p>
          {state.failed.length ? (
            <div className="rounded-md bg-amber-100/60 border border-amber-200 px-3 py-2 text-[12px] text-amber-900">
              <p className="font-semibold">
                {state.failed.length === 1 ? "one thing" : `${state.failed.length} things`} couldn’t be brought back:
              </p>
              <ul className="mt-1 list-disc pl-4 break-words">
                {state.failed.slice(0, 30).map((f, i) => (
                  <li key={i}>
                    {f.name}: {f.error}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {state.more ? (
              // (Compared anew: what came back may belong together with the rest.)
              <button type="button" className={quiet} onClick={() => run((signal, show) => compare(state.backup, signal, show))}>
                what else is missing
              </button>
            ) : null}
            <button type="button" className={quiet} onClick={() => setState({ step: "choose" })}>
              done
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}

const LOST = "lost files";

function List({
  found: { backup, groups },
  chosen,
  setChosen,
  onBring,
  onOther,
}: {
  found: Found;
  chosen: ReadonlySet<string>;
  setChosen: (keys: ReadonlySet<string>) => void;
  onBring: () => void;
  onOther: () => void;
}) {
  const things = groups.flatMap((g) => g.things);
  const picked = things.filter((t) => chosen.has(t.key));
  const early = groups.filter((g) => !g.late).flatMap((g) => g.things);
  const bytes = [...new Set(picked.flatMap((t) => t.files))].reduce((sum, a) => sum + (backup.files.get(a)?.size ?? 0), 0);
  // Photos whose album is missing, too, and would have none.
  const albums = new Map(picked.flatMap((t) => (t.album && !chosen.has(t.album.key) ? [[t.album.key, t.album.name]] : [])));
  const set = (keys: string[], on: boolean) => {
    const next = new Set(chosen);
    for (const k of keys) if (on) next.add(k); else next.delete(k);
    setChosen(next);
  };
  const from = backup.day ? `the backup of ${photoDateLabel(backup.day)}` : "this backup";

  if (!things.length) {
    return (
      <>
        <p role="status" className="text-sm text-ink/80">
          <span className="block font-script text-pink-600 text-3xl leading-tight">nothing is missing ✿</span>
          everything in {from} is still on your site.
        </p>
        <button type="button" className={`${quiet} self-start`} onClick={onOther}>
          choose another one
        </button>
      </>
    );
  }
  return (
    <>
      <p role="status" className="text-sm text-ink/80 max-w-prose">
        {things.length === 1 ? "one thing is" : `${things.length} things are`} in {from}, but not on your site. some of it
        may be gone because you wanted it to be: tick what should come back.
      </p>
      <div className="flex flex-col gap-6 mt-1">
        {groups.map((g) => {
          const keys = g.things.map((t) => t.key);
          const all = keys.every((k) => chosen.has(k));
          const tiles = g.things.some((t) => t.picture);
          return (
            <fieldset key={g.title} className="flex flex-col gap-2.5 min-w-0" data-group={g.title}>
              <legend className="float-left w-full flex flex-wrap items-center gap-2 mb-2.5">
                <span className="label text-lavender-600">
                  {g.title} · {g.things.length}
                </span>
                {keys.length > 1 ? (
                  <button type="button" className={quiet} onClick={() => set(keys, !all)}>
                    {all ? "none" : "all"}
                    <span className="sr-only"> of the {g.title}</span>
                  </button>
                ) : null}
              </legend>
              <ul className={"clear-left " + (tiles ? "grid grid-cols-2 sm:grid-cols-3 gap-3" : "flex flex-col gap-1.5")}>
                {g.things.map((t) => (
                  <li key={t.key}>
                    <label
                      className={
                        "relative flex h-full cursor-pointer overflow-hidden rounded-md border border-pink-100 bg-white transition-colors hover:border-pink-300 has-[:checked]:border-pink-400 has-[:checked]:bg-pink-50 " +
                        (tiles ? "flex-col" : "items-center gap-3 px-3 py-2.5")
                      }
                    >
                      <input
                        type="checkbox"
                        checked={chosen.has(t.key)}
                        onChange={(e) => set([t.key], e.target.checked)}
                        className={"accent-pink-400 w-5 h-5 shrink-0 " + (tiles ? "absolute left-2 top-2 z-10" : "")}
                      />
                      {tiles ? <Thumb thing={t} file={t.picture ? backup.files.get(t.picture) : undefined} /> : null}
                      <span className={"min-w-0 " + (tiles ? "p-2.5" : "")}>
                        <span className={tiles ? "block font-script text-pink-800 text-lg leading-tight line-clamp-2" : "block text-sm font-semibold text-pink-800 break-words"}>{t.name}</span>
                        {t.joins.length ? <Note>{joined(t)} back into it</Note> : null}
                        {t.album ? <Note>from “{t.album.name}”, which is missing too</Note> : null}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          );
        })}
      </div>
      {albums.size ? (
        <p className="rounded-md bg-amber-100/60 border border-amber-200 px-3 py-2 text-[12px] text-amber-900">
          without {[...albums.values()].map((name) => `“${name}”`).join(" and ")} its photos will be in no album.{" "}
          <button type="button" className="font-semibold underline underline-offset-2 py-1" onClick={() => set([...albums.keys()], true)}>
            bring {albums.size === 1 ? "the album" : "the albums"} back, too
          </button>
        </p>
      ) : null}
      <div data-bar className="sticky bottom-3 z-20 mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-pink-100 bg-[var(--mw-surface,#fff)] p-2 shadow-soft">
        <button type="button" className={btn} disabled={!picked.length} onClick={onBring}>
          <Icon name="history" /> bring back {picked.length ? picked.length : ""}
        </button>
        {early.length > 1 && !early.every((t) => chosen.has(t.key)) ? (
          <button type="button" className={quiet} onClick={() => set(early.map((t) => t.key), true)}>
            choose everything
          </button>
        ) : null}
        <button type="button" className={quiet} onClick={onOther}>
          cancel
        </button>
        <span className="text-xs text-ink/75 tabular-nums px-1">{bytes > 100_000 ? sizeLabel(bytes) : null}</span>
      </div>
    </>
  );
}

const Note = ({ children }: { children: React.ReactNode }) => <span className="block text-[11px] text-lavender-600 font-semibold">{children}</span>;

/** "12 photos and 1 pet go" */
function joined({ joins }: Thing): string {
  const count = joins.reduce((n, j) => n + j.ids.length, 0);
  const words = joins.map((j) => `${j.ids.length} ${j.ids.length === 1 ? j.table.slice(0, -1) : j.table}`);
  return `${words.join(" and ")} ${count === 1 ? "goes" : "go"}`;
}

function Thumb({ thing, file }: { thing: Thing; file?: ZipFile }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    let url: string | null = null;
    let gone = false;
    file
      .blob()
      .then(withType)
      .then((blob) => {
        if (!gone) setSrc((url = URL.createObjectURL(blob)));
      })
      .catch(() => {});
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);
  return (
    <span className="relative flex aspect-square items-center justify-center bg-pink-50">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" onError={() => setSrc(null)} />
      ) : (
        <span aria-hidden className="font-script text-pink-200 text-5xl">✿</span>
      )}
      {thing.seconds ? <PlaySign photo={{ video_url: "yes", video_seconds: thing.seconds }} small /> : null}
    </span>
  );
}

function FileButton({
  label,
  className,
  accept,
  folder = false,
  disabled,
  onFiles,
}: {
  label: string;
  className: string;
  accept?: string;
  folder?: boolean;
  disabled?: boolean;
  onFiles: (files: FileList | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        {...(folder ? { webkitdirectory: "" } : {})}
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = ""; // the same one again should count, too
        }}
        aria-label={label}
      />
    </>
  );
}

/** The files in a ZIP, or in a folder it was unpacked to. */
async function entriesOf(chosen: File[]): Promise<ZipFile[]> {
  if (chosen.length === 1 && !chosen[0].webkitRelativePath) return openZip(chosen[0]);
  return chosen.map((f) => ({ name: f.webkitRelativePath.normalize("NFC"), size: f.size, blob: async () => f, text: () => f.text() }));
}

/** Which of these are no longer in the storage? */
async function lostFiles(addresses: string[], signal: AbortSignal, onProgress: (share: number) => void): Promise<string[]> {
  const lost: string[] = [];
  let next = 0;
  let done = 0;
  async function worker() {
    while (next < addresses.length) {
      const address = addresses[next++];
      for (let attempt = 1; ; attempt++) {
        signal.throwIfAborted();
        const r = await fetch(address, { method: "HEAD", signal, cache: "no-store" }).catch(() => null);
        signal.throwIfAborted();
        // (Supabase says 400 for what isn't there.)
        if (r?.status === 400 || r?.status === 404) lost.push(address);
        if (r?.ok || r?.status === 400 || r?.status === 404) break;
        if (attempt === 3) throw new Error("your pictures can’t be reached right now. try again in a moment.");
        await new Promise((ok) => setTimeout(ok, attempt * 1000));
      }
      onProgress(++done / addresses.length);
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  return lost;
}

/** Files first, then what mentions them, a few things at a time: whatever is
 *  interrupted halfway can simply be started again. Returns what didn't work. */
async function bringBack(
  things: Thing[],
  backup: Backup,
  signal: AbortSignal,
  onProgress: (share: number, note: string) => void
): Promise<Map<string, string>> {
  const failed = new Map<string, string>(); // key of the thing → why
  const sizeOf = (address: string) => backup.files.get(address)?.size ?? 0;
  const all = new Set(things.flatMap((t) => t.files));
  const total = [...all].reduce((n, a) => n + sizeOf(a), 0);
  const seen = new Set<string>();
  const under = new Map<string, number>(); // on their way: how much has arrived
  let finished = 0;
  let through = 0;
  const report = () => {
    const bytes = finished + [...under.values()].reduce((a, b) => a + b, 0);
    onProgress(total ? bytes / total : through / things.length, total ? `${sizeLabel(bytes)} of ${sizeLabel(total)}` : "");
  };
  report();

  for (const some of chunks(things, 10)) {
    const wrong = new Map<string, string>(); // address → why
    for (const part of chunks([...new Set(some.flatMap((t) => t.files))].filter((a) => !seen.has(a)), 20)) {
      signal.throwIfAborted();
      const places = await reach(placesForFiles(part));
      let next = 0;
      const worker = async () => {
        while (next < part.length) {
          const i = next++;
          const [address, place] = [part[i], places[i]];
          seen.add(address);
          if (place.state === "no") wrong.set(address, place.error);
          if (place.state === "gone") {
            const file = await withType(await backup.files.get(address)!.blob());
            const error = await upload(place, file, signal, (share) => {
              under.set(address, share * file.size);
              report();
            });
            if (error) wrong.set(address, error);
          }
          under.delete(address);
          finished += sizeOf(address);
          report();
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
    }

    for (const t of some) {
      const why = t.files.map((a) => wrong.get(a)).find(Boolean);
      if (why) failed.set(t.key, why);
    }
    for (const table of ORDER) {
      const rows = some.filter((t) => !failed.has(t.key)).flatMap((t) => t.rows.filter((r) => r.table === table).map((r) => ({ of: t.key, row: r.row })));
      for (const parcel of inParcels(rows)) {
        signal.throwIfAborted();
        const r = await reach(putBack(table, parcel.map((p) => p.row)));
        if (!r.ok) for (const p of parcel) failed.set(p.of, r.error);
        else if (r.failed.length) {
          const errors = new Map(r.failed.map((f) => [f.key, f.error]));
          for (const p of parcel) {
            const error = errors.get(String(p.row.id ?? p.row.meal_id ?? p.row.key));
            if (error) failed.set(p.of, error);
          }
        }
      }
    }
    for (const t of some) {
      for (const { table, ids } of failed.has(t.key) ? [] : t.joins) {
        const r = await reach(putIntoAlbum(table, String(t.rows[0].row.id), ids));
        if (!r.ok) failed.set(t.key, r.error);
      }
    }
    through += some.length;
    report();
  }
  return failed;
}

const BROKE_OFF = "the connection broke off. what came back so far stays: choose the backup again to go on.";

async function reach<T>(answer: Promise<T>): Promise<T> {
  const r = await answer.catch(() => null);
  if (!r) throw new Error(BROKE_OFF);
  return r;
}

/** Returns why it didn't work, if it didn't. */
async function upload(
  place: { bucket: string; path: string; token: string },
  file: Blob,
  signal: AbortSignal,
  onProgress: (share: number) => void
): Promise<string | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      await sendBigFile(place.bucket, place, file, onProgress, signal);
      return null;
    } catch (e) {
      signal.throwIfAborted();
      const why = e instanceof Error ? e.message : "";
      if (/already exists/i.test(why)) return null;
      if (!/connection/.test(why)) return why || "the file couldn’t be uploaded.";
      if (attempt === 3) throw new Error(BROKE_OFF);
      await new Promise((ok) => setTimeout(ok, attempt * 1000));
    }
  }
}
