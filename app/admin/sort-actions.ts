"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  albumOrderKey,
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

/** The order of a library's albums, for everyone. An empty list: by name. */
export async function setAlbumOrder(library: SortableLibrary, ids: string[]) {
  await requireAdmin();
  if (library !== "photos" && library !== "astrophotos") return { ok: false as const, error: "unknown library" };
  const isId = (id: unknown) => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id);
  if (!Array.isArray(ids) || ids.length > 2000 || !ids.every(isId)) return { ok: false as const, error: "that isn’t a list of albums" };
  const { error } = await createAdminClient()
    .from("app_settings")
    .upsert({ key: albumOrderKey(library), value: [...new Set(ids)], updated_at: new Date().toISOString() });
  if (error) return { ok: false as const, error: error.message };
  revalidatePath(library === "photos" ? "/photos" : "/astronomy");
  return { ok: true as const };
}
