"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { filmsIn, missedItsTime, picturesIn } from "@/lib/blog";
import type { DeletedKind } from "@/lib/deleted";
import { createAdminClient } from "@/lib/supabase/admin";
import { chunks } from "@/lib/supabase/chunks";
import {
  destroyDeletedPictures,
  filesStillInUse,
  removeUnusedFilms,
  removeUploadedFile,
  restorePictures,
} from "@/lib/supabase/pictures";
import { freeSlug } from "@/lib/supabase/posts";

/** `note`: something one should know about it. */
type Result = { ok: true; note?: string } | { ok: false; error: string };
type Admin = ReturnType<typeof createAdminClient>;

function readIds(ids: unknown): string[] {
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && x !== "") : [];
}

async function inParts(
  ids: string[],
  change: (part: string[]) => PromiseLike<{ error: { message: string } | null }>
): Promise<Result> {
  for (const part of chunks(ids)) {
    const { error } = await change(part);
    if (error) return { ok: false, error: error.message };
  }
  return { ok: true };
}

/** Put deleted things back where they were. */
export async function restoreDeleted(kind: DeletedKind, rawIds: string[]): Promise<Result> {
  await requireAdmin();
  const ids = readIds(rawIds);
  if (ids.length === 0) return { ok: false, error: "nothing selected" };
  const admin = createAdminClient();
  let r: Result;
  if (kind === "photo" || kind === "astrophoto") {
    r = await restorePictures(admin, kind, ids);
  } else if (kind === "pet" || kind === "pin") {
    r = await inParts(ids, (part) => admin.from(`${kind}s`).update({ removed_at: null }).in("id", part));
  } else if (kind === "post") {
    r = await restorePosts(admin, ids);
  } else {
    return { ok: false, error: "unknown kind" };
  }
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

/** Really delete things that are already in "recently deleted". */
export async function deleteForever(kind: DeletedKind, rawIds: string[]): Promise<Result> {
  await requireAdmin();
  const ids = readIds(rawIds);
  if (ids.length === 0) return { ok: false, error: "nothing selected" };
  const admin = createAdminClient();
  let r: Result;
  if (kind === "photo" || kind === "astrophoto") {
    r = await destroyDeletedPictures(admin, kind, ids);
  } else if (kind === "pet") {
    r = await destroyDeletedPets(admin, ids);
  } else if (kind === "post") {
    r = await destroyDeletedPosts(admin, ids);
  } else if (kind === "pin") {
    r = await inParts(ids, (part) => admin.from("pins").delete().in("id", part).not("removed_at", "is", null));
  } else {
    return { ok: false, error: "unknown kind" };
  }
  if (r.ok) revalidatePath("/admin/deleted");
  return r;
}

async function restorePosts(admin: Admin, ids: string[]): Promise<Result> {
  // (Everything: `publish_at` only exists since migration 0037.)
  const { data, error } = await admin.from("blog_posts").select("*").in("id", ids);
  if (error) return { ok: false, error: error.message };
  const drafts: string[] = [];
  for (const post of data ?? []) {
    const late = missedItsTime(post);
    if (late) drafts.push(post.title as string);
    // Its address may have gone to another post in the meantime.
    const slug = await freeSlug(admin, post.slug as string, post.id as string);
    const { error: e } = await admin.from("blog_posts").update({ removed_at: null, slug, ...(late ? { published: false } : {}) }).eq("id", post.id as string);
    if (e) return { ok: false, error: e.message };
  }
  if (!drafts.length) return { ok: true };
  return { ok: true, note: `${drafts.map((t) => `“${t}”`).join(", ")} should have gone online while it was here. it’s back as a draft, so publish it when you like.` };
}

async function destroyDeletedPosts(admin: Admin, ids: string[]): Promise<Result> {
  const { data, error } = await admin
    .from("blog_posts")
    .select("id,body")
    .in("id", ids)
    .not("removed_at", "is", null);
  if (error) return { ok: false, error: error.message };
  const posts = data ?? [];
  const urls = posts.flatMap((p) => picturesIn((p.body as string) ?? ""));
  const keep = await filesStillInUse(admin, urls, { table: "blog_posts", ids: posts.map((p) => p.id as string) });
  for (const post of posts) {
    const { error: e } = await admin.from("blog_posts").delete().eq("id", post.id as string);
    if (e) return { ok: false, error: e.message };
  }
  // Only pictures that were uploaded for a post; the library is its own thing.
  for (const url of urls) if (!keep.has(url) && /\/photos\/blog\//.test(url)) await removeUploadedFile(admin, url);
  await removeUnusedFilms(admin, posts.flatMap((p) => filmsIn((p.body as string) ?? "")));
  return { ok: true };
}

async function destroyDeletedPets(admin: Admin, ids: string[]): Promise<Result> {
  const { data: pets, error } = await admin
    .from("pets")
    .select("id,image_url")
    .in("id", ids)
    .not("removed_at", "is", null);
  if (error) return { ok: false, error: error.message };
  const urls = (pets ?? []).map((p) => p.image_url as string | null).filter((u): u is string => !!u);
  const keep = await filesStillInUse(admin, urls, { table: "pets", ids: (pets ?? []).map((p) => p.id as string) });
  for (const pet of pets ?? []) {
    const { error: e } = await admin.from("pets").delete().eq("id", pet.id as string);
    if (e) return { ok: false, error: e.message };
    // The pet's photo album is an ordinary album and stays.
    if (pet.image_url && !keep.has(pet.image_url as string)) await removeUploadedFile(admin, pet.image_url as string);
  }
  return { ok: true };
}
