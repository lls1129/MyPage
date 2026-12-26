import { cache } from "react";
import { BIO_KEY, readBio, type Bio } from "../bio";
import { MUSIC_KEY, readMusic, type Music } from "../music";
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

/** The admin's own order of a library's albums: their ids. Albums that
 *  aren't in it come after the others, by name. */
export const albumOrderKey = (library: SortableLibrary) => `${library}_album_order`;

/** When the admin last made a backup (/admin/backup). */
export const LAST_BACKUP = "last_backup";
export async function getLastBackup(): Promise<Date | null> {
  const value = await getSetting<string>(LAST_BACKUP);
  const date = new Date(typeof value === "string" ? value : NaN);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** What the bio page and its tile on the home page say. */
export const getBio = cache(async (): Promise<Bio> => readBio(await getSetting(BIO_KEY)));

// ---- settings every page needs ------------------------------------------

/** Temporary "what's new" tab (app/whats-new). Missing = on. */
export const WHATS_NEW_KEY = "whats_new_tab";

export type ShellSettings = {
  /** Admin's default look (lib/theme.ts normalizes it). */
  siteStyle: unknown;
  /** Show the temporary "new ✦" tab + page to visitors. */
  whatsNew: boolean;
  /** What the player in the corner plays. */
  music: Music;
};

const NOTHING: ShellSettings = { siteStyle: null, whatsNew: false, music: { shown: false, tunes: false, songs: [] } };

/**
 * The root layout and the page shell both need a setting on every page;
 * `cache` makes that one query per request instead of one each.
 */
export const getShellSettings = cache(async (): Promise<ShellSettings> => {
  const { configured } = readSupabaseEnv();
  if (!configured) return { siteStyle: null, whatsNew: true, music: readMusic(null) };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("app_settings")
      .select("key,value")
      .in("key", ["site_style", WHATS_NEW_KEY, MUSIC_KEY]);
    // Can't tell → keep the default look and keep the tab and the music out
    // of sight (the admin may have hidden them on purpose).
    if (error || !data) return NOTHING;
    const map = new Map(data.map((r) => [r.key as string, r.value as unknown]));
    return {
      siteStyle: map.get("site_style") ?? null,
      whatsNew: map.get(WHATS_NEW_KEY) !== false,
      music: readMusic(map.get(MUSIC_KEY)),
    };
  } catch {
    return NOTHING;
  }
});
