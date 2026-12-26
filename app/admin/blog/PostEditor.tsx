"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { announceDeleted } from "@/app/components/DeletedNotice";
import { momentLabel, useHere } from "@/app/components/LocalTime";
import { MarkdownField } from "@/app/components/MarkdownField";
import { UnsavedNotice } from "@/app/components/UnsavedNotice";
import { DEFAULT_LOCATION } from "@/lib/astronomy/location";
import { MAX_EXCERPT, MAX_TITLE, excerptOf, isAutoSlug, isScheduled, slugForTitle, type PostWithBody } from "@/lib/blog";
import { deleteQuestion } from "@/lib/deleted";
import { withoutUploadMarks } from "@/lib/markdown-edit";
import { dayInZone } from "@/lib/photo-date";
import { slugify } from "@/lib/slug";
import { useUnsaved } from "@/lib/unsaved";
import { deletePost, savePost } from "./actions";

type Fields = {
  title: string;
  slug: string;
  body: string;
  excerpt: string;
  tags: string;
  date: string;
  /** When it goes online by itself; empty = when it's published. */
  publishAt: string;
  commentsOpen: boolean;
};

/** What the server has: which post this is and how it was last saved. */
type Saved = { id: string | null; updatedAt: string | null; slug: string; published: boolean; fields: Fields };

