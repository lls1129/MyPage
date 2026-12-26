// Reads for the comments under blog posts (migration 0037).

import "server-only";
import { cache } from "react";
import type { Comment } from "@/lib/comments";
import { createAdminClient, isAdminConfigured } from "./admin";
import { readSupabaseEnv } from "./env";
import { createClient, getCurrentAdmin } from "./server";

/** (Not "*": who sent it is nobody's business, and visitors can't ask.) */
const COLUMNS = "id,post_id,name,body,shown,by_admin,created_at";

type Row = { id: string; post_id: string; name: string; body: string; shown: boolean; by_admin: boolean; created_at: string };
const fromRow = (r: Row): Comment => ({
  id: r.id,
  postId: r.post_id,
  name: r.name,
  body: r.body,
  shown: r.shown,
  byAdmin: r.by_admin,
  createdAt: r.created_at,
});

/** Under one post, oldest first. The admin also gets those that wait. Null
 *  when they couldn't be loaded. */
export async function listComments(postId: string, waitingToo: boolean): Promise<Comment[] | null> {
  try {
    const { data, error } = await (waitingToo ? createAdminClient() : await createClient())
      .from("blog_comments")
      .select(COLUMNS)
      .eq("post_id", postId)
      .order("created_at")
      .limit(1000);
    return error ? null : (data as Row[]).map(fromRow);
  } catch {
    return null;
  }
}

/** How many a visitor sees under each post, by the post's id. */
export async function countComments(): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (!readSupabaseEnv().configured) return counts;
  try {
    const { data } = await (await createClient()).from("blog_comments").select("post_id").limit(1000);
    for (const { post_id } of data ?? []) counts.set(post_id, (counts.get(post_id) ?? 0) + 1);
  } catch {
    // No numbers then.
  }
  return counts;
}

/** For /admin/comments, newest first. */
export async function listAllComments(): Promise<{ waiting: Comment[]; shown: Comment[] } | null> {
  if (!isAdminConfigured()) return null;
  // (Asked for one by one, so that a flood of one kind can't hide the other.)
  const [waiting, shown] = await Promise.all(
    [false, true].map((s) => createAdminClient().from("blog_comments").select(COLUMNS).eq("shown", s).order("created_at", { ascending: false }).limit(500))
  );
  return waiting.error || shown.error ? null : { waiting: (waiting.data as Row[]).map(fromRow), shown: (shown.data as Row[]).map(fromRow) };
}

/** How many wait for the admin; for anybody else, none do. */
export const countWaiting = cache(async (): Promise<number> => {
  if (!isAdminConfigured() || !(await getCurrentAdmin())) return 0;
  try {
    const { count } = await createAdminClient().from("blog_comments").select("id", { count: "exact", head: true }).eq("shown", false);
    return count ?? 0;
  } catch {
    return 0;
  }
});
