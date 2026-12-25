"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { announceDeleted } from "@/app/components/DeletedNotice";
import { MarkdownField } from "@/app/components/MarkdownField";
import { UnsavedNotice } from "@/app/components/UnsavedNotice";
import { MAX_EXCERPT, MAX_TITLE, excerptOf, isAutoSlug, slugForTitle, type PostWithBody } from "@/lib/blog";
import { deleteQuestion } from "@/lib/deleted";
import { slugify } from "@/lib/slug";
import { useUnsaved } from "@/lib/unsaved";
import { deletePost, savePost } from "./actions";

type Fields = { title: string; slug: string; body: string; excerpt: string; tags: string; date: string };

/** What the server has: which post this is and how it was last saved. */
type Saved = { id: string | null; updatedAt: string | null; slug: string; published: boolean; fields: Fields };

function savedFrom(post: PostWithBody | null): Saved {
  const body = post?.body ?? "";
  const title = post?.title ?? "";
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
      date: post?.date ?? "",
    },
  };
}

/** Starts over when another post is opened in its place, but not when a new
 *  post gets its address after the first save. */
export function PostEditor({ post }: { post: PostWithBody | null }) {
  const opened = post?.id ?? null;
  const [seen, setSeen] = useState(opened);
  const [showing, setShowing] = useState({ id: opened, turn: 0 });
  if (opened !== seen) {
    setSeen(opened);
    if (opened !== showing.id) setShowing({ id: opened, turn: showing.turn + 1 });
  }
  return (
    <Editor key={showing.turn} post={post} onCreated={(id) => setShowing((s) => ({ ...s, id }))} />
  );
}

const input =
  "w-full bg-white border border-pink-100 rounded-sm px-3 py-2 text-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-300";
const primary =
  "lift rounded-pill bg-pink-200 text-white border border-pink-200 hover:border-pink-400 px-4 py-1.5 text-sm font-semibold disabled:opacity-60";
const secondary =
  "lift rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-4 py-1.5 text-sm font-semibold disabled:opacity-60";

function Editor({ post, onCreated }: { post: PostWithBody | null; onCreated: (id: string) => void }) {
  const router = useRouter();
  const [saved, setSaved] = useState(() => savedFrom(post));
  const [fields, setFields] = useState(saved.fields);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const unsaved = useUnsaved(`mw_post:${saved.id ?? "new"}`, fields, saved.fields);

  const set = (change: Partial<Fields>) => {
    setFields((f) => ({ ...f, ...change }));
    if (note && !note.error) setNote(null);
  };

  async function save(published: boolean) {
    if (busy) return;
    const sent = fields;
    setBusy(published === saved.published ? "saving…" : published ? "publishing…" : "taking it offline…");
    setNote(null);
    try {
      const r = await savePost({ ...sent, id: saved.id, base: saved.updatedAt, published });
      if (!r.ok) {
        setNote({ text: r.error, error: true });
        return;
      }
      unsaved.forget();
      // A published post keeps its address and day unless they're changed.
      const now: Fields = { ...sent, date: r.date, slug: published || sent.slug ? r.slug : "" };
      // Typing may have gone on while this was on its way.
      setFields((f) => ({
        ...f,
        date: f.date === sent.date ? now.date : f.date,
        slug: f.slug === sent.slug ? now.slug : f.slug,
      }));
      const wasPublished = saved.published;
      const isNew = !saved.id;
      setSaved({ id: r.id, updatedAt: r.updatedAt, slug: r.slug, published, fields: now });
      setNote({
        text: published ? (wasPublished ? "saved ✿" : "published ✿") : wasPublished ? "taken offline — it’s a draft again." : "draft saved ✿",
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
          {saved.id ? (saved.published ? "published post" : "draft") : "new post"} ✦
        </p>
        {saved.id ? (
          <Link href={`/blog/${saved.slug}`} className={secondary}>
            {saved.published ? "view the post →" : "see it as a page →"}
          </Link>
        ) : null}
      </header>

      {unsaved.found ? (
        <UnsavedNotice
          at={unsaved.found.at}
          onRestore={() => {
            setFields({ ...saved.fields, ...unsaved.found!.fields });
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
        placeholder="write something…"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4 rounded-lg bg-white/60 border border-pink-100 p-4">
        <Field label="tags" hint="separated by commas">
          <input value={fields.tags} onChange={(e) => set({ tags: e.target.value })} placeholder="soft, night sky" className={input} />
        </Field>
        <Field label="date" hint={fields.date ? undefined : "empty = the day you publish it"}>
          <input type="date" max="9999-12-31" value={fields.date} onChange={(e) => set({ date: e.target.value })} className={input} />
        </Field>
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
            saved.published && address !== saved.slug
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
          <button type="button" onClick={() => void save(true)} disabled={!!busy || !unsaved.dirty} className={primary}>
            save changes
          </button>
        ) : (
          <>
            <button type="button" onClick={() => void save(true)} disabled={!!busy} className={primary}>
              publish ✿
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
                take offline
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
