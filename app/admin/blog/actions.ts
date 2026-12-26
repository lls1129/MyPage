"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { DEFAULT_LOCATION } from "@/lib/astronomy/location";
import { MAX_BODY, MAX_EXCERPT, MAX_TITLE, excerptOf, parseTags, readMinutes, slugForTitle } from "@/lib/blog";
import { dayInZone, storedDateFromInput } from "@/lib/photo-date";
import { slugify } from "@/lib/slug";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { isMissingTable } from "@/lib/supabase/missing";
import { freeSlug } from "@/lib/supabase/posts";

export type PostInput = {
  /** Null for a post that hasn't been saved yet. */
  id: string | null;
  /** The version this was written on top of (its updatedAt). */
  base: string | null;
  title: string;
  /** Last part of the address; empty = from the title. */
  slug: string;
  body: string;
  /** Empty = the first paragraph. */
  excerpt: string;
  tags: string;
  /** YYYY-MM-DD; empty = the day it's published. */
  date: string;
  published: boolean;
  /** What the database knows since migration 0037; null before that. */
  extras: {
    /** The moment it goes online by itself; empty = when it's published. */
    publishAt: string;
    commentsOpen: boolean;
  } | null;
};

export type SavedPost = { ok: true; id: string; slug: string; date: string; updatedAt: string };
type Failed = { ok: false; error: string };

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** The day it is there and then, where this site is at home. */
function dayOf(moment: Date): string {
  const { y, m, d } = dayInZone(moment, DEFAULT_LOCATION.timezone);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export async function savePost(input: PostInput): Promise<SavedPost | Failed> {
  await requireAdmin();
  if (!isAdminConfigured()) return { ok: false, error: "the server isn’t set up for saving." };

  const id = input.id ? str(input.id) : null;
  const published = input.published === true;
  const title = str(input.title).replace(/\s+/g, " ").trim().slice(0, MAX_TITLE);
  const body = str(input.body).replace(/\r\n?/g, "\n");
  const typedDate = str(input.date);
  if (body.length > MAX_BODY) return { ok: false, error: "that’s more text than fits in one post." };
  if (published && !title) return { ok: false, error: "give it a title first." };
  if (published && !body.trim()) return { ok: false, error: "there’s nothing written yet." };
  if (typedDate && !storedDateFromInput(typedDate)) return { ok: false, error: "that date doesn’t exist." };

  const wantedAt = str(input.extras?.publishAt);
  const at = wantedAt ? new Date(wantedAt) : null;
  if (at && !(at.getTime() < Date.UTC(2100, 0))) return { ok: false, error: "that moment doesn’t exist." };

  const admin = createAdminClient();
  // (Without a day of its own it carries the one on which it goes online.)
  const date = typedDate || (published ? dayOf(at ?? new Date()) : "");
  const typedSlug = slugify(str(input.slug));
  const wanted = typedSlug || slugForTitle(title, date || dayOf(new Date()));
  const slug = await freeSlug(admin, wanted, id);
  if (typedSlug && slug !== typedSlug) {
    return { ok: false, error: `another post already has the address /blog/${typedSlug}.` };
  }

  const row = {
    title,
    slug,
    body,
    excerpt: str(input.excerpt).trim().slice(0, MAX_EXCERPT) || excerptOf(body),
    tags: parseTags(str(input.tags)),
    read_minutes: readMinutes(body),
    posted_on: date || null,
    published,
    updated_at: new Date().toISOString(),
    ...(input.extras ? { publish_at: at?.toISOString() ?? null, comments_open: input.extras.commentsOpen !== false } : {}),
  };
  const table = admin.from("blog_posts");
  // An update only goes through on top of the version it was written on, so
  // a forgotten tab can't undo what was written on another device.
  const { data, error } = await (id
    ? table.update(row).eq("id", id).eq("updated_at", str(input.base)).is("removed_at", null)
    : table.insert(row)
  )
    .select("id,slug,posted_on,updated_at")
    .maybeSingle();

  if (error) {
    if (isMissingTable(error)) return { ok: false, error: "run migration 0033_blog_posts.sql in supabase first." };
    if (error.code === "23505") return { ok: false, error: "another post already has this address." };
    return { ok: false, error: error.message };
  }
  if (!data) {
    return {
      ok: false,
      error: "this post was changed or deleted somewhere else in the meantime. copy your text, then reload the page.",
    };
  }
  revalidatePath("/", "layout");
  return {
    ok: true,
    id: data.id as string,
    slug: data.slug as string,
    date: (data.posted_on as string | null) ?? "",
    updatedAt: data.updated_at as string,
  };
}

/** Moves it to "recently deleted" (app/admin/deleted). */
export async function deletePost(id: string): Promise<{ ok: true } | Failed> {
  await requireAdmin();
  const { error } = await createAdminClient()
    .from("blog_posts")
    .update({ removed_at: new Date().toISOString() })
    .eq("id", str(id));
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
