"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { BIO_KEY, linkAddress, readBio, type Bio } from "@/lib/bio";
import { createAdminClient, isAdminConfigured } from "@/lib/supabase/admin";
import { filesStillInUse, removeUploadedFile } from "@/lib/supabase/pictures";

/** `base`: the version this was written on top of (null: never saved). */
export async function saveBio(
  input: Bio,
  base: string | null
): Promise<{ ok: true; bio: Bio; updatedAt: string } | { ok: false; error: string }> {
  await requireAdmin();
  if (!isAdminConfigured()) return { ok: false, error: "the server isn’t set up for saving." };
  const wrong = Array.isArray(input?.links)
    ? input.links.find((l) => typeof l?.href === "string" && linkAddress(l.href) === null)
    : undefined;
  if (wrong) return { ok: false, error: `“${wrong.href}” isn’t a web or email address.` };

  const bio = readBio(input);
  const admin = createAdminClient();
  const { data: old, error: readError } = await admin
    .from("app_settings")
    .select("value,updated_at")
    .eq("key", BIO_KEY)
    .maybeSingle();
  if (readError) return { ok: false, error: readError.message };
  if ((old?.updated_at ?? null) !== base) {
    return { ok: false, error: "this page was changed somewhere else in the meantime. copy your text, then reload." };
  }

  const { data, error } = await admin
    .from("app_settings")
    .upsert({ key: BIO_KEY, value: bio, updated_at: new Date().toISOString() })
    .select("updated_at")
    .single();
  if (error) return { ok: false, error: error.message };

  // The picture that was there before isn't needed any more, unless
  // something else shows it. (The new one is saved, so it counts as used.)
  const before = old ? readBio(old.value).picture : null;
  if (before && before !== bio.picture && /\/photos\/bio\//.test(before)) {
    const keep = await filesStillInUse(admin, [before], { table: "app_settings", ids: [] });
    if (!keep.has(before)) await removeUploadedFile(admin, before);
  }
  revalidatePath("/", "layout");
  return { ok: true, bio, updatedAt: data.updated_at as string };
}
