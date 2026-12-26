"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth";
import { stillOf } from "@/lib/blog";
import { forgetFiles } from "@/lib/supabase/pictures";
import { storageRefFromUrl } from "@/lib/supabase/storage-utils";

const BUCKET = "photos";
const VIDEOS = "videos";

export type SignedUploadResult =
  | { ok: true; path: string; token: string; publicUrl: string }
  | { ok: false; error: string };

/** `folder`: for pictures that belong to a page and not to the library. */
export async function signPhotoUpload(
  ext: string,
  folder?: "blog" | "bio"
): Promise<SignedUploadResult> {
  await requireAdmin();
  if (!isAdminConfigured()) {
    return { ok: false, error: "Server admin Supabase env not configured." };
  }
  const safeExt = /^[a-z0-9]+$/i.test(ext) ? ext.toLowerCase() : "jpg";
  const inFolder = folder === "blog" || folder === "bio" ? `${folder}/` : "";
  const path = `${inFolder}${crypto.randomUUID()}.${safeExt}`;
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(BUCKET)
    .createSignedUploadUrl(path);
  if (error) return { ok: false, error: error.message };
  const { data: pub } = admin.storage.from(BUCKET).getPublicUrl(path);
  return { ok: true, path, token: data.token, publicUrl: pub.publicUrl };
}

/** A place for the film of a video. */
export async function signVideoUpload(): Promise<SignedUploadResult> {
  await requireAdmin();
  if (!isAdminConfigured()) return { ok: false, error: "Server admin Supabase env not configured." };
  const storage = createAdminClient().storage.from(VIDEOS);
  const path = `${crypto.randomUUID()}.mp4`;
  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error) return { ok: false, error: error.message };
  return { ok: true, path, token: data.token, publicUrl: storage.getPublicUrl(path).data.publicUrl };
}

/** For a video in a post: a place for the still from it, which has the film's
 *  name (`stillOf`), and one for the film, unless it's on the site already.
 *  Null for what is there. */
export async function signPostVideo(
  there: string | null
): Promise<{ ok: true; url: string; film: { path: string; token: string } | null; still: { path: string; token: string } | null } | { ok: false; error: string }> {
  await requireAdmin();
  if (!isAdminConfigured()) return { ok: false, error: "Server admin Supabase env not configured." };
  const { storage } = createAdminClient();
  const path = `blog/${crypto.randomUUID()}.mp4`;
  const url = there ?? storage.from(VIDEOS).getPublicUrl(path).data.publicUrl;
  const still = stillOf(url);
  const place = still && storageRefFromUrl(still);
  if (!place || new URL(url).origin !== new URL(storage.from(VIDEOS).getPublicUrl(path).data.publicUrl).origin) {
    return { ok: false, error: "that isn’t a video of this site." };
  }
  const [film, picture] = await Promise.all([
    there ? null : storage.from(VIDEOS).createSignedUploadUrl(path),
    storage.from(BUCKET).createSignedUploadUrl(place.key),
  ]);
  if (film?.error) return { ok: false, error: film.error.message };
  // Another post shows the same video: then its still is there, too.
  if (picture.error && !/already exists/i.test(picture.error.message)) return { ok: false, error: picture.error.message };
  return {
    ok: true,
    url,
    film: film && { path, token: film.data.token },
    still: picture.data && { path: place.key, token: picture.data.token },
  };
}

/** The upload broke off: what has already arrived shouldn't stay behind. */
export async function forgetUpload(picture: string | null, film: string | null): Promise<void> {
  await requireAdmin();
  await forgetFiles(createAdminClient(), picture, film);
}

export type PhotoMetadata = {
  storagePath: string;
  imageUrl: string;
  caption: string;
  tags: string[];
  takenAt: string | null;
  width: number | null;
  height: number | null;
  albumId: string | null;
  /** When true, photo is created hidden — admin can unhide later
   *  from /photos. Defaults to false (visible) when omitted. */
  hidden?: boolean;
  /** For a video: the film. The picture is a still from it. */
  film?: { path: string; url: string; seconds: number } | null;
};

export async function insertPhotoRow(
  meta: PhotoMetadata
): Promise<
  { ok: true; id: string } | { ok: false; error: string }
> {
  await requireAdmin();
  const admin = createAdminClient();
  const { film } = meta;
  const { data, error } = await admin
    .from("photos")
    .insert({
      image_url: meta.imageUrl,
      caption: meta.caption?.trim() ?? "",
      tags: meta.tags ?? [],
      taken_at: meta.takenAt,
      width: meta.width,
      height: meta.height,
      album_id: meta.albumId,
      hidden: meta.hidden ?? false,
      ...(film ? { video_url: film.url, video_seconds: film.seconds } : {}),
    })
    .select("id")
    .single();
  if (error || !data) {
    await admin.storage.from(BUCKET).remove([meta.storagePath]);
    if (film) await admin.storage.from(VIDEOS).remove([film.path]);
    return {
      ok: false,
      error: error?.message ?? "insert returned no row",
    };
  }
  revalidatePath("/photos");
  if (meta.albumId) revalidatePath(`/photos/album/[slug]`, "page");
  return { ok: true, id: data.id as string };
}
