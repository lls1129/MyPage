"use server";

import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath } from "next/cache";
import type { MealStatus } from "@/lib/supabase/meals";
import { TRASH_LIMIT } from "@/lib/supabase/meals-admin";

export async function setMealsListPublic(isPublic: boolean) {
  await requireAdmin();
  const admin = createAdminClient();
  const { error } = await admin
    .from("app_settings")
    .upsert({
      key: "meals_list_public",
      value: isPublic,
      updated_at: new Date().toISOString(),
    });
  if (error) return { ok: false as const, message: error.message };
  revalidatePath("/meals");
  return { ok: true as const };
}

export async function setMealsFavoritesPublic(isPublic: boolean) {
  await requireAdmin();
  const admin = createAdminClient();
  const { error } = await admin
    .from("app_settings")
    .upsert({
      key: "meals_favorites_public",
      value: isPublic,
      updated_at: new Date().toISOString(),
    });
  if (error) return { ok: false as const, message: error.message };
  revalidatePath("/meals");
  return { ok: true as const };
}

// Payload that lets a TheMealDB snapshot ride along with a status change,
// so the meal data persists in Postgres (visible across devices) the first
// time the admin interacts with it.
export type ExternalSnapshot = {
  meal_id: string;
  name: string;
  tagline: string;
  glyph: string;
  moods: string[];
  cuisine: string;
  time_minutes: number | null;
  ingredients: string[];
  ingredients_detail: string[];
  instructions: string | null;
  image_url: string | null;
};

export type StatusPatch = {
  mealId: string;
  tried?: boolean;
  wantToTry?: boolean;
  favorited?: boolean;
  rating?: number | null;
  notes?: string | null;
  snapshot?: ExternalSnapshot;
};

export type StatusResult =
  | { ok: true; status: MealStatus }
  | { ok: false; message: string };

