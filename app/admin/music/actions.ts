"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { isOwnSong, MUSIC_KEY, readMusic, type Music } from "@/lib/music";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { removeUploadedFile } from "@/lib/supabase/pictures";

type Failed = { ok: false; error: string };
/** Songs live beside the films: that bucket takes MP4 files, and there's no
 *  need for one more. */
const BUCKET = "videos";
const CHANGED = "the music was changed somewhere else in the meantime. reload this page.";

export async function signSongUpload(): Promise<{ ok: true; path: string; token: string; url: string } | Failed> {
  await requireAdmin();
  if (!isAdminConfigured()) return { ok: false, error: "the server isn’t set up for saving." };
  const storage = createAdminClient().storage.from(BUCKET);
  const path = `music/${crypto.randomUUID()}.mp4`;
  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error) return { ok: false, error: /bucket not found|related resource/i.test(error.message) ? "run migration 0036_videos.sql in supabase first: songs are kept beside the videos." : error.message };
  return { ok: true, path, token: data.token, url: storage.getPublicUrl(path).data.publicUrl };
}

/** `base`: the version this was changed from (null: never saved). */
export async function saveMusic(input: Music, base: string | null): Promise<{ ok: true; music: Music; updatedAt: string } | Failed> {
  await requireAdmin();
  if (!isAdminConfigured()) return { ok: false, error: "the server isn’t set up for saving." };
  const music = readMusic(input);
  const admin = createAdminClient();
  const { data: old, error: readError } = await admin.from("app_settings").select("value,updated_at").eq("key", MUSIC_KEY).maybeSingle();
  if (readError) return { ok: false, error: readError.message };
  if ((old?.updated_at ?? null) !== base) return { ok: false, error: CHANGED };

  // (Only on top of the version that was just read, if two save at once.)
  const settings = admin.from("app_settings");
  const row = { value: music, updated_at: new Date().toISOString() };
  const { data, error } = await (old ? settings.update(row).eq("key", MUSIC_KEY).eq("updated_at", old.updated_at) : settings.insert({ key: MUSIC_KEY, ...row }))
    .select("updated_at")
    .maybeSingle();
  if (error && error.code !== "23505") return { ok: false, error: error.message };
  if (!data) return { ok: false, error: CHANGED };

  const stay = new Set(music.songs.map((s) => s.url));
  for (const { url } of readMusic(old?.value).songs) if (!stay.has(url)) await removeUploadedFile(admin, url);
  revalidatePath("/", "layout");
  return { ok: true, music, updatedAt: data.updated_at as string };
}

/** The upload broke off, or the song couldn't be added to the list. */
export async function forgetSong(url: string): Promise<void> {
  await requireAdmin();
  if (typeof url !== "string" || !isOwnSong(url)) return;
  const admin = createAdminClient();
  const { data, error } = await admin.from("app_settings").select("value").eq("key", MUSIC_KEY).maybeSingle();
  if (!error && !readMusic(data?.value).songs.some((s) => s.url === url)) await removeUploadedFile(admin, url);
}
