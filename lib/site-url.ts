// Absolute base URL for sitemap / RSS / link previews.
// NEXT_PUBLIC_SITE_URL wins (set it once the custom domain is live);
// otherwise Vercel's production URL; locally, the dev server.
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

/**
 * Where to go after signing in. The address comes from the link somebody
 * followed, which anybody could have made: only places on this site count.
 */
export function pathOnThisSite(next: string | null | undefined): string {
  const here = "http://here";
  try {
    const url = new URL(next || "/admin", here);
    // "//elsewhere.com" would lead away again; "/.//elsewhere.com" becomes that.
    if (url.origin === here && !url.pathname.startsWith("//")) return url.pathname + url.search + url.hash;
  } catch {
    // not an address at all
  }
  return "/admin";
}
