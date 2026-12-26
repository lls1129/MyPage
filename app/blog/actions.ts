"use server";

import { refresh, revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { cleanComment, cleanName, commentProblem } from "@/lib/comments";
import { readerId, senderSign } from "@/lib/reader";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { chunks } from "@/lib/supabase/chunks";
import { isMissingColumn, isMissingTable } from "@/lib/supabase/missing";
import { createClient, getCurrentAdmin } from "@/lib/supabase/server";
import { addFromVisitor, type Failed, failed, forgetSenders, LATER } from "@/lib/visitors";

// The first two are for everybody. Together with makeWish (app/wishes) they
// are all with which a visitor changes something, and they check everything
// themselves.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown) => (typeof v === "string" ? v : "");
/** Hearts for one post from one connection in a day: a whole school class. */
const HEARTS_A_DAY = 30;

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

    const words = { post_id: input.post, name, body };
    if (!me) {
      const added = await addFromVisitor("blog_comments", words, ["post_id", "body"]);
      return added.ok ? { ok: true, shown: false } : added;
    }
    const { error } = await createAdminClient().from("blog_comments").insert({ ...words, shown: true, by_admin: true });
    return error ? failed("a comment", error.message) : { ok: true, shown: true };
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
      const sender = await senderSign("blog_likes");
      const hearts = () => admin.from("blog_likes");
      const { count, error } = await hearts().select("id", { count: "exact", head: true }).eq("post_id", id).eq("sender", sender);
      if (error) return failed("a heart", error.message);
      if ((count ?? 0) >= HEARTS_A_DAY) return { ok: false, error: TOO_MANY_HEARTS };
      const added = await hearts().upsert({ post_id: id, reader, sender }, { onConflict: "post_id,reader", ignoreDuplicates: true }).select("id");
      if (added.error) return failed("a heart", added.error.message);
      const mine = added.data[0]?.id; // (none: this browser had given one already)
      if (mine) {
        // (Many at the same moment: see addFromVisitor.)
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
    // The answer brings the page with the new number along, or the old one is
    // back when somebody comes back to it. (Asking for it with a request of
    // its own is risky: should that get lost, the whole page is loaded anew.)
    refresh();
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
