"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { cleanComment, cleanName, commentProblem } from "@/lib/comments";
import { readerId, senderSign } from "@/lib/reader";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { chunks } from "@/lib/supabase/chunks";
import { isMissingColumn, isMissingTable } from "@/lib/supabase/missing";
import { createClient, getCurrentAdmin } from "@/lib/supabase/server";

// The first two are for everybody, the only ones on the site with which a
// visitor changes something. They check everything themselves.

type Failed = { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const LATER = "that didn’t work just now. please try again in a moment.";
const HOUR = 3_600_000;

/** One person writes at most this much in an hour… */
const COMMENTS_AN_HOUR = 5;
/** …and when this many wait, somebody is playing tricks. */
const MOST_WAITING = 300;
/** Hearts for one post from one connection in a day: a whole school class. */
const HEARTS_A_DAY = 30;

/** Is it a post this visitor can read? Asked as the visitor, so the
 *  database's own rules decide. */
async function readablePost(id: string): Promise<{ comments_open: boolean } | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await (await createClient()).from("blog_posts").select("comments_open").eq("id", id).maybeSingle();
  if (error && !isMissingColumn(error)) throw new Error(error.message);
  return data;
}

/** `trap`: a field people don't see. Programs fill it in. */
export async function leaveComment(input: { post: string; name: string; body: string; trap: string }): Promise<{ ok: true; shown: boolean } | Failed> {
  const name = cleanName(str(input?.name));
  const body = cleanComment(str(input?.body).slice(0, 20_000));
  const problem = commentProblem(name, body);
  if (problem) return { ok: false, error: problem };
  if (str(input.trap)) return { ok: true, shown: false };
  if (!isAdminConfigured()) return { ok: false, error: LATER };
  try {
    const [post, me] = await Promise.all([readablePost(str(input.post)), getCurrentAdmin()]);
    if (!post) return { ok: false, error: "this post isn’t there any more." };
    if (!post.comments_open && !me) return { ok: false, error: "comments are closed here." };

    const comments = () => createAdminClient().from("blog_comments");
    const sender = me ? null : await senderSign();
    if (sender) {
      const [recent, waiting] = await Promise.all([
        comments().select("post_id,body").eq("sender", sender).gte("created_at", new Date(Date.now() - HOUR).toISOString()),
        comments().select("id", { count: "exact", head: true }).eq("shown", false),
      ]);
      if (recent.error || waiting.error) return { ok: false, error: LATER };
      // Pressed twice, or sent again because the answer got lost.
      if (recent.data.some((c) => c.post_id === input.post && c.body === body)) return { ok: true, shown: false };
      if (recent.data.length >= COMMENTS_AN_HOUR) return { ok: false, error: "that’s a lot at once. come back in an hour?" };
      if ((waiting.count ?? 0) >= MOST_WAITING) return { ok: false, error: "too many words are waiting to be read. try again another day?" };
    }
    const { error } = await comments().insert({ post_id: input.post, name, body, shown: !!me, by_admin: !!me, sender });
    if (error) return { ok: false, error: LATER };
    return { ok: true, shown: !!me };
  } catch {
    return { ok: false, error: LATER };
  }
}

/** A heart for a post, or taking it back. Answers how many there are. */
export async function setLike(postId: string, on: boolean): Promise<{ ok: true; likes: number } | Failed> {
  const id = str(postId);
  if (!isAdminConfigured()) return { ok: false, error: LATER };
  try {
    if (!(await readablePost(id))) return { ok: false, error: "this post isn’t there any more." };
    const reader = await readerId();
    const admin = createAdminClient();
    if (on === true) {
      const sender = await senderSign();
      const { count, error } = await admin.from("blog_likes").select("id", { count: "exact", head: true }).eq("post_id", id).eq("sender", sender);
      if (error) return { ok: false, error: LATER };
      if ((count ?? 0) >= HEARTS_A_DAY) return { ok: false, error: "so many hearts from here today. thank you ♥" };
      const added = await admin.from("blog_likes").upsert({ post_id: id, reader, sender }, { onConflict: "post_id,reader", ignoreDuplicates: true });
      if (added.error) return { ok: false, error: LATER };
    } else {
      const { error } = await admin.from("blog_likes").delete().eq("post_id", id).eq("reader", reader);
      if (error) return { ok: false, error: LATER };
    }
    const { data, error } = await admin.from("blog_posts").select("likes").eq("id", id).single();
    return error ? { ok: false, error: LATER } : { ok: true, likes: data.likes as number };
  } catch {
    return { ok: false, error: LATER };
  }
}

const readIds = (ids: unknown) => (Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && UUID.test(x)) : []);

/** Admin: let visitors see these comments, or put them back to waiting. */
export async function showComments(rawIds: string[], shown: boolean): Promise<{ ok: true } | Failed> {
  await requireAdmin();
  const admin = createAdminClient();
  for (const part of chunks(readIds(rawIds))) {
    const { error } = await admin.from("blog_comments").update({ shown: shown === true }).in("id", part);
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Admin: delete comments for good. */
export async function deleteComments(rawIds: string[]): Promise<{ ok: true } | Failed> {
  await requireAdmin();
  const admin = createAdminClient();
  for (const part of chunks(readIds(rawIds))) {
    const { error } = await admin.from("blog_comments").delete().in("id", part);
    if (error && !isMissingTable(error)) return { ok: false, error: error.message };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
