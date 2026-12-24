import { readSupabaseEnv } from "./env";

/**
 * Send a file straight to Storage, to the place one of the sign…Upload
 * actions handed out. Supabase's own code (about 60 KB) is fetched with the
 * first upload, so visitors never download it.
 */
export async function sendToStorage(
  bucket: string,
  place: { path: string; token: string },
  file: Blob
): Promise<void> {
  const { url, anonKey, configured } = readSupabaseEnv();
  if (!configured) {
    throw new Error(
      "Supabase env vars missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }
  const { createBrowserClient } = await import("@supabase/ssr");
  const { error } = await createBrowserClient(url!, anonKey!)
    .storage.from(bucket)
    .uploadToSignedUrl(place.path, place.token, file, { contentType: file.type });
  if (error) throw new Error(error.message);
}
