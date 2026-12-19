"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { WHATS_NEW_KEY } from "@/lib/supabase/settings";

/** Admin: show or hide the temporary "new ✦" tab (and its page) for
 *  every visitor. */
export async function setWhatsNewVisible(
  visible: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin();
  const admin = createAdminClient();
  const { error } = await admin
    .from("app_settings")
    .upsert({ key: WHATS_NEW_KEY, value: visible === true, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
