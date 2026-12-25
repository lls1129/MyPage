// Site styles a visitor can pick (stored in cookies so the server renders
// the right look on the first paint) and the admin can set as the default
// for everyone (app_settings "site_style").
//
// Themes work by re-pointing the palette CSS variables (globals.css,
// html[data-theme=…]); fonts by swapping the font family of the script /
// body text; effects are a decorative canvas layer (EffectsLayer).

import type { IconName } from "@/app/components/Icon";

export type ThemeId = "blossom" | "lilac" | "matcha" | "peach" | "paper" | "midnight";
export type ScriptFontId = "caveat" | "dancing" | "shadows";
export type BodyFontId = "quicksand" | "nunito" | "lora";
export type EffectId = "none" | "seasonal" | "petals" | "snow" | "leaves" | "fireflies" | "hearts";
export type CornersId = "soft" | "bubbly" | "crisp";

export type SiteStyle = {
  theme: ThemeId;
  script: ScriptFontId;
  body: BodyFontId;
  effect: EffectId;
  corners: CornersId;
};

export const DEFAULT_STYLE: SiteStyle = {
  theme: "blossom",
  script: "caveat",
  body: "quicksand",
  effect: "none",
  corners: "soft",
};

/** `swatch` = [page, primary, secondary] for the picker chips. */
export const THEMES: { id: ThemeId; label: string; swatch: [string, string, string]; dark?: boolean }[] = [
  { id: "blossom", label: "blossom", swatch: ["#FBEAF0", "#D4537E", "#7F77DD"] },
  { id: "lilac", label: "lilac dusk", swatch: ["#F1EEFB", "#8A6FD6", "#D4537E"] },
  { id: "matcha", label: "matcha", swatch: ["#EEF5E9", "#6FA552", "#A07D57"] },
  { id: "peach", label: "peach sunset", swatch: ["#FEF0EA", "#EC7651", "#6C8FCF"] },
  { id: "paper", label: "paper", swatch: ["#F4F3F1", "#55514B", "#6C8FCF"] },
  { id: "midnight", label: "midnight", swatch: ["#1E1424", "#E07AA3", "#9C94EE"], dark: true },
];

export const SCRIPT_FONTS: { id: ScriptFontId; label: string; cssVar: string }[] = [
  { id: "caveat", label: "caveat", cssVar: "--font-caveat" },
  { id: "dancing", label: "dancing script", cssVar: "--font-dancing" },
  { id: "shadows", label: "shadows into light", cssVar: "--font-shadows" },
];

export const BODY_FONTS: { id: BodyFontId; label: string; cssVar: string }[] = [
  { id: "quicksand", label: "quicksand", cssVar: "--font-quicksand" },
  { id: "nunito", label: "nunito", cssVar: "--font-nunito" },
  { id: "lora", label: "lora (serif)", cssVar: "--font-lora" },
];

export const EFFECTS: { id: EffectId; label: string; glyph?: string; icon?: IconName }[] = [
  { id: "none", label: "none", glyph: "○" },
  { id: "seasonal", label: "seasonal", icon: "calendar" },
  { id: "petals", label: "petals", glyph: "✿" },
  { id: "snow", label: "snow", icon: "snow" },
  { id: "leaves", label: "leaves", icon: "leaf" },
  { id: "fireflies", label: "fireflies", glyph: "✦" },
  { id: "hearts", label: "hearts", glyph: "♡" },
];

export const CORNERS: { id: CornersId; label: string }[] = [
  { id: "soft", label: "soft" },
  { id: "bubbly", label: "bubbly" },
  { id: "crisp", label: "crisp" },
];

/** What "seasonal" shows this month (northern hemisphere). */
export function seasonalEffect(month0: number): Exclude<EffectId, "none" | "seasonal"> {
  if (month0 === 11 || month0 <= 1) return "snow";
  if (month0 <= 4) return "petals";
  if (month0 <= 7) return "fireflies";
  return "leaves";
}

export const STYLE_COOKIES = {
  theme: "mw_theme",
  script: "mw_script",
  body: "mw_body",
  effect: "mw_effect",
  corners: "mw_corners",
} as const;

const ids = {
  theme: new Set<string>(THEMES.map((t) => t.id)),
  script: new Set<string>(SCRIPT_FONTS.map((t) => t.id)),
  body: new Set<string>(BODY_FONTS.map((t) => t.id)),
  effect: new Set<string>(EFFECTS.map((t) => t.id)),
  corners: new Set<string>(CORNERS.map((t) => t.id)),
};

/** Keep only known values; anything else falls back to `base`. */
export function normalizeStyle(raw: unknown, base: SiteStyle = DEFAULT_STYLE): SiteStyle {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = <K extends keyof SiteStyle>(k: K): SiteStyle[K] =>
    (typeof o[k] === "string" && ids[k].has(o[k] as string) ? o[k] : base[k]) as SiteStyle[K];
  return {
    theme: pick("theme"),
    script: pick("script"),
    body: pick("body"),
    effect: pick("effect"),
    corners: pick("corners"),
  };
}

export function isDarkTheme(id: ThemeId): boolean {
  return THEMES.find((t) => t.id === id)?.dark === true;
}
