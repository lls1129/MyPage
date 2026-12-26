// Reads for the blog. Posts live in the blog_posts table; while that
// doesn't exist (no database, or migration 0033 not run yet) the files in
// content/blog are the blog.

import "server-only";
import { cache } from "react";
import { posts as FILES, type PostMeta } from "@/content/blog/posts";
import { byDate, picturesIn, type Post, type PostWithBody } from "@/lib/blog";
import { createAdminClient, isAdminConfigured } from "./admin";
import { readSupabaseEnv } from "./env";
import { isMissingColumn, isMissingTable } from "./missing";
import { createClient } from "./server";

const FIRST = "id,slug,title,excerpt,tags,read_minutes,posted_on,published";
/** Since migration 0037. */
const LIST = `${FIRST},publish_at,likes`;

/** Asks for all columns; again without the newest ones where the database
 *  doesn't have them yet. */
async function withNewest<R extends { error: { code?: string; message: string } | null }>(ask: (columns: string) => PromiseLike<R>): Promise<R> {
  const r = await ask(LIST);
  return isMissingColumn(r.error) ? ask(FIRST) : r;
}

type Row = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  tags: string[] | null;
  read_minutes: number;
  posted_on: string | null;
  published: boolean;
  publish_at?: string | null;
  likes?: number;
  comments_open?: boolean;
  body?: string;
  updated_at?: string;
};

function fromRow(r: Row): Post {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    tags: r.tags ?? [],
    readMinutes: r.read_minutes,
    date: r.posted_on ?? "",
    published: r.published,
    publishAt: r.publish_at ?? null,
    likes: r.likes ?? null,
  };
}

const fromFile = (p: PostMeta): Post => ({ ...p, id: null, published: true, publishAt: null, likes: null });
const files = () => FILES.map(fromFile).sort(byDate);

/** Visitors' queries go through RLS; with drafts it's the admin asking. */
async function client(drafts: boolean) {
  return drafts ? createAdminClient() : createClient();
}

/** All posts, newest first. Null when the list couldn't be loaded. */
export const listPosts = cache(async (drafts = false): Promise<Post[] | null> => {
  if (!readSupabaseEnv().configured) return files();
  try {
    const db = await client(drafts);
    const { data, error } = await withNewest((columns) =>
      db
        .from("blog_posts")
        .select(columns)
        .is("removed_at", null)
        .order("posted_on", { ascending: false, nullsFirst: true })
        .order("created_at", { ascending: false })
    );
    if (error) return isMissingTable(error) ? files() : null;
    return (data as unknown as Row[]).map(fromRow);
  } catch {
    return null;
  }
});

/** The first picture in each post on a page of the list, by the post's id.
 *  (Asked for by its place in the list, so that it can go out together with
 *  `listPosts`.) */
export async function firstPictures(from: number, count: number, tag: string | null, drafts = false): Promise<Map<string, string>> {
  if (!readSupabaseEnv().configured) return new Map();
  try {
    const all = (await client(drafts)).from("blog_posts").select("id,body").is("removed_at", null);
    const { data } = await (tag ? all.contains("tags", [tag]) : all)
      .order("posted_on", { ascending: false, nullsFirst: true })
      .order("created_at", { ascending: false })
      .range(from, from + count - 1);
    return new Map((data ?? []).map((r): [string, string] => [r.id, picturesIn(r.body)[0]]).filter(([, url]) => url));
  } catch {
    return new Map();
  }
}

/** Posts with their text, for the site's search. */
export async function searchablePosts(): Promise<PostWithBody[]> {
  if (readSupabaseEnv().configured) {
    try {
      const { data, error } = await (await createClient())
        .from("blog_posts")
        .select(`${FIRST},body`)
        .is("removed_at", null);
      if (!error) return (data as Row[]).map(withBody).sort(byDate);
      if (!isMissingTable(error)) return [];
    } catch {
      return [];
    }
  }
  return files().map(asFile);
}

const withBody = (r: Row): PostWithBody => ({ ...fromRow(r), body: r.body ?? "", updatedAt: r.updated_at ?? null, commentsOpen: r.comments_open ?? null });
const asFile = (p: Post): PostWithBody => ({ ...p, body: null, updatedAt: null, commentsOpen: null });

/** One post by its address. Throws when the database can't be asked, so a
 *  hiccup shows "something went wrong" and not "this post doesn't exist". */
export const getPost = cache(async (slug: string, drafts = false): Promise<PostWithBody | null> => {
  if (readSupabaseEnv().configured) {
    const { data, error } = await (await client(drafts))
      .from("blog_posts")
      .select("*")
      .eq("slug", slug)
      .is("removed_at", null)
      .maybeSingle();
    if (!error) return data ? withBody(data as Row) : null;
    if (!isMissingTable(error)) throw new Error(`couldn’t load the post: ${error.message}`);
  }
  const file = files().find((p) => p.slug === slug);
  return file ? asFile(file) : null;
});

/** Admin: one post for the editor. */
export async function getPostById(id: string): Promise<PostWithBody | null> {
  if (!isAdminConfigured() || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createAdminClient()
    .from("blog_posts")
    .select("*")
    .eq("id", id)
    .is("removed_at", null)
    .maybeSingle();
  return data ? withBody(data as Row) : null;
}

/** Does the table of posts have this? If the database doesn't answer, nobody
 *  knows: that mustn't look like SQL that hasn't been run. */
async function postsHave(column: string): Promise<boolean> {
  if (!isAdminConfigured()) return false;
  const { error } = await createAdminClient().from("blog_posts").select(column).limit(1);
  if (error && !isMissingColumn(error) && !isMissingTable(error)) throw new Error(error.message);
  return !error;
}

/** Is migration 0033 in place, so that posts can be written on the site? */
export const canWritePosts = () => postsHave("id");

/** And 0037: comments, likes, and publishing at a set time? */
export const hasBlogExtras = () => postsHave("publish_at");

/** `wanted`, or with a number behind it when another post has that address. */
export async function freeSlug(
  admin: ReturnType<typeof createAdminClient>,
  wanted: string,
  id: string | null
): Promise<string> {
  const { data } = await admin
    .from("blog_posts")
    .select("id,slug")
    .like("slug", `${wanted}%`)
    .is("removed_at", null);
  const taken = new Set((data ?? []).filter((r) => r.id !== id).map((r) => r.slug as string));
  let slug = wanted;
  for (let n = 2; taken.has(slug); n++) slug = `${wanted}-${n}`;
  return slug;
}
