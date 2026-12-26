"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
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

/** From one connection come at most this many in an hour (a family or a school
 *  shares one)… */
const COMMENTS_AN_HOUR = 15;
/** …and when this many wait, somebody is playing tricks. */
const MOST_WAITING = 300;
/** Hearts for one post from one connection in a day: a whole school class. */
const HEARTS_A_DAY = 30;

/** The signs of who sent something are good for a day. Then they're wiped. */
const forgetSenders = (table: "blog_comments" | "blog_likes") =>
  after(async () => {
    const { error } = await createAdminClient().from(table).update({ sender: null }).not("sender", "is", null).lt("created_at", new Date(Date.now() - 24 * HOUR).toISOString());
    if (error) console.error(`${table}: the old signs stay:`, error.message);
  });

const failed = (what: string, error: unknown): Failed => {
  console.error(`${what}:`, error instanceof Error ? error.message : error);
  return { ok: false, error: LATER };
};
const TOO_MANY = "that’s a lot at once. come back in an hour?";
const TOO_MANY_HEARTS = "so many hearts from here today. thank you ♥";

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
    const sender = me ? null : await senderSign("comment");
    const since = new Date(Date.now() - HOUR).toISOString();
    if (sender) {
      const [recent, waiting] = await Promise.all([
        comments().select("post_id,body").eq("sender", sender).gte("created_at", since),
        comments().select("id", { count: "exact", head: true }).eq("shown", false),
      ]);
      if (recent.error || waiting.error) return failed("a comment", (recent.error ?? waiting.error)!.message);
      // Pressed twice, or sent again because the answer got lost.
      if (recent.data.some((c) => c.post_id === input.post && c.body === body)) return { ok: true, shown: false };
      if (recent.data.length >= COMMENTS_AN_HOUR) return { ok: false, error: TOO_MANY };
      if ((waiting.count ?? 0) >= MOST_WAITING) return { ok: false, error: "too many words are waiting to be read. try again another day?" };
    }
    const { data: mine, error } = await comments().insert({ post_id: input.post, name, body, shown: !!me, by_admin: !!me, sender }).select("id").single();
    if (error) return failed("a comment", error.message);
    if (sender) {
      // A hundred at the same moment all find nothing above. So each looks
      // again once it's in, and goes if there were enough before it.
      const first = await comments().select("id").eq("sender", sender).gte("created_at", since).order("created_at").order("id").limit(COMMENTS_AN_HOUR);
      if (first.data && !first.data.some((c) => c.id === mine.id)) {
        await comments().delete().eq("id", mine.id);
        return { ok: false, error: TOO_MANY };
      }
      forgetSenders("blog_comments");
    }
    return { ok: true, shown: !!me };
  } catch (e) {
    return failed("a comment", e);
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
      const sender = await senderSign("heart");
      const hearts = () => admin.from("blog_likes");
      const { count, error } = await hearts().select("id", { count: "exact", head: true }).eq("post_id", id).eq("sender", sender);
      if (error) return failed("a heart", error.message);
      if ((count ?? 0) >= HEARTS_A_DAY) return { ok: false, error: TOO_MANY_HEARTS };
      const added = await hearts().upsert({ post_id: id, reader, sender }, { onConflict: "post_id,reader", ignoreDuplicates: true }).select("id");
      if (added.error) return failed("a heart", added.error.message);
      const mine = added.data[0]?.id; // (none: this browser had given one already)
      if (mine) {
        // (Many at the same moment: see above.)
        const first = await hearts().select("id").eq("post_id", id).eq("sender", sender).order("created_at").order("id").limit(HEARTS_A_DAY);
        if (first.data && !first.data.some((h) => h.id === mine)) {
          await hearts().delete().eq("id", mine);
          return { ok: false, error: TOO_MANY_HEARTS };
        }
        forgetSenders("blog_likes");
      }
    } else {
      const { error } = await admin.from("blog_likes").delete().eq("post_id", id).eq("reader", reader);
      if (error) return failed("a heart", error.message);
    }
    const { data, error } = await admin.from("blog_posts").select("likes").eq("id", id).single();
    return error ? failed("a heart", error.message) : { ok: true, likes: data.likes as number };
  } catch (e) {
    return failed("a heart", e);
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

/** Admin: delete everything that waits. `until`: the newest one that was on
 *  the page, so that none goes unread. */
export async function deleteWaiting(until: string): Promise<{ ok: true } | Failed> {
  await requireAdmin();
  if (Number.isNaN(Date.parse(str(until)))) return { ok: false, error: "until when?" };
  const { error } = await createAdminClient().from("blog_comments").delete().eq("shown", false).lte("created_at", until);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
