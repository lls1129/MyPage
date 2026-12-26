"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { chunks } from "@/lib/supabase/chunks";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { addFromVisitor, type Failed, failed, LATER } from "@/lib/visitors";
import { cleanWish, cleanWisher, colorOf, shapeOf, wishProblem } from "@/lib/wishes";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown) => (typeof v === "string" ? v : "").slice(0, 2000);

/** For everybody. It checks everything itself. `trap`: a field people don't
 *  see. Programs fill it in. */
export async function makeWish(input: { name: string; body: string; shape: string; color: string; trap: string }): Promise<{ ok: true; id: string | null; shown: boolean } | Failed> {
  const words = { name: cleanWisher(str(input?.name)), body: cleanWish(str(input?.body)), shape: shapeOf(input?.shape), color: colorOf(input?.color) };
  const problem = wishProblem(words.body);
  if (problem) return { ok: false, error: problem };
  if (str(input.trap)) return { ok: true, id: null, shown: false };
  if (!isAdminConfigured()) return { ok: false, error: LATER };
  try {
    if (!(await getCurrentAdmin())) {
      const added = await addFromVisitor("wishes", words, ["body"]);
      return added.ok ? { ...added, shown: false } : added;
    }
    const { data, error } = await createAdminClient().from("wishes").insert({ ...words, shown: true, by_admin: true }).select("id").single();
    if (error) return failed("a wish", error.message);
    revalidatePath("/", "layout");
    return { ok: true, id: data.id as string, shown: true };
  } catch (e) {
    return failed("a wish", e);
  }
}

const readIds = (ids: unknown) => (Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && UUID.test(x)) : []);

/** Admin: let visitors see these, or put them back to waiting. */
export async function showWishes(rawIds: string[], shown: boolean): Promise<{ ok: true } | Failed> {
  await requireAdmin();
  const admin = createAdminClient();
  for (const part of chunks(readIds(rawIds))) {
    const { error } = await admin.from("wishes").update({ shown: shown === true }).in("id", part);
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Admin: delete wishes for good. */
export async function deleteWishes(rawIds: string[]): Promise<{ ok: true } | Failed> {
  await requireAdmin();
  const admin = createAdminClient();
  for (const part of chunks(readIds(rawIds))) {
    const { error } = await admin.from("wishes").delete().in("id", part);
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
