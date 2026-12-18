import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";
import { posts } from "@/content/blog/posts";
import { listAlbums } from "@/lib/supabase/albums";

// Public pages, blog posts and (visible) albums.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const pages = ["", "/photos", "/astronomy", "/explore", "/divination", "/bio", "/blog", "/meals", "/pets"].map(
    (p) => ({ url: base + p, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })
  );
  const blog = posts.map((p) => ({ url: `${base}/blog/${p.slug}`, lastModified: new Date(p.date + "T00:00:00Z"), priority: 0.6 }));
  const [photoAlbums, astroAlbums] = await Promise.all([listAlbums("photos"), listAlbums("astrophotos")]);
  const albums = [
    ...photoAlbums.filter((a) => !a.hidden).map((a) => `${base}/photos/album/${encodeURIComponent(a.slug)}`),
    ...astroAlbums.filter((a) => !a.hidden).map((a) => `${base}/astronomy/album/${encodeURIComponent(a.slug)}`),
  ].map((url) => ({ url, priority: 0.5 }));
  return [...pages, ...blog, ...albums];
}
