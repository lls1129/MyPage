import { readSupabaseEnv } from "./env";
import { createClient } from "./server";

export type ExplorePinMode = "inline" | "popup";
export type PinDisplayMode = "dot" | "card";
export type CardPhotoMode = "on-select" | "always";

export async function getSetting<T = unknown>(
  key: string
): Promise<T | null> {
  const { configured } = readSupabaseEnv();
  if (!configured) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", key)
      .maybeSingle();
    if (error) return null;
    return (data?.value as T) ?? null;
  } catch {
    return null;
  }
}

export async function getExplorePinMode(): Promise<ExplorePinMode> {
  const value = await getSetting<ExplorePinMode>("explore_pin_mode");
  return value === "popup" ? "popup" : "inline";
}

export async function getPinDisplayMode(): Promise<PinDisplayMode> {
  const value = await getSetting<PinDisplayMode>("explore_pin_display");
  return value === "card" ? "card" : "dot";
}

export async function getCardPhotoMode(): Promise<CardPhotoMode> {
  const value = await getSetting<CardPhotoMode>("explore_card_photo");
  return value === "always" ? "always" : "on-select";
}

// Controls whether non-admin visitors see the "✿ on my list" pool filter
// and the matching public pill on meals the admin has marked. Default true
// (option A — share my taste). Admin can flip to false for privacy.
export async function getMealsListPublic(): Promise<boolean> {
  const value = await getSetting<boolean>("meals_list_public");
  return value !== false;
}

// Same idea for the "♥ favorites" pool and public pill.
export async function getMealsFavoritesPublic(): Promise<boolean> {
  const value = await getSetting<boolean>("meals_favorites_public");
  return value !== false;
}

// Site-wide grid order for each image library. Admin picks it from the
// grid's sort menu and visitors see the same order (previously the
// choice lived in the admin's localStorage, so a hand-arranged
// "manual" order was never shown to visitors).
export type GridSortMode = "uploaded" | "taken" | "caption" | "manual";
export type SortableLibrary = "photos" | "astrophotos";

export function isGridSortMode(v: unknown): v is GridSortMode {
  return v === "uploaded" || v === "taken" || v === "caption" || v === "manual";
}

export async function getGridSort(library: SortableLibrary): Promise<GridSortMode> {
  const value = await getSetting<string>(`${library}_sort`);
  return isGridSortMode(value) ? value : "uploaded";
}
