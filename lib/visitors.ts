// What visitors may add to the site: comments and wishes. Each waits until
// the admin has said yes, and nobody can send a hundred.

import "server-only";
import { after } from "next/server";
import { senderSign } from "@/lib/reader";
import { createAdminClient } from "@/lib/supabase/admin";

export type Failed = { ok: false; error: string };

export const LATER = "that didn’t work just now. please try again in a moment.";
const TOO_MANY = "that’s a lot at once. come back in an hour?";
const HOUR = 3_600_000;

/** From one connection come at most this many in an hour (a family or a school
 *  shares one)… */
const AN_HOUR = 15;
/** …and when this many wait, somebody is playing tricks. */
const MOST_WAITING = 300;

/** For the visitor something short; what it was is in the server's log. */
export function failed(what: string, error: unknown): Failed {
  console.error(`${what}:`, error instanceof Error ? error.message : error);
  return { ok: false, error: LATER };
}

/** The signs of who sent something are good for a day. Then they're wiped. */
export const forgetSenders = (table: "blog_comments" | "blog_likes" | "wishes") =>
  after(async () => {
    const { error } = await createAdminClient().from(table).update({ sender: null }).not("sender", "is", null).lt("created_at", new Date(Date.now() - 24 * HOUR).toISOString());
    if (error) console.error(`${table}: the old signs stay:`, error.message);
  });

/** Adds a visitor's row, to wait there. `same`: the columns by which one sees
 *  that it was sent twice. Without an id: it was there already. */
export async function addFromVisitor(table: "blog_comments" | "wishes", row: Record<string, string>, same: string[]): Promise<{ ok: true; id: string | null } | Failed> {
  const rows = () => createAdminClient().from(table);
  const sender = await senderSign(table);
  const since = new Date(Date.now() - HOUR).toISOString();
  const [recent, waiting] = await Promise.all([
    rows().select(same.join(",")).eq("sender", sender).gte("created_at", since),
    rows().select("id", { count: "exact", head: true }).eq("shown", false),
  ]);
  if (recent.error || waiting.error) return failed(table, (recent.error ?? waiting.error)!.message);
  // Pressed twice, or sent again because the answer got lost.
  const before = recent.data as unknown as Record<string, unknown>[];
  if (before.some((r) => same.every((c) => r[c] === row[c]))) return { ok: true, id: null };
  if (before.length >= AN_HOUR) return { ok: false, error: TOO_MANY };
  if ((waiting.count ?? 0) >= MOST_WAITING) return { ok: false, error: "too many words are waiting to be read. try again another day?" };

  const { data: mine, error } = await rows().insert({ ...row, shown: false, by_admin: false, sender }).select("id").single();
  if (error) return failed(table, error.message);
  // A hundred at the same moment all find nothing above. So each looks again
  // once it's in, and goes if there were enough before it.
  const first = await rows().select("id").eq("sender", sender).gte("created_at", since).order("created_at").order("id").limit(AN_HOUR);
  if (first.data && !first.data.some((r) => r.id === mine.id)) {
    await rows().delete().eq("id", mine.id);
    return { ok: false, error: TOO_MANY };
  }
  forgetSenders(table);
  return { ok: true, id: mine.id as string };
}
