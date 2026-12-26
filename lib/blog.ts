// Small rules about blog posts, shared by the server and the editor.

import type { PostMeta } from "@/content/blog/posts";
import { slugify } from "./slug";
import { parseTags as splitTags } from "./tags";

/** Only drafts can be without a title. */
export type Post = PostMeta & {
  /** Its row in blog_posts. Null for a file in content/blog, which is what
   *  the blog shows while that table doesn't exist. */
  id: string | null;
  /** Drafts are only visible to the admin, and may not have a date yet. */
  published: boolean;
  /** When it goes online by itself. Until then the database shows it to
   *  nobody but the admin. Null: as soon as it's published. */
  publishAt: string | null;
  /** Null while the database doesn't count them (migration 0037). */
  likes: number | null;
};

export type PostWithBody = Post & {
  /** Markdown; null for a file. */
  body: string | null;
  updatedAt: string | null;
  /** May visitors write under it? Null while the database has no comments. */
  commentsOpen: boolean | null;
};

/** Finished, but not online yet. */
export const isScheduled = (p: Pick<Post, "published" | "publishAt">, now = Date.now()) => p.published && !!p.publishAt && Date.parse(p.publishAt) > now;

export const MAX_TITLE = 160;
export const MAX_BODY = 200_000;
export const MAX_EXCERPT = 400;

/** Newest first; drafts without a date come before everything. */
export function byDate(a: PostMeta, b: PostMeta): number {
  if (a.date === b.date) return 0;
  if (!a.date || !b.date) return a.date ? 1 : -1;
  return a.date < b.date ? 1 : -1;
}

/** The address a post gets from its title. Titles without any usable
 *  letter (Chinese, emoji) get the day instead. */
export function slugForTitle(title: string, day: string): string {
  return slugify(title) || `note-${day}`;
}

/** Was this address made from the title (perhaps with a number behind it),
 *  or typed by hand? */
export function isAutoSlug(slug: string, title: string): boolean {
  const from = slugify(title);
  const base = slug.replace(/-\d+$/, "");
  return from ? slug === from || base === from : /^note-\d{4}-\d{2}-\d{2}(-\d+)?$/.test(slug);
}

/** "Soft, night sky ,soft" → ["soft", "night sky"] */
export function parseTags(text: string): string[] {
  return Array.from(new Set(splitTags(text).map((t) => t.slice(0, 40).trim()))).slice(0, 12);
}

/** Markdown → the words a reader sees. */
function plain(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/(\*\*|__|~~|[*_`])/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Reading time: 200 words a minute, or 400 Chinese / Japanese characters. */
export function readMinutes(body: string): number {
  const text = plain(body);
  const characters = text.match(/[぀-ヿ㐀-鿿豈-﫿]/g)?.length ?? 0;
  const words = text.replace(/[぀-ヿ㐀-鿿豈-﫿]/g, " ").match(/[\p{L}\p{N}’']+/gu)?.length ?? 0;
  return Math.max(1, Math.round(words / 200 + characters / 400));
}

/** The first ordinary paragraph, for lists and previews of a post whose
 *  writer didn't type a summary. */
export function excerptOf(body: string): string {
  for (const block of body.split(/\n\s*\n/)) {
    if (/^\s*(#{1,6}\s|>|[-*+]\s|\d+[.)]\s|```|~~~|\||(\*\s*){3,}$|-{3,}$)/.test(block)) continue;
    const text = plain(block);
    if (!text) continue;
    if (text.length <= 180) return text;
    const cut = text.slice(0, 180);
    const space = cut.lastIndexOf(" ");
    return (space > 100 ? cut.slice(0, space) : cut).replace(/[\s,;:—–-]+$/, "") + "…";
  }
  return "";
}

/** Pictures and films: "![words](address#1600x1067)", a film with its
 *  seconds behind the size. Here without those notes. */
function shownIn(body: string): string[] {
  const urls = Array.from(body.matchAll(/!\[[^\]]*\]\(\s*<?([^\s)>]+)/g), (m) => m[1].split("#")[0]);
  return Array.from(new Set(urls.filter(Boolean)));
}

export const isFilm = (url: string) => /^https?:.*\.mp4$/i.test(url.split(/[?#]/)[0]);

/** The picture shown before a film plays. It has the film's name, so a post
 *  needs only one address. Null for a film from somewhere else. */
export function stillOf(film: string): string | null {
  const m = /^(https?:\/\/[^/]+\/storage\/v1\/object\/public)\/videos\/(?:[^/]+\/)*([^/]+)\.mp4$/i.exec(film.split(/[?#]/)[0]);
  return m ? `${m[1]}/photos/blog/${m[2]}.jpg` : null;
}

/** Addresses of the films in a post. */
export const filmsIn = (body: string): string[] => shownIn(body).filter(isFilm);

/** Addresses of the pictures in a post; of a film, its still. */
export function picturesIn(body: string): string[] {
  const urls = shownIn(body).map((url) => (isFilm(url) ? stillOf(url) : url));
  return Array.from(new Set(urls.filter((url): url is string => !!url)));
}

/** A post that was to go online by itself, but was deleted before that, and by
 *  now its time has passed: brought back, it would be public at once, without
 *  anybody having said so. It comes back as a draft. */
export function missedItsTime(post: Record<string, unknown>, now = Date.now()): boolean {
  const [at, removed] = [post.publish_at, post.removed_at].map((v) => (typeof v === "string" ? Date.parse(v) : NaN));
  return post.published === true && at > removed && at <= now;
}
