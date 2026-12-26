// Who is writing or liking? Visitors have no account, so there are only two
// weak signs, and neither says who somebody is.

import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { getServiceRoleKey } from "./supabase/env";

const COOKIE = "mw_reader";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A random number that a browser gets with its first heart. */
export async function readerId(): Promise<string> {
  const jar = await cookies();
  const known = jar.get(COOKIE)?.value;
  if (known && UUID.test(known)) return known;
  const id = randomUUID();
  jar.set(COOKIE, id, { httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 400, path: "/" });
  return id;
}

/** The connection somebody comes from, scrambled with a secret and another
 *  way every day: it tells whether a hundred comments come from one place,
 *  and nothing else, not even which hearts do. (Vercel writes the address
 *  into this header itself.) */
export async function senderSign(what: "blog_comments" | "blog_likes" | "wishes"): Promise<string> {
  const from = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const day = new Date().toISOString().slice(0, 10);
  return createHmac("sha256", getServiceRoleKey() ?? "").update(`${what} ${day} ${from}`).digest("hex").slice(0, 32);
}
