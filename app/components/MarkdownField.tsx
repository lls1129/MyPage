"use client";

import dynamic from "next/dynamic";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { forgetUpload, signPhotoUpload, signPostVideo } from "@/app/admin/photos/upload/actions";
import { photosForPosts } from "@/app/admin/picker-actions";
import { stillOf } from "@/lib/blog";
import { insertBlock, link, pictureMark, prefixLines, uploadMark, wrap, type TextEdit } from "@/lib/markdown-edit";
import { sendBigFile, sendToStorage } from "@/lib/supabase/browser";
import { extension, isImageFile, toPagePicture, toStill } from "@/lib/upload-utils";
import { convertVideo, isVideoFile, type Clip } from "@/lib/video";
import type { Pickable } from "./PhotoPicker";

const Markdown = dynamic(() => import("./Markdown").then((m) => m.Markdown), {
  loading: () => <p className="text-sm text-ink/60">loading the preview…</p>,
});

const PhotoPicker = dynamic(() => import("./PhotoPicker").then((m) => m.PhotoPicker));
const PostVideoDialog = dynamic(() => import("./PostVideoDialog").then((m) => m.PostVideoDialog));

type Shown = { url: string; width: number; height: number; seconds?: number | null };
/** A picture or video on its way into the text; `words` appear under it. */
type Coming = { name: string; words?: string; bring: () => Promise<Shown> };

/** A picture that's already on the site, as a file. */
async function fileFrom(url: string): Promise<File> {
  // Not from the browser's cache: what an <img> left there may not be used.
  const r = await fetch(url, { cache: "no-store" }).catch(() => null);
  if (!r?.ok) throw new Error("that photo can’t be copied from where it is.");
  const picture = await r.blob();
  const name = new URL(url).pathname.split("/").pop() || "picture";
  return new File([picture], name, { type: picture.type });
}

/** Upload a picture for a page and give back its address. */
export async function uploadPagePicture(
  file: File,
  folder: "blog" | "bio",
  maxSide: number
): Promise<{ url: string; width: number; height: number }> {
  if (!isImageFile(file)) throw new Error("that isn’t a picture.");
  const picture = await toPagePicture(file, maxSide).catch(() => {
    throw new Error("this browser can’t read that picture.");
  });
  const sign = await signPhotoUpload(extension(picture.file.name), folder);
  if (!sign.ok) throw new Error(sign.error);
  await sendToStorage("photos", sign, picture.file);
  return { url: sign.publicUrl, width: picture.width, height: picture.height };
}

/** Cut, convert and upload a video for a post. */
async function uploadPostVideo(file: File, clip: Clip, say: (what: string) => void, signal: AbortSignal): Promise<Shown> {
  const share = (word: string) => (done: number) => say(`${word} ${Math.round(done * 100)}%`);
  const video = await convertVideo(file, clip, share("getting it ready…"), signal);
  const place = await signPostVideo(null);
  if (!place.ok) throw new Error(place.error);
  try {
    // (The film goes first: it takes longest, so that's where a connection breaks off.)
    await sendBigFile("videos", place.film!, video.film, share("uploading…"), signal);
    await sendToStorage("photos", place.still!, await toStill(video.still));
    signal.throwIfAborted();
  } catch (e) {
    await forgetUpload(stillOf(place.url), place.url).catch(() => {});
    throw e;
  }
  return { url: place.url, width: video.width, height: video.height, seconds: video.seconds };
}

/** A video that's already on the site. The post plays the same film; only the
 *  still is a copy. Neither is deleted while the other needs the film. */
async function videoFromTheSite({ url, still, ...rest }: NonNullable<Pickable["film"]>): Promise<Shown> {
  const place = await signPostVideo(url);
  if (!place.ok) throw new Error(place.error);
  if (place.still) await sendToStorage("photos", place.still, await toStill(await fileFrom(still)));
  return { url, ...rest };
}

/**
 * A text field for posts and the bio: buttons for the usual things, pictures
 * by button, paste, drop or from the site, and a preview that looks like the
 * real page. Posts can have videos, too.
 */