/** Is this just the day on which it goes online? */
function isItsDay(date: string, publishAt: string): boolean {
  const { y, m, d } = dayInZone(new Date(publishAt), DEFAULT_LOCATION.timezone);
  return date === `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function savedFrom(post: PostWithBody | null): Saved {
  const body = post?.body ?? "";
  const title = post?.title ?? "";
  const publishAt = post?.publishAt ? new Date(post.publishAt).toISOString() : "";
  return {
    id: post?.id ?? null,
    updatedAt: post?.updatedAt ?? null,
    slug: post?.slug ?? "",
    published: post?.published ?? false,
    fields: {
      title,
      body,
      // Left empty, these follow the title and the text.
      slug: post && (post.published || !isAutoSlug(post.slug, title)) ? post.slug : "",
      excerpt: post && post.excerpt !== excerptOf(body) ? post.excerpt : "",
      tags: post?.tags.join(", ") ?? "",
      date: post && !(isScheduled(post) && isItsDay(post.date, publishAt)) ? post.date : "",
      publishAt,
      commentsOpen: post?.commentsOpen ?? true,
    },
  };
}

/** Starts over when another post is opened in its place, but not when a new
 *  post gets its address after the first save. */
export function PostEditor({ post, extras }: { post: PostWithBody | null; /** The database knows comments and set times. */ extras: boolean }) {
  const opened = post?.id ?? null;
  const [seen, setSeen] = useState(opened);
  const [showing, setShowing] = useState({ id: opened, turn: 0 });
  if (opened !== seen) {
    setSeen(opened);
    if (opened !== showing.id) setShowing({ id: opened, turn: showing.turn + 1 });
  }
  return (
    <Editor key={showing.turn} post={post} extras={extras} onCreated={(id) => setShowing((s) => ({ ...s, id }))} />
  );
}

const input =
  "w-full bg-white border border-pink-100 rounded-sm px-3 py-2 text-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-300";
const primary =
  "lift rounded-pill bg-pink-200 text-white border border-pink-200 hover:border-pink-400 px-4 py-1.5 text-sm font-semibold disabled:opacity-60";
const secondary =
  "lift rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-4 py-1.5 text-sm font-semibold disabled:opacity-60";

function Editor({ post, extras, onCreated }: { post: PostWithBody | null; extras: boolean; onCreated: (id: string) => void }) {
  const router = useRouter();
  const [saved, setSaved] = useState(() => savedFrom(post));
  const [fields, setFields] = useState(saved.fields);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [uploading, setUploading] = useState(false);
  // A set time can come while this is open.
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);
  const here = useHere();
  const scheduled = isScheduled({ published: saved.published, publishAt: saved.fields.publishAt }, clock);
  const live = saved.published && !scheduled;
  const later = !live && !!fields.publishAt && Date.parse(fields.publishAt) > clock;
  const zone = here ? undefined : DEFAULT_LOCATION.timezone;
  const unsaved = useUnsaved(`mw_post:${saved.id ?? "new"}`, fields, saved.fields);

  const set = (change: Partial<Fields>) => {
    setFields((f) => ({ ...f, ...change }));
    if (note && !note.error) setNote(null);
  };

  /** `atOnce`: now, whatever time was set. */
  async function save(published: boolean, atOnce = false) {
    if (busy) return;
    if (published && uploading) {
      setNote({ text: "a picture or video is still on its way into the text. try again when it’s there.", error: true });
      return;
    }
    // (What was online and comes back to the desk has no set time any more.)
    const sent = atOnce || (live && !published) ? { ...fields, publishAt: "" } : fields;
    if (published && !live && sent.publishAt && Date.parse(sent.publishAt) <= Date.now()) {
      setNote({ text: "that moment is over already. choose a later one, or empty the field to publish now.", error: true });
      return;
    }
    setBusy(published === saved.published && !atOnce ? "saving…" : published ? "publishing…" : live ? "taking it offline…" : "saving…");
    setNote(null);
    try {
      const { publishAt, commentsOpen, ...text } = sent;
      const r = await savePost({ ...text, id: saved.id, base: saved.updatedAt, published, extras: extras ? { publishAt, commentsOpen } : null });
      if (!r.ok) {
        setNote({ text: r.error, error: true });
        return;
      }
      unsaved.forget();
      // A published post keeps its address and day unless they're changed.
      const waits = isScheduled({ published, publishAt: sent.publishAt });
      const now: Fields = { ...sent, date: waits && !sent.date ? "" : r.date, slug: published || sent.slug ? r.slug : "" };
      // Typing may have gone on while this was on its way.
      setFields((f) => ({
        ...f,
        date: f.date === sent.date ? now.date : f.date,
        slug: f.slug === sent.slug ? now.slug : f.slug,
        publishAt: f.publishAt === fields.publishAt ? now.publishAt : f.publishAt,
      }));
      const isNew = !saved.id;
      setSaved({ id: r.id, updatedAt: r.updatedAt, slug: r.slug, published, fields: now });
      setNote({
        text: waits
          ? `saved ✿ it goes online ${momentLabel(sent.publishAt)}`
          : published
            ? live ? "saved ✿" : "published ✿"
            : live ? "taken offline — it’s a draft again." : "draft saved ✿",
      });
      if (isNew) {
        onCreated(r.id);
        router.replace(`/admin/blog/edit?post=${r.id}`, { scroll: false });
      }
    } catch {
      setNote({ text: "couldn’t reach the server. your text is still here — try again.", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (busy || !saved.id) return;
    const what = saved.fields.title ? `“${saved.fields.title}”` : "this post";
    if (!confirm(deleteQuestion(what, true))) return;
    setBusy("deleting…");
    setNote(null);
    try {
      const r = await deletePost(saved.id);
      if (!r.ok) {
        setNote({ text: r.error, error: true });
        return;
      }
      unsaved.forget();
      setFields(saved.fields);
      announceDeleted({ kind: "post", ids: [saved.id], what });
      router.push("/admin/blog");
    } catch {
      setNote({ text: "couldn’t reach the server.", error: true });
    } finally {
      setBusy(null);
    }
  }

  const autoSlug = slugify(fields.title);
  const address = slugify(fields.slug) || autoSlug || slugForTitle("", fields.date || "…");

  return (
    <div className="flex flex-col gap-4 mt-3">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="label text-lavender-600 mr-auto">
          {scheduled ? `goes online ${momentLabel(saved.fields.publishAt, zone)}` : saved.id ? (live ? "published post" : "draft") : "new post"} ✦
        </p>
        {saved.id ? (
          <Link href={`/blog/${saved.slug}`} className={secondary}>
            {live ? "view the post →" : "see it as a page →"}
          </Link>
        ) : null}
      </header>

      {unsaved.found ? (
        <UnsavedNotice
          at={unsaved.found.at}
          onRestore={() => {
            const { fields: kept } = unsaved.found!;
            setFields({ ...saved.fields, ...kept, body: withoutUploadMarks(kept.body ?? "") });
            unsaved.settle();
          }}
          onDiscard={unsaved.settle}
        />
      ) : null}

      <input
        aria-label="title"
        value={fields.title}
        maxLength={MAX_TITLE}
        onChange={(e) => set({ title: e.target.value })}
        placeholder="a title…"
        className="w-full bg-transparent border-b border-pink-100 focus:border-pink-300 focus:outline-none font-script text-pink-600 text-[36px] md:text-[44px] leading-tight py-1 placeholder:text-pink-200"
      />

      <MarkdownField
        label="text"
        folder="blog"
        value={fields.body}
        onChange={(body) => set({ body })}
        onSave={() => void save(saved.published)}
        onUploading={setUploading}
        placeholder="write something…"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4 rounded-lg bg-white/60 border border-pink-100 p-4">
        <Field label="tags" hint="separated by commas">
          <input value={fields.tags} onChange={(e) => set({ tags: e.target.value })} placeholder="soft, night sky" className={input} />
        </Field>
        <Field label="date" hint={fields.date ? undefined : "empty = the day you publish it"}>
          <input type="date" max="9999-12-31" value={fields.date} onChange={(e) => set({ date: e.target.value })} className={input} />
        </Field>
        {extras ? (
          <>
            {live ? null : (
              <Field label="goes online" hint={here ? `empty = when you publish it. the time where you are now (${placeOfZone()})` : "empty = when you publish it"}>
                <When value={here ? fields.publishAt : ""} onChange={(publishAt) => set({ publishAt })} />
              </Field>
            )}
            <Field label="comments" hint="each one waits until you’ve said yes to it">
              <span className="flex items-center gap-2 py-2 text-sm text-ink">
                <input type="checkbox" checked={fields.commentsOpen} onChange={(e) => set({ commentsOpen: e.target.checked })} className="h-4 w-4 accent-pink-400" />
                visitors can write some
              </span>
            </Field>
          </>
        ) : null}
        <Field label="summary" hint="shown in lists. empty = the first paragraph" wide>
          <textarea
            rows={2}
            maxLength={MAX_EXCERPT}
            value={fields.excerpt}
            onChange={(e) => set({ excerpt: e.target.value })}
            placeholder={excerptOf(fields.body) || "a sentence or two about it"}
            className={input}
          />
        </Field>
        <Field
          label="address"
          hint={
            live && address !== saved.slug
              ? "careful: links people already have to the old address stop working"
              : `/blog/${address}`
          }
          wide
        >
          <input
            value={fields.slug}
            onChange={(e) => set({ slug: e.target.value })}
            onBlur={() => set({ slug: slugify(fields.slug) })}
            placeholder={autoSlug || "made from the title"}
            className={input}
          />
        </Field>
      </div>

      <div data-bar className="sticky bottom-0 z-20 -mx-2 px-2 py-3 flex flex-wrap items-center gap-2 bg-pink-50/95 backdrop-blur-sm border-t border-pink-100">
        {saved.published ? (
          <>
            <button type="button" onClick={() => void save(true)} disabled={!!busy || !unsaved.dirty} className={primary}>
              {scheduled && !fields.publishAt ? "publish now ✿" : "save changes"}
            </button>
            {scheduled && fields.publishAt ? (
              <button type="button" onClick={() => void save(true, true)} disabled={!!busy} className={secondary}>
                publish now
              </button>
            ) : null}
          </>
        ) : (
          <>
            <button type="button" onClick={() => void save(true)} disabled={!!busy} className={primary}>
              {later ? `publish ${momentLabel(fields.publishAt, zone)} ✿` : "publish ✿"}
            </button>
            <button
              type="button"
              onClick={() => void save(false)}
              disabled={!!busy || !unsaved.dirty}
              className={secondary}
            >
              save draft
            </button>
          </>
        )}
        <span role="status" className={"text-xs font-semibold " + (note?.error ? "text-pink-600" : "text-lavender-600")}>
          {busy ?? note?.text ?? (unsaved.dirty ? "not saved yet" : saved.id ? "everything is saved" : "")}
        </span>
        {saved.id ? (
          <span className="ml-auto flex flex-wrap gap-2">
            {saved.published ? (
              <button type="button" onClick={() => void save(false)} disabled={!!busy} className={secondary}>
                {live ? "take offline" : "back to a draft"}
              </button>
            ) : null}
            <button type="button" onClick={() => void remove()} disabled={!!busy} className={secondary}>
              ✕ delete
            </button>
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** What a date-and-time field wants: the time here, without saying where. */
function localValue(iso: string): string {
  const at = new Date(iso);
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function When({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  // What's being typed stays as it is until one is done. (While a year is
  // typed it's the year 2 or 20 for a moment, when clocks were a bit off.)
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      type="datetime-local"
      max="2099-12-31T23:59"
      value={typed ?? (value ? localValue(value) : "")}
      onChange={(e) => {
        const at = new Date(e.target.value);
        setTyped(e.target.value);
        onChange(Number.isNaN(at.getTime()) ? "" : at.toISOString());
      }}
      onBlur={() => setTyped(null)}
      className={input}
    />
  );
}

/** "America/Los_Angeles" → "los angeles" */
const placeOfZone = () => (Intl.DateTimeFormat().resolvedOptions().timeZone.split("/").pop() ?? "").replaceAll("_", " ").toLowerCase();

function Field({
  label,
  hint,
  wide,
  children,
}: {
  label: string;
  hint?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className={"flex flex-col gap-1.5 " + (wide ? "md:col-span-2" : "")}>
      <span className="label text-pink-600">{label}</span>
      {children}
      {hint ? <span className="text-[11px] text-lavender-600 break-all">{hint}</span> : null}
    </label>
  );
}
