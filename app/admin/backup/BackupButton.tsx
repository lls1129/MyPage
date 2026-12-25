"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  extensionOf,
  filesIn,
  postsAsText,
  readmeText,
  sizeLabel,
  type BackupData,
  type BackupFile,
  type BackupTable,
} from "@/lib/backup";
import { backupData, noteBackup, type BackupPart, type BackupPlace } from "./actions";

type State =
  | { step: "ready" }
  | { step: "data" }
  | { step: "pictures"; done: number; of: number; bytes: number }
  | { step: "done"; file: string; href: string; pictures: number; bytes: number; missing: string[] }
  | { step: "failed"; error: string };

/** Pictures on their way at the same time. */
const AT_ONCE = 4;

const btn =
  "lift rounded-pill px-5 py-2.5 text-sm font-semibold border shadow-soft disabled:opacity-60 bg-pink-200 text-white border-pink-200 hover:bg-pink-400";
const quiet =
  "rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-3 py-1.5 text-xs font-semibold";

export function BackupButton({ ready }: { ready: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "ready" });
  const stop = useRef<AbortController | null>(null);
  const busy = state.step === "data" || state.step === "pictures";
  const href = state.step === "done" ? state.href : null;

  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => () => void (href && URL.revokeObjectURL(href)), [href]);
  useEffect(() => {
    if (!busy) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [busy]);

  async function start() {
    const { signal } = (stop.current = new AbortController());
    const show = (s: State) => signal.aborted || setState(s);
    try {
      show({ step: "data" });
      const data = await loadData(signal);
      const files = filesIn(data);
      let bytes = 0;
      let done = 0;
      show({ step: "pictures", done, of: files.length, bytes });
      const { zip, pictures, missing } = await pack(data, files, signal, (size) => {
        bytes += size;
        done += 1;
        show({ step: "pictures", done, of: files.length, bytes });
      });
      signal.throwIfAborted();
      const file = `my-world-${today()}.zip`;
      const address = URL.createObjectURL(zip);
      save(address, file);
      show({ step: "done", file, href: address, pictures, bytes: zip.size, missing });
      // The backup is made, whether or not this note about it arrives.
      await noteBackup().catch(() => null);
      router.refresh();
    } catch (e) {
      show({ step: "failed", error: e instanceof Error && e.message ? e.message : "something went wrong." });
    }
  }

  function cancel() {
    stop.current?.abort();
    setState({ step: "ready" });
  }

  return (
    <div className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-6 flex flex-col items-start gap-3" data-testid="backup">
      {state.step === "ready" || state.step === "failed" ? (
        <button type="button" onClick={start} disabled={!ready} className={btn}>
          ⤓ download everything
        </button>
      ) : null}
      {busy ? (
        <>
          <p role="status" className="text-sm font-semibold text-pink-800">
            {state.step === "data"
              ? "collecting your texts, albums and settings…"
              : `picture ${Math.min(state.done + 1, state.of)} of ${state.of} · ${sizeLabel(state.bytes)}`}
          </p>
          <progress
            max={1}
            value={state.step === "pictures" && state.of ? state.done / state.of : 0}
            aria-label="progress of the backup"
            className="w-full h-2 rounded-pill overflow-hidden appearance-none bg-pink-50 [&::-webkit-progress-bar]:bg-pink-50 [&::-webkit-progress-value]:bg-pink-200 [&::-webkit-progress-value]:transition-[width] [&::-moz-progress-bar]:bg-pink-200"
          />
          <p className="text-xs text-ink/75">keep this page open until it’s done.</p>
          <button type="button" onClick={cancel} className={quiet}>
            cancel
          </button>
        </>
      ) : null}
      {state.step === "failed" ? (
        <p role="alert" className="text-xs text-pink-600 font-semibold">
          no backup was made: {state.error}
        </p>
      ) : null}
      {state.step === "done" ? (
        <>
          <p role="status" className="font-script text-pink-600 text-3xl leading-tight">
            done ✿
          </p>
          <p className="text-sm text-ink/80">
            <strong className="text-pink-800">{state.file}</strong> is on its way to your downloads:{" "}
            {state.pictures} pictures, {sizeLabel(state.bytes)}. keep a copy in a second place, too.
          </p>
          {state.missing.length ? (
            <div className="rounded-md bg-amber-100/60 border border-amber-200 px-3 py-2 text-[12px] text-amber-900">
              <p className="font-semibold">
                {state.missing.length === 1 ? "one picture" : `${state.missing.length} pictures`} couldn’t be copied:
              </p>
              <ul className="mt-1 list-disc pl-4 break-all">
                {state.missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <a href={state.href} download={state.file} className={quiet}>
            not there? save it again
          </a>
        </>
      ) : null}
    </div>
  );
}

function today(): string {
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

function save(href: string, file: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
}

async function loadData(signal: AbortSignal): Promise<BackupData> {
  const data: BackupData = {};
  let next: BackupPlace | null = null;
  do {
    const r: BackupPart | null = await backupData(next).catch(() => null);
    signal.throwIfAborted();
    if (!r) throw new Error("couldn’t reach the server.");
    if (!r.ok) throw new Error(r.error);
    for (const [table, rows] of Object.entries(r.data) as [BackupTable, never[]][]) {
      data[table] = [...(data[table] ?? []), ...rows];
    }
    next = r.next;
  } while (next);
  return data;
}

/** A picture, or why there is none. When this site's own pictures can't be
 *  reached the backup stops: one full of holes would be worse than none. */
async function load(file: BackupFile, signal: AbortSignal): Promise<Blob | string> {
  const ours = file.url.includes("/storage/v1/object/public/");
  for (let attempt = 1; ; attempt++) {
    signal.throwIfAborted();
    try {
      const r = await fetch(file.url, { signal, cache: "no-store" });
      if (r.ok) return await r.blob();
      // (Supabase says 400 for everything, and in the text what it means.)
      const gone = ours ? (await r.text()).includes("Object not found") : r.status === 404 || r.status === 410;
      if (gone) return "it doesn’t exist any more";
    } catch {
      // no connection; try again
    }
    if (attempt === 3) {
      if (!ours) return "the website it’s on doesn’t allow it";
      throw new Error("your pictures can’t be reached right now. try again in a moment.");
    }
    await new Promise((r) => setTimeout(r, attempt * 1000));
  }
}

async function pack(
  data: BackupData,
  files: BackupFile[],
  signal: AbortSignal,
  loaded: (size: number) => void
): Promise<{ zip: Blob; pictures: number; missing: string[] }> {
  const { downloadZip } = await import("client-zip");
  const missing: string[] = [];
  const where: { file: string; address: string }[] = [];
  const json = (value: unknown) => JSON.stringify(value, null, 1);
  let count = 0;
  let failure: unknown = null;

  async function* contents() {
    for (const [table, rows] of Object.entries(data)) yield { name: `data/${table}.json`, input: json(rows) };
    for (const post of postsAsText(data)) yield { name: post.name, input: post.text, lastModified: fileDate(post.date) };

    // The next few pictures are already on their way while one is packed.
    const coming: Promise<Blob | string>[] = [];
    for (let i = 0; i < files.length; i++) {
      for (let k = coming.length; k < files.length && k < i + AT_ONCE; k++) {
        const p = load(files[k], signal);
        p.catch(() => {}); // reported when it's this one's turn
        coming.push(p);
      }
      const { url, name, date, optional } = files[i];
      const picture = await coming[i].catch((e) => {
        failure = e;
        throw e;
      });
      delete coming[i];
      loaded(picture instanceof Blob ? picture.size : 0);
      if (!(picture instanceof Blob)) {
        if (!optional) missing.push(`${name}: ${picture} (${url})`);
        continue;
      }
      count += 1;
      const file = name + extensionOf(url, picture.type);
      where.push({ file, address: url });
      yield { name: file, input: picture, lastModified: fileDate(date) };
    }
    yield { name: "data/files.json", input: json(where) };
    yield { name: "README.txt", input: readmeText(data, today(), count, missing) };
  }

  try {
    return { zip: await downloadZip(contents()).blob(), pictures: count, missing };
  } catch (e) {
    throw failure ?? e; // on its way through the ZIP it became "Failed to fetch"
  }
}

/** ZIP files can't hold dates before 1980. */
function fileDate(iso: string | null): Date {
  const d = iso ? new Date(iso) : new Date();
  return Number.isNaN(d.getTime()) || d.getFullYear() < 1980 ? new Date(1980, 0, 1) : d;
}