export function MarkdownField({
  value,
  onChange,
  onSave,
  onUploading,
  folder,
  label,
  placeholder,
  rows = 18,
}: {
  value: string;
  onChange: (value: string) => void;
  /** ⌘S / Ctrl+S. */
  onSave?: () => void;
  /** Whether something is on its way into the text. */
  onUploading?: (on: boolean) => void;
  /** Where its pictures go. */
  folder: "blog" | "bio";
  label: string;
  placeholder?: string;
  rows?: number;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const filmPicker = useRef<HTMLInputElement>(null);
  const videos = folder === "blog";
  /** Videos somebody still has to look at before they go into the text. */
  const [toCut, setToCut] = useState<File[]>([]);
  const [progress, setProgress] = useState<{ name: string; what: string } | null>(null);
  const [onTheWay, setOnTheWay] = useState(0);
  /** Videos are converted one after the other; `stop` ends the one at work. */
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const stop = useRef<AbortController>(null);
  const gone = useRef(false);
  const [choosing, setChoosing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = useDeferredValue(value);

  const tell = useRef(onUploading);
  useEffect(() => {
    tell.current = onUploading;
  });
  useEffect(() => tell.current?.(onTheWay > 0), [onTheWay]);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      stop.current?.abort();
    };
  }, []);

  /** Change the text like typing does, so undo (⌘Z) covers it too. */
  function apply({ from, to, insert, select }: TextEdit) {
    const el = field.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(from, to);
    const done = insert ? document.execCommand("insertText", false, insert) : document.execCommand("delete");
    if (!done) {
      el.setRangeText(insert, from, to, "end");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    el.setSelectionRange(...select);
  }

  function edit(change: (text: string, start: number, end: number) => TextEdit) {
    const el = field.current;
    if (el) apply(change(el.value, el.selectionStart, el.selectionEnd));
  }

  /** Swap `mark` in the text for `result`, wherever it is by now. False when
   *  it was taken out again meanwhile. */
  function settle(mark: string, result: string): boolean {
    const el = field.current;
    const at = el?.value.indexOf(mark) ?? -1;
    if (!el || at < 0) return false;
    if (document.activeElement !== el) {
      // Somebody is busy elsewhere (typing the title): leave them there.
      // The field has to show it before the next picture arrives.
      flushSync(() => onChange(el.value.slice(0, at) + result + el.value.slice(at + mark.length)));
      return true;
    }
    const shift = (n: number) => (n <= at ? n : Math.max(at, n + result.length - mark.length));
    const select: [number, number] = [shift(el.selectionStart), shift(el.selectionEnd)];
    apply({ from: at, to: at + mark.length, insert: result, select });
    return true;
  }

  async function add(coming: Coming[]) {
    if (!coming.length) return;
    setError(null);
    // Hold their places in the text while they're on the way.
    const marks = coming.map((c) => uploadMark(c.name));
    edit((text, _start, end) => insertBlock(text, end, marks.join("\n\n")));
    setOnTheWay((n) => n + 1);
    for (const [i, { words, bring }] of coming.entries()) {
      try {
        const shown = await bring();
        const used = settle(marks[i], pictureMark(words ?? "", shown));
        // Nobody wants it any more. (A film takes a lot of room.)
        if (!used && shown.seconds && shown.url.includes("/videos/blog/")) void forgetUpload(stillOf(shown.url), shown.url).catch(() => {});
      } catch (e) {
        settle(marks[i], "");
        if (!(e instanceof DOMException && e.name === "AbortError")) setError(e instanceof Error ? e.message : "that couldn’t be uploaded.");
      }
    }
    setOnTheWay((n) => n - 1);
  }

  const picture = (file: () => File | Promise<File>) => async () => uploadPagePicture(await file(), folder, 2400);

  /** What was chosen, pasted or dropped. */
  function take(files: File[]) {
    void add(files.filter(isImageFile).map((f) => ({ name: f.name, bring: picture(() => f) })));
    const films = videos ? files.filter(isVideoFile) : [];
    if (films.length) setToCut((all) => [...all, ...films]);
    if (!files.every(wanted)) setError(videos ? "that isn’t a picture or a video." : "that isn’t a picture.");
  }

  function addVideo(file: File, clip: Clip, words: string) {
    const bring = () => {
      const job = line.current.then(async () => {
        if (gone.current) throw new DOMException("stopped", "AbortError");
        const { signal } = (stop.current = new AbortController());
        try {
          return await uploadPostVideo(file, clip, (what) => setProgress({ name: file.name, what }), signal);
        } catch (e) {
          // (Stopping looks different in every place it can happen.)
          throw signal.aborted ? new DOMException("stopped", "AbortError") : e;
        } finally {
          setProgress(null);
        }
      });
      line.current = job.catch(() => {});
      return job;
    };
    void add([{ name: file.name, words, bring }]);
  }

  const wanted = (f: File) => isImageFile(f) || (videos && isVideoFile(f));

  const tools: { name: string; label: React.ReactNode; run: () => void }[] = [
    { name: "bold", label: <strong>B</strong>, run: () => edit((t, a, b) => wrap(t, a, b, "**", "bold")) },
    { name: "italic", label: <em className="font-serif">I</em>, run: () => edit((t, a, b) => wrap(t, a, b, "_", "italic")) },
    { name: "heading", label: "heading", run: () => edit((t, a, b) => prefixLines(t, a, b, "## ")) },
    { name: "quote", label: "“ quote", run: () => edit((t, a, b) => prefixLines(t, a, b, "> ")) },
    { name: "list", label: "• list", run: () => edit((t, a, b) => prefixLines(t, a, b, "- ")) },
    { name: "link", label: "link", run: () => edit(link) },
    { name: "picture", label: "picture", run: () => picker.current?.click() },
    ...(videos ? [{ name: "video", label: "video", run: () => filmPicker.current?.click() }] : []),
    { name: "my photos", label: "my photos", run: () => setChoosing(true) },
    { name: "line", label: "✿ line", run: () => edit((t, _a, b) => insertBlock(t, b, "---")) },
  ];

  const tab = (on: boolean) =>
    "rounded-pill px-3 py-1 text-xs font-semibold border " +
    (on ? "bg-pink-200 text-white border-pink-200" : "bg-white text-pink-800 border-pink-100 hover:border-pink-200");

  return (
    <div className="flex flex-col gap-2" data-testid="markdown-field">
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Side by side on a wide screen; one at a time on a phone. */}
        <div className="flex gap-1.5 mr-2 lg:hidden">
          <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)} className={tab(!preview)}>
            write
          </button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview(true)} className={tab(preview)}>
            preview
          </button>
        </div>
        <div role="toolbar" aria-label="formatting" className={"flex-wrap gap-1.5 lg:flex " + (preview ? "hidden" : "flex")}>
          {tools.map((t) => (
            <button
              key={t.name}
              type="button"
              aria-label={t.name}
              title={t.name}
              // Keeps the cursor (and a phone's keyboard) in the text.
              onMouseDown={(e) => e.preventDefault()}
              onClick={t.run}
              className="min-w-8 rounded-pill px-2.5 py-1 text-xs font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200"
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          ref={picker}
          type="file"
          accept="image/*,.heic,.heif"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            take(files);
          }}
        />
        {videos ? (
          <input
            ref={filmPicker}
            type="file"
            accept="video/*"
            data-testid="video-file"
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              take(files);
            }}
          />
        ) : null}
      </div>
      {choosing ? (
        <PhotoPicker
          title={videos ? "photos and videos from your site" : "photos from your site"}
          action={(count) => (count ? `add ${count}` : "add")}
          load={photosForPosts}
          onClose={() => setChoosing(false)}
          onSave={async (_ids, photos) => {
            // A copy: the post keeps its picture when the photo is edited or
            // deleted later, and the other way round.
            void add(
              photos.map((p) => ({
                name: p.name,
                words: p.name,
                bring: videos && p.film ? () => videoFromTheSite(p.film!) : picture(() => fileFrom(p.src)),
              }))
            );
            return { ok: true };
          }}
        />
      ) : null}
      {toCut.length ? (
        <PostVideoDialog
          key={`${toCut.length} ${toCut[0].name}`}
          file={toCut[0]}
          onClose={() => setToCut((all) => all.slice(1))}
          onDone={(clip, words) => {
            // The window gives the cursor back to the text when it's gone.
            flushSync(() => setToCut((all) => all.slice(1)));
            addVideo(toCut[0], clip, words);
          }}
        />
      ) : null}
      {progress ? (
        <p role="status" data-testid="video-progress" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-lavender-600">
          <span className="min-w-0">
            {progress.name}: {progress.what}
          </span>
          <button type="button" onClick={() => stop.current?.abort()} className="rounded-pill border border-pink-100 bg-white px-2.5 py-0.5 text-pink-800 hover:border-pink-200">
            stop
          </button>
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="text-xs text-pink-600 font-semibold">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea
          ref={field}
          aria-label={label}
          value={value}
          rows={rows}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
            const key = e.key.toLowerCase();
            const run =
              key === "b" ? tools[0].run : key === "i" ? tools[1].run : key === "s" && onSave ? onSave : null;
            if (!run) return;
            e.preventDefault();
            run();
          }}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData.files).filter(wanted);
            // Text copied from a document can carry a picture of itself along.
            if (!files.length || e.clipboardData.getData("text/plain")) return;
            e.preventDefault();
            take(files);
          }}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("Files")) e.preventDefault();
          }}
          onDrop={(e) => {
            const files = Array.from(e.dataTransfer.files).filter(wanted);
            if (!files.length) return;
            e.preventDefault();
            take(files);
          }}
          className={
            "w-full min-h-[50vh] lg:block resize-y rounded-md bg-white border border-pink-100 focus:border-pink-300 focus:outline-none p-4 text-[16px] leading-relaxed text-ink placeholder:text-pink-400 " +
            (preview ? "hidden" : "block")
          }
        />
        <div
          data-testid="preview"
          className={
            "lg:block rounded-md bg-pink-50/60 border border-pink-100 p-4 md:p-6 break-words overflow-hidden " +
            (preview ? "block" : "hidden")
          }
        >
          {shown.trim() ? <Markdown>{shown}</Markdown> : <p className="text-sm text-ink/60">the preview appears here ✿</p>}
        </div>
      </div>
      <p className="text-[11px] text-lavender-600">
        select words and press a button, or type **bold**, _italic_, ## heading. pictures can also be pasted or
        dropped in, or copied from “my photos”; words between a picture’s [ ] appear under it.
        {videos ? " a video can be up to five minutes long." : null}
      </p>
    </div>
  );
}
