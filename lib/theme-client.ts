"use client";

import { isDarkTheme, STYLE_COOKIES, THEMES, normalizeStyle, type SiteStyle } from "./theme";

const YEAR = 60 * 60 * 24 * 365;

/** Fired on window whenever the page's style changes (any picker). */
export const STYLE_EVENT = "mw-style";

/** The style the page is showing right now (from <html data-…>). */
export function currentStyle(): SiteStyle {
  const d = document.documentElement.dataset;
  return normalizeStyle({ theme: d.theme, script: d.scriptFont, body: d.bodyFont, effect: d.effect, corners: d.corners });
}

/** The site-wide default (admin's choice), as the server sent it. */
export function siteDefaultStyle(): SiteStyle {
  try {
    return normalizeStyle(JSON.parse(document.documentElement.dataset.siteDefault ?? "null"));
  } catch {
    return normalizeStyle(null);
  }
}

/** Put a style on the page (no cookies). */
function paint(next: SiteStyle) {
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
  window.dispatchEvent(new Event(STYLE_EVENT));
}

/** The phone's own bars go dark with something dark that fills the screen,
 *  until the returned function is called. (Safari 26 does it by itself.) */
export function darkBars(): () => void {
  const meta = document.querySelector('meta[name="theme-color"]');
  const before = meta?.getAttribute("content");
  meta?.setAttribute("content", "#0F0D2E");
  return () => {
    if (before) meta?.setAttribute("content", before);
  };
}

/** Apply instantly (no reload) and remember in cookies so the server
 *  renders the same style on the next page load. */
export function applyStyle(patch: Partial<SiteStyle>) {
  const next = { ...currentStyle(), ...patch };
  paint(next);
  for (const k of Object.keys(patch) as (keyof SiteStyle)[]) {
    document.cookie = `${STYLE_COOKIES[k]}=${encodeURIComponent(next[k])}; path=/; max-age=${YEAR}; samesite=lax`;
  }
}

/** Forget this visitor's picks and show the site default again. Painted
 *  here rather than left to a server refresh: React only re-applies the
 *  <html> attributes it believes changed, and it never saw our edits. */
export function resetStyle() {
  for (const name of Object.values(STYLE_COOKIES)) {
    document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
  }
  paint(siteDefaultStyle());
}

/** After the admin saves a new site default, keep this page's copy of it
 *  current (so "site default" resets to the new one without a reload). */
export function rememberSiteDefault(style: SiteStyle) {
  document.documentElement.dataset.siteDefault = JSON.stringify(style);
}
