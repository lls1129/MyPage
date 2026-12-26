import type { NextConfig } from "next";
import createMDX from "@next/mdx";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

const nextConfig: NextConfig = {
  // `npm test` builds into its own folder: that build talks to a stand-in
  // backend and must never be started as the real site.
  distDir: process.env.TEST_BUILD ? ".next-test" : ".next",
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  // Thumbnails / grid tiles go through the built-in optimizer
  // (lib/image-url.ts) instead of shipping multi-MB originals to every
  // visitor. Only public objects from this site's own Supabase project
  // are allowed: "*.supabase.co" would let anyone's project run its
  // pictures through our optimizer (and our image quota). Storage file
  // names are random UUIDs that never change, so a long cache is safe.
  images: {
    remotePatterns: [
      ...(supabaseUrl
        ? [
            {
              protocol: "https" as const,
              hostname: new URL(supabaseUrl).hostname,
              pathname: "/storage/v1/object/public/**",
            },
          ]
        : []),
      // Meal + pin thumbnails from Wikipedia / TheMealDB: proxying them
      // also stops Wikimedia's third-party cookies reaching visitors.
      { protocol: "https", hostname: "upload.wikimedia.org", pathname: "/wikipedia/**" },
      { protocol: "https", hostname: "thumb.wikimedia.org", pathname: "/wikipedia/**" },
      { protocol: "https", hostname: "www.themealdb.com", pathname: "/images/**" },
    ],
    qualities: [75],
    minimumCacheTTL: 2678400, // 31 days
  },
  // The explorer's maps and the tunes. A changed one gets a new folder
  // (app/explore/surfaces.ts, lib/music.ts).
  async headers() {
    const headers = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];
    return ["/globe/:file*", "/music/:file*", "/face/:file*"].map((source) => ({ source, headers }));
  },
  experimental: {
    serverActions: {
      // Photo uploads via Server Action need headroom. Default is 1MB which
      // rejects ordinary phone photos. Vercel Hobby tier may impose its own
      // ~4.5MB platform limit; if we hit that on prod we'll switch to a
      // signed-upload-URL flow that bypasses our server.
      bodySizeLimit: "25mb",
    },
    // Next 16's proxy (was: middleware) has its own request-body cap (10MB
    // default) that fires before the Server Action limit even matters.
    proxyClientMaxBodySize: "25mb",
  },
};

const withMDX = createMDX({
  extension: /\.(md|mdx)$/,
});

export default withMDX(nextConfig);
