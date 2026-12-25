"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BioPicture } from "@/app/components/BioPicture";
import { MarkdownField, uploadPagePicture } from "@/app/components/MarkdownField";
import { UnsavedNotice } from "@/app/components/UnsavedNotice";
import { MAX_FACTS, MAX_LINKS, linkAddress, type Bio } from "@/lib/bio";
import { useUnsaved } from "@/lib/unsaved";
import { saveBio } from "./actions";

type Fields = Omit<Bio, "chips"> & { chips: string };

const toFields = (bio: Bio): Fields => ({ ...bio, chips: bio.chips.join(", ") });

const input =
  "bg-white border border-pink-100 rounded-sm px-3 py-2 text-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-300 min-w-0";
// In a list: side by side, or on a phone the second one on a line of its own.
const NAME = " flex-1 sm:flex-none sm:w-[34%]";
const VALUE = " sm:flex-1 max-sm:order-last max-sm:w-full";
const small =
  "rounded-pill px-2.5 py-1 text-xs font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200 disabled:opacity-40";
const card = "rounded-lg bg-white/60 border border-pink-100 p-4 flex flex-col gap-3";

export function BioEditor({ bio, updatedAt }: { bio: Bio; updatedAt: string | null }) {
  const [saved, setSaved] = useState(() => ({ fields: toFields(bio), updatedAt }));
  const [fields, setFields] = useState(saved.fields);
  // A new picture is only uploaded when everything is saved.
  const [picture, setPicture] = useState<{ file: File; preview: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const unsaved = useUnsaved("mw_bio", fields, saved.fields);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => () => {
    if (picture) URL.revokeObjectURL(picture.preview);
  }, [picture]);

  const set = (change: Partial<Fields>) => {
    setFields((f) => ({ ...f, ...change }));
    if (note && !note.error) setNote(null);
  };

  async function save() {
    if (busy) return;
    const sent = fields;
    setBusy(true);
    setNote(null);
    try {
      let url = sent.picture;
      if (picture) {
        try {
          url = (await uploadPagePicture(picture.file, "bio", 800)).url;
        } catch (e) {
          setNote({ text: e instanceof Error ? e.message : "that picture couldn’t be uploaded.", error: true });
          return;
        }
      }
      const r = await saveBio({ ...sent, picture: url, chips: sent.chips.split(/[,，、]/) }, saved.updatedAt);
      if (!r.ok) {
        setNote({ text: r.error, error: true });
        return;
      }
      unsaved.forget();
      const now = toFields(r.bio);
      // Typing may have gone on while this was on its way.
      setFields((f) => (f === sent ? now : { ...f, picture: now.picture }));
      setSaved({ fields: now, updatedAt: r.updatedAt });
      setPicture(null);
      setNote({ text: "saved ✿" });
    } catch {
      setNote({ text: "couldn’t reach the server. your text is still here — try again.", error: true });
    } finally {
      setBusy(false);
    }
  }

  const dirty = unsaved.dirty || picture !== null;

  return (
    <div className="flex flex-col gap-5 mt-5">
      {unsaved.found ? (
        <UnsavedNotice
          at={unsaved.found.at}
          onRestore={() => {
            // Not its picture: that one may have been replaced since.
            setFields({ ...saved.fields, ...unsaved.found!.fields, picture: saved.fields.picture });
            unsaved.settle();
          }}
          onDiscard={unsaved.settle}
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-5">
        <BioPicture url={picture?.preview ?? fields.picture} className="w-28 h-28 border-2 border-white shadow-soft text-5xl" />
        <div className="flex flex-col gap-2 flex-1 min-w-[220px]">
          <label className="flex flex-col gap-1.5">
            <span className="label text-pink-600">the big line</span>
            <input
              value={fields.greeting}
              maxLength={80}
              onChange={(e) => set({ greeting: e.target.value })}
              className="w-full bg-transparent border-b border-pink-100 focus:border-pink-300 focus:outline-none font-script text-pink-600 text-[32px] leading-tight"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => picker.current?.click()} className={small}>
              {picture || fields.picture ? "another picture" : "choose a picture"}
            </button>
            {picture || fields.picture ? (
              <button
                type="button"
                onClick={() => {
                  setPicture(null);
                  set({ picture: null });
                }}
                className={small}
              >
                no picture
              </button>
            ) : null}
            <input
              ref={picker}
              type="file"
              accept="image/*,.heic,.heif"
              aria-label="your picture"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) setPicture({ file, preview: URL.createObjectURL(file) });
              }}
            />
          </div>
        </div>
      </div>

      <MarkdownField
        label="about you"
        folder="bio"
        rows={14}
        value={fields.text}
        onChange={(text) => set({ text })}
        onSave={() => void save()}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Rows
          title="links"
          hint="a link without an address stays hidden. an email address here is visible to everyone, also to spam robots."
          rows={fields.links}
          max={MAX_LINKS}
          empty={{ label: "", href: "" }}
          onChange={(links) => set({ links })}
          render={(l, change) => {
            const wrong = linkAddress(l.href) === null;
            return (
              <>
                <input
                  aria-label="link name"
                  value={l.label}
                  maxLength={40}
                  placeholder="github"
                  onChange={(e) => change({ label: e.target.value })}
                  className={input + NAME}
                />
                <input
                  aria-label={`address of ${l.label || "this link"}`}
                  aria-invalid={wrong}
                  value={l.href}
                  maxLength={500}
                  placeholder={/mail/i.test(l.label) ? "you@example.com" : `${/^[a-z0-9-]+$/i.test(l.label) ? l.label.toLowerCase() : "example"}.com/you`}
                  onChange={(e) => change({ href: e.target.value })}
                  inputMode="url"
                  autoCapitalize="none"
                  className={input + VALUE + (wrong ? " border-pink-400" : "")}
                />
              </>
            );
          }}
        />
        <Rows
          title="little facts"
          rows={fields.facts}
          max={MAX_FACTS}
          empty={{ label: "", text: "" }}
          onChange={(facts) => set({ facts })}
          render={(f, change) => (
            <>
              <input
                aria-label="fact name"
                value={f.label}
                maxLength={40}
                placeholder="currently"
                onChange={(e) => change({ label: e.target.value })}
                className={input + NAME}
              />
              <input
                aria-label={`${f.label || "this fact"} says`}
                value={f.text}
                maxLength={160}
                placeholder="drinking tea"
                onChange={(e) => change({ text: e.target.value })}
                className={input + VALUE}
              />
            </>
          )}
        />
      </div>

      <label className={card}>
        <span className="label text-pink-600">little words on the home page</span>
        <input
          value={fields.chips}
          onChange={(e) => set({ chips: e.target.value })}
          placeholder="coffee ☕, skies ✦"
          className={input + " w-full"}
        />
        <span className="text-[11px] text-lavender-600">separated by commas, at most 6</span>
      </label>

      <div data-bar className="sticky bottom-0 z-20 -mx-2 px-2 py-3 flex flex-wrap items-center gap-2 bg-pink-50/95 backdrop-blur-sm border-t border-pink-100">
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy || !dirty}
          className="lift rounded-pill bg-pink-200 text-white border border-pink-200 hover:border-pink-400 px-4 py-1.5 text-sm font-semibold disabled:opacity-60"
        >
          save changes
        </button>
        <Link href="/bio" className={small + " ml-auto order-last"}>
          view the page →
        </Link>
        <span role="status" className={"text-xs font-semibold " + (note?.error ? "text-pink-600" : "text-lavender-600")}>
          {busy ? "saving…" : note?.text ?? (dirty ? "not saved yet" : "")}
        </span>
      </div>
    </div>
  );
}