// Upsert per-meal status. Partial: any field left undefined is preserved
// from the existing row (or defaulted on first write). If a snapshot is
// included it's also upserted into external_meal_snapshots, with
// removed_at cleared (interacting with a meal pulls it out of trash).
export async function setMealStatus(patch: StatusPatch): Promise<StatusResult> {
  await requireAdmin();
  const admin = createAdminClient();

  if (patch.snapshot) {
    const { error: snapErr } = await admin
      .from("external_meal_snapshots")
      .upsert(
        {
          ...patch.snapshot,
          removed_at: null,
        },
        { onConflict: "meal_id" }
      );
    if (snapErr) return { ok: false, message: snapErr.message };
  }

  const { data: existing, error: fetchErr } = await admin
    .from("meal_status")
    .select("*")
    .eq("meal_id", patch.mealId)
    .maybeSingle();
  if (fetchErr) return { ok: false, message: fetchErr.message };

  const merged = {
    meal_id: patch.mealId,
    tried: patch.tried !== undefined ? patch.tried : (existing?.tried ?? false),
    want_to_try:
      patch.wantToTry !== undefined
        ? patch.wantToTry
        : (existing?.want_to_try ?? false),
    favorited:
      patch.favorited !== undefined
        ? patch.favorited
        : (existing?.favorited ?? false),
    rating:
      patch.rating !== undefined
        ? patch.rating
        : ((existing?.rating ?? null) as number | null),
    notes:
      patch.notes !== undefined
        ? patch.notes
        : ((existing?.notes ?? null) as string | null),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await admin
    .from("meal_status")
    .upsert(merged, { onConflict: "meal_id" })
    .select()
    .single();
  if (error) return { ok: false, message: error.message };

  revalidatePath("/meals");
  return { ok: true, status: data as MealStatus };
}

// Move a meal to trash by stamping removed_at. After the stamp we enforce
// the TRASH_LIMIT cap by hard-purging the oldest trashed rows across both
// tables, plus their meal_status rows. The picker only ever shows the
// top TRASH_LIMIT items in the undo panel.
export async function removeMeal(opts: {
  mealId: string;
  isExternal: boolean;
}) {
  await requireAdmin();
  const admin = createAdminClient();
  const now = new Date().toISOString();

  if (opts.isExternal) {
    const { error } = await admin
      .from("external_meal_snapshots")
      .update({ removed_at: now })
      .eq("meal_id", opts.mealId);
    if (error) return { ok: false as const, message: error.message };
  } else {
    const { error } = await admin
      .from("meals")
      .update({ removed_at: now })
      .eq("id", opts.mealId);
    if (error) return { ok: false as const, message: error.message };
  }

  // Enforce TRASH_LIMIT.
  await purgeOldestBeyondTrashLimit();
  revalidatePath("/meals");
  return { ok: true as const };
}

// Update a meal's restaurant info (migration 0028). Library meals
// only — external snapshots come from TheMealDB and don't carry
// admin-edited fields. All three columns are nullable; pass null
// to clear any individual field. Trimmed empty strings are stored
// as null so the renderer treats "empty" consistently.
export async function setMealRestaurant(opts: {
  mealId: string;
  name?: string | null;
  url?: string | null;
  location?: string | null;
}) {
  await requireAdmin();
  if (!opts.mealId)
    return { ok: false as const, message: "missing meal id" };
  const norm = (v: string | null | undefined): string | null => {
    if (v === undefined || v === null) return null;
    const t = v.trim();
    return t.length > 0 ? t : null;
  };
  const updates: Record<string, string | null> = {};
  if ("name" in opts) updates.restaurant_name = norm(opts.name);
  if ("url" in opts) updates.restaurant_url = norm(opts.url);
  if ("location" in opts)
    updates.restaurant_location = norm(opts.location);
  if (Object.keys(updates).length === 0) return { ok: true as const };
  const admin = createAdminClient();
  const { error } = await admin
    .from("meals")
    .update(updates)
    .eq("id", opts.mealId);
  if (error) return { ok: false as const, message: error.message };
  revalidatePath("/meals");
  return { ok: true as const };
}

// Update a meal's image_url. Used by the inline meal uploader to
// pin an admin-uploaded photo over the default TheMealDB / Wikipedia
// thumbnail. For now only library meals support this; the external
// snapshots get their image_url from the source and aren't editable
// inline. Passing null clears the override back to whatever the
// table defaulted to (typically empty).
export async function setMealImage(opts: {
  mealId: string;
  imageUrl: string | null;
  /** Saved TheMealDB meal (external_meal_snapshots) instead of a
   *  library meal — its stored copy gets your photo. */
  isExternal?: boolean;
}) {
  await requireAdmin();
  if (!opts.mealId)
    return { ok: false as const, message: "missing meal id" };
  const admin = createAdminClient();
  const { error } = opts.isExternal
    ? await admin
        .from("external_meal_snapshots")
        .update({ image_url: opts.imageUrl })
        .eq("meal_id", opts.mealId)
    : await admin
        .from("meals")
        .update({ image_url: opts.imageUrl })
        .eq("id", opts.mealId);
  if (error) return { ok: false as const, message: error.message };
  revalidatePath("/meals");
  return { ok: true as const };
}

export async function restoreMeal(opts: {
  mealId: string;
  isExternal: boolean;
}) {
  await requireAdmin();
  const admin = createAdminClient();
  if (opts.isExternal) {
    const { error } = await admin
      .from("external_meal_snapshots")
      .update({ removed_at: null })
      .eq("meal_id", opts.mealId);
    if (error) return { ok: false as const, message: error.message };
  } else {
    const { error } = await admin
      .from("meals")
      .update({ removed_at: null })
      .eq("id", opts.mealId);
    if (error) return { ok: false as const, message: error.message };
  }
  revalidatePath("/meals");
  return { ok: true as const };
}

// Internal: fetch all trashed rows, sort by removed_at desc, hard-delete
// anything past the TRASH_LIMIT-th. Status rows for purged ids get
// cascade-deleted (we delete by id list, not FK).
async function purgeOldestBeyondTrashLimit() {
  const admin = createAdminClient();
  const [{ data: libRows }, { data: extRows }] = await Promise.all([
    admin
      .from("meals")
      .select("id, removed_at")
      .not("removed_at", "is", null),
    admin
      .from("external_meal_snapshots")
      .select("meal_id, removed_at")
      .not("removed_at", "is", null),
  ]);
  type Entry = { id: string; removed_at: string; isExternal: boolean };
  const all: Entry[] = [
    ...(libRows ?? []).map((r) => ({
      id: r.id as string,
      removed_at: r.removed_at as string,
      isExternal: false,
    })),
    ...(extRows ?? []).map((r) => ({
      id: r.meal_id as string,
      removed_at: r.removed_at as string,
      isExternal: true,
    })),
  ].sort((a, b) => (a.removed_at < b.removed_at ? 1 : -1));

  const toPurge = all.slice(TRASH_LIMIT);
  if (toPurge.length === 0) return;

  const libIds = toPurge.filter((e) => !e.isExternal).map((e) => e.id);
  const extIds = toPurge.filter((e) => e.isExternal).map((e) => e.id);

  if (libIds.length > 0) {
    await admin.from("meals").delete().in("id", libIds);
    await admin.from("meal_status").delete().in("meal_id", libIds);
  }
  if (extIds.length > 0) {
    await admin.from("external_meal_snapshots").delete().in("meal_id", extIds);
    await admin.from("meal_status").delete().in("meal_id", extIds);
  }
}

// ---- Meal library editor (add your own meals / edit library meals) ----

export type MealInput = {
  name: string;
  tagline?: string;
  glyph?: string;
  moods?: string[];
  cuisine?: string;
  time_minutes?: number | null;
  /** Short keywords used by the ingredient filter. */
  ingredients?: string[];
  /** Full ingredient lines shown on the card ("200g udon"). */
  ingredients_detail?: string[];
  instructions?: string | null;
};

const MOOD_SET = new Set(["cozy", "light", "fast", "fancy", "spicy", "slow"]);

function cleanMealInput(input: MealInput) {
  const name = (input.name ?? "").trim();
  if (!name) return { error: "name is required" } as const;
  if (name.length > 120) return { error: "name is too long" } as const;
  const list = (v: string[] | undefined, max: number) =>
    Array.from(new Set((v ?? []).map((x) => x.trim()).filter(Boolean))).slice(0, max);
  const minutes =
    input.time_minutes === null || input.time_minutes === undefined || Number.isNaN(input.time_minutes)
      ? null
      : Math.max(0, Math.min(24 * 60, Math.round(input.time_minutes)));
  return {
    row: {
      name,
      tagline: (input.tagline ?? "").trim().slice(0, 200),
      glyph: (input.glyph ?? "").trim().slice(0, 8),
      moods: list(input.moods, 7).map((m) => m.toLowerCase()).filter((m) => MOOD_SET.has(m)),
      cuisine: (input.cuisine ?? "").trim().toLowerCase().slice(0, 40),
      time_minutes: minutes,
      ingredients: list(input.ingredients, 40).map((x) => x.toLowerCase()),
      ingredients_detail: list(input.ingredients_detail, 60),
      instructions: (input.instructions ?? "").trim() || null,
    },
  } as const;
}

export async function createMeal(input: MealInput) {
  await requireAdmin();
  const c = cleanMealInput(input);
  if ("error" in c) return { ok: false as const, message: c.error };
  const admin = createAdminClient();
  const { data, error } = await admin.from("meals").insert(c.row).select("id").single();
  if (error) return { ok: false as const, message: error.message };
  revalidatePath("/meals");
  revalidatePath("/");
  return { ok: true as const, id: data.id as string };
}

export async function updateMeal(id: string, input: MealInput) {
  await requireAdmin();
  if (!id) return { ok: false as const, message: "missing meal id" };
  const c = cleanMealInput(input);
  if ("error" in c) return { ok: false as const, message: c.error };
  const admin = createAdminClient();
  const { error } = await admin.from("meals").update(c.row).eq("id", id);
  if (error) return { ok: false as const, message: error.message };
  revalidatePath("/meals");
  revalidatePath("/");
  return { ok: true as const, id };
}
