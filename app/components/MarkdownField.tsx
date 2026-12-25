"use client";

import dynamic from "next/dynamic";
import { useDeferredValue, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { signPhotoUpload } from "@/app/admin/photos/upload/actions";
import { photosForPosts } from "@/app/admin/picker-actions";
import { insertBlock, link, pictureMark, prefixLines, wrap, type TextEdit } from "@/lib/markdown-edit";
import { sendToStorage } from "@/lib/supabase/browser";
import { extension, isImageFile, toPagePicture } from "@/lib/upload-utils";

const Markdown = dynamic(() => import("./Markdown").then((m) => m.Markdown), {
  loading: () => <p className="text-sm text-ink/60">loading the preview…</p>,
});

const PhotoPicker = dynamic(() => import("./PhotoPicker").then((m) => m.PhotoPicker));

/** A picture on its way into the text; `words` appear under it. */
type Coming = { name: string; words?: string; file: () => File | Promise<File> };
const fromFiles = (files: File[]): Coming[] => files.map((f) => ({ name: f.name, file: () => f }));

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

/**
 * A text field for posts and the bio: buttons for the usual things, pictures
 * by button, paste, drop or from the site, and a preview that looks like the
 * real page.
 */
export function MarkdownField({
  value,
  onChange,
  onSave,
  folder,
  label,
  placeholder,
  rows = 18,
}: {
  value: string;
  onChange: (value: string) => void;
  /** ⌘S / Ctrl+S. */
  onSave?: () => void;
  /** Where its pictures go. */
  folder: "blog" | "bio";
  label: string;
  placeholder?: string;
  rows?: number;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [choosing, setChoosing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = useDeferredValue(value);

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

  /** Swap `mark` in the text for `result`, wherever it is by now. */
  function settle(mark: string, result: string) {
    const el = field.current;
    const at = el?.value.indexOf(mark) ?? -1;
    if (!el || at < 0) return; // taken out again meanwhile
    if (document.activeElement !== el) {
      // Somebody is busy elsewhere (typing the title): leave them there.
      // The field has to show it before the next picture arrives.
      flushSync(() => onChange(el.value.slice(0, at) + result + el.value.slice(at + mark.length)));
      return;
    }
    const shift = (n: number) => (n <= at ? n : Math.max(at, n + result.length - mark.length));
    const select: [number, number] = [shift(el.selectionStart), shift(el.selectionEnd)];
    apply({ from: at, to: at + mark.length, insert: result, select });
  }

  async function addPictures(pictures: Coming[]) {
    if (!pictures.length) return;
    setError(null);
    // Hold their places in the text while they're on the way.
    const marks = pictures.map(
      (p) => `![uploading ${p.name.replace(/[[\]()\s]+/g, " ").trim() || "picture"} ${Math.random().toString(36).slice(2, 6)}…]()`
    );
    edit((text, _start, end) => insertBlock(text, end, marks.join("\n\n")));
    for (const [i, { words, file }] of pictures.entries()) {
      try {
        settle(marks[i], pictureMark(words ?? "", await uploadPagePicture(await file(), folder, 2400)));
      } catch (e) {
        settle(marks[i], "");
        setError(e instanceof Error ? e.message : "that picture couldn’t be uploaded.");
      }
    }
  }

  const tools: { name: string; label: React.ReactNode; run: () => void }[] = [
    { name: "bold", label: <strong>B</strong>, run: () => edit((t, a, b) => wrap(t, a, b, "**", "bold")) },
    { name: "italic", label: <em className="font-serif">I</em>, run: () => edit((t, a, b) => wrap(t, a, b, "_", "italic")) },
    { name: "heading", label: "heading", run: () => edit((t, a, b) => prefixLines(t, a, b, "## ")) },
    { name: "quote", label: "“ quote", run: () => edit((t, a, b) => prefixLines(t, a, b, "> ")) },
    { name: "list", label: "• list", run: () => edit((t, a, b) => prefixLines(t, a, b, "- ")) },
    { name: "link", label: "link", run: () => edit(link) },
    { name: "picture", label: "picture", run: () => picker.current?.click() },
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
            void addPictures(fromFiles(files));
          }}
        />
      </div>
      {choosing ? (
        <PhotoPicker
          title="photos from your site"
          action={(count) => (count ? `add ${count} photo${count === 1 ? "" : "s"}` : "add")}
          load={photosForPosts}
          onClose={() => setChoosing(false)}
          onSave={async (_ids, photos) => {
            // A copy: the post keeps its picture when the photo is edited or
            // deleted later, and the other way round.
            void addPictures(photos.map((p) => ({ name: p.name, words: p.name, file: () => fileFrom(p.src) })));
            return { ok: true };
          }}
        />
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
            const files = Array.from(e.clipboardData.files).filter(isImageFile);
            // Text copied from a document can carry a picture of itself along.
            if (!files.length || e.clipboardData.getData("text/plain")) return;
            e.preventDefault();
            void addPictures(fromFiles(files));
          }}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("Files")) e.preventDefault();
          }}
          onDrop={(e) => {
            const files = Array.from(e.dataTransfer.files).filter(isImageFile);
            if (!files.length) return;
            e.preventDefault();
            void addPictures(fromFiles(files));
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
      </p>
    </div>
  );
}