/** A short list of rows that can be added, removed and moved up. */
function Rows<T>({
  title,
  hint,
  rows,
  max,
  empty,
  onChange,
  render,
}: {
  title: string;
  hint?: string;
  rows: T[];
  max: number;
  empty: T;
  onChange: (rows: T[]) => void;
  render: (row: T, change: (c: Partial<T>) => void) => React.ReactNode;
}) {
  return (
    <fieldset className={card + " min-w-0"}>
      <legend className="sr-only">{title}</legend>
      <p aria-hidden className="label text-pink-600">
        {title}
      </p>
      {rows.map((row, i) => (
        <div key={i} className="flex items-center gap-1.5 max-sm:flex-wrap max-sm:not-last:mb-2">
          {render(row, (c) => onChange(rows.map((r, j) => (j === i ? { ...r, ...c } : r))))}
          <button
            type="button"
            aria-label="move up"
            title="move up"
            disabled={i === 0}
            onClick={() => onChange(rows.map((r, j) => (j === i - 1 ? rows[i] : j === i ? rows[i - 1] : r)))}
            className={small + " px-2"}
          >
            ↑
          </button>
          <button
            type="button"
            aria-label="remove"
            title="remove"
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
            className={small + " px-2"}
          >
            ✕
          </button>
        </div>
      ))}
      {rows.length < max ? (
        <button type="button" onClick={() => onChange([...rows, empty])} className={small + " self-start"}>
          + add
        </button>
      ) : null}
      {hint ? <p className="text-[11px] text-lavender-600">{hint}</p> : null}
    </fieldset>
  );
}
