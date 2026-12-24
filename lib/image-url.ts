// Resized image URLs via Next's image optimizer (/_next/image).
//
// Rewrites this project's public Supabase Storage objects plus
// Wikimedia / TheMealDB thumbnails (all listed in
// images.remotePatterns, next.config.ts); anything else — seed images,
// blob: previews — is returned as-is.
// Widths must be in Next's default deviceSizes ∪ imageSizes.

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const STORAGE = SUPABASE_URL.startsWith("https://")
  ? new URL("/storage/v1/object/public/", SUPABASE_URL).href
  : null;
const THUMBNAILS =
  /^https:\/\/(?:(?:upload|thumb)\.wikimedia\.org\/wikipedia\/|www\.themealdb\.com\/images\/)/i;
const WIDTHS = [32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];

function snap(w: number): number {
  return WIDTHS.find((x) => x >= w) ?? 3840;
}

export function isOptimizable(url: string | null | undefined): boolean {
  if (!url) return false;
  return (STORAGE !== null && url.startsWith(STORAGE)) || THUMBNAILS.test(url);
}

/** Single resized URL at (at least) `width` CSS px × 1 — pass the
 *  rendered width × device pixel ratio you want to cover. */
export function optimizedSrc(url: string, width: number): string {
  if (!isOptimizable(url)) return url;
  return `/_next/image?url=${encodeURIComponent(url)}&w=${snap(width)}&q=75`;
}

/** srcset for responsive images; pair with a `sizes` attribute. */
export function optimizedSrcSet(
  url: string,
  widths: number[] = [384, 640, 828, 1080, 1920]
): string | undefined {
  if (!isOptimizable(url)) return undefined;
  return Array.from(new Set(widths.map(snap)))
    .map((w) => `/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=75 ${w}w`)
    .join(", ");
}
