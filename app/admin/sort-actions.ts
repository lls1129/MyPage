"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isGridSortMode,
  type GridSortMode,
  type SortableLibrary,
} from "@/lib/supabase/settings";

// Persist the admin's grid sort as the site-wide order for a library.
export async function setGridSort(library: SortableLibrary, mode: GridSortMode) {
  await requireAdmin();
  if (library !== "photos" && library !== "astrophotos")
    return { ok: false as const, error: "unknown library" };
  if (!isGridSortMode(mode)) return { ok: false as const, error: "invalid sort" };
  const admin = createAdminClient();
  const { error } = await admin
    .from("app_settings")
    .upsert({ key: `${library}_sort`, value: mode, updated_at: new Date().toISOString() });
  if (error) return { ok: false as const, error: error.message };
  if (library === "photos") {
    revalidatePath("/photos");
    revalidatePath("/photos/album/[slug]", "page");
  } else {
    revalidatePath("/astronomy");
    revalidatePath("/astronomy/album/[slug]", "page");
  }
  return { ok: true as const };
}
