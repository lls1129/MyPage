"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth";
import { forgetFiles } from "@/lib/supabase/pictures";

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
