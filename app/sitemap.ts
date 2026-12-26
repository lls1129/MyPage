import type { MetadataRoute } from "next";
import { GAMES } from "@/lib/games/list";
import { siteUrl } from "@/lib/site-url";
import { listAlbums } from "@/lib/supabase/albums";
import { listPosts } from "@/lib/supabase/posts";

// Public pages, blog posts and (visible) albums.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const pages = ["", "/photos", "/camera", "/astronomy", "/explore", "/divination", "/games", ...GAMES.map((g) => `/games/${g.slug}`), "/bio", "/blog", "/meals", "/pets", "/pets/yours", "/wishes"].map(
    (p) => ({ url: base + p, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })
  );
  const [posts, photoAlbums, astroAlbums] = await Promise.all([listPosts(), listAlbums("photos"), listAlbums("astrophotos")]);
  const blog = (posts ?? []).map((p) => ({ url: `${base}/blog/${p.slug}`, lastModified: new Date(p.date + "T00:00:00Z"), priority: 0.6 }));
  const albums = [
    ...photoAlbums.filter((a) => !a.hidden).map((a) => `${base}/photos/album/${encodeURIComponent(a.slug)}`),
    ...astroAlbums.filter((a) => !a.hidden).map((a) => `${base}/astronomy/album/${encodeURIComponent(a.slug)}`),
  ].map((url) => ({ url, priority: 0.5 }));
  return [...pages, ...blog, ...albums];
}
