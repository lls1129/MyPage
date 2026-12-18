"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeStyle, type SiteStyle } from "@/lib/theme";

/** Admin: make a style the default every visitor sees (until they pick
 *  their own in the style picker). */
export async function setSiteStyle(style: SiteStyle): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin();
  const value = normalizeStyle(style);
  const admin = createAdminClient();
  const { error } = await admin
    .from("app_settings")
    .upsert({ key: "site_style", value, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
