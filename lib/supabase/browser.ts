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

/**
 * The same for a big file, saying how far it is. Goes out as Supabase's own
 * `uploadToSignedUrl` would send it. The file never changes, so browsers may
 * keep it for a year.
 */
export function sendBigFile(
  bucket: string,
  place: { path: string; token: string },
  file: Blob,
  onProgress: (share: number) => void,
  signal?: AbortSignal
): Promise<void> {
  const { url, anonKey } = readSupabaseEnv();
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const request = new XMLHttpRequest();
    request.open("PUT", `${url}/storage/v1/object/upload/sign/${bucket}/${place.path}?token=${encodeURIComponent(place.token)}`);
    request.setRequestHeader("apikey", anonKey!);
    request.setRequestHeader("Authorization", `Bearer ${anonKey}`);
    request.setRequestHeader("x-upsert", "false");
    request.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    request.onload = () => {
      if (request.status < 300) return resolve();
      let said = "";
      try {
        said = JSON.parse(request.responseText).message;
      } catch {}
      reject(new Error(said || `the storage said no (${request.status})`));
    };
    request.onerror = () => reject(new Error("the connection broke off while uploading. try again."));
    request.onabort = () => reject(new DOMException("stopped", "AbortError"));
    signal?.addEventListener("abort", () => request.abort(), { once: true });
    const form = new FormData();
    form.append("cacheControl", "31536000");
    form.append("", file);
    request.send(form);
  });
}
