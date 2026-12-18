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
