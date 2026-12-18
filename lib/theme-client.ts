"use client";

import { isDarkTheme, STYLE_COOKIES, THEMES, normalizeStyle, type SiteStyle } from "./theme";

const YEAR = 60 * 60 * 24 * 365;

/** The style the page is showing right now (from <html data-…>). */
export function currentStyle(): SiteStyle {
  const d = document.documentElement.dataset;
  return normalizeStyle({ theme: d.theme, script: d.scriptFont, body: d.bodyFont, effect: d.effect, corners: d.corners });
}

/** Apply instantly (no reload) and remember in cookies so the server
 *  renders the same style on the next page load. */
export function applyStyle(patch: Partial<SiteStyle>) {
  const next = { ...currentStyle(), ...patch };
  const html = document.documentElement;
  html.classList.add("theme-switching");
  html.dataset.theme = next.theme;
  html.dataset.scriptFont = next.script;
  html.dataset.bodyFont = next.body;
  html.dataset.effect = next.effect;
  html.dataset.corners = next.corners;
  html.style.colorScheme = isDarkTheme(next.theme) ? "dark" : "light";
  const bar = THEMES.find((t) => t.id === next.theme)?.swatch[0];
  const meta = document.querySelector('meta[name="theme-color"]');
  if (bar && meta) meta.setAttribute("content", bar);
  window.setTimeout(() => html.classList.remove("theme-switching"), 400);
  for (const k of Object.keys(patch) as (keyof SiteStyle)[]) {
    document.cookie = `${STYLE_COOKIES[k]}=${encodeURIComponent(next[k])}; path=/; max-age=${YEAR}; samesite=lax`;
  }
}

/** Forget this visitor's picks (back to the site default). */
export function clearStyleCookies() {
  for (const name of Object.values(STYLE_COOKIES)) {
    document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
  }
}
