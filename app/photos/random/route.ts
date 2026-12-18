import { NextResponse, type NextRequest } from "next/server";
import { listPhotos } from "@/lib/supabase/photos";

// "Surprise me": redirect to a random visible photo, opened in the
// lightbox (/photos?photo=<id> also follows the photo into its album).
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const r = await listPhotos();
  const pool = r.kind === "ok" ? r.photos.filter((p) => !p.hidden) : [];
  const url = new URL("/photos", req.url);
  if (pool.length > 0) {
    const pick = pool[Math.floor(Math.random() * pool.length)];
    url.searchParams.set("photo", pick.id);
  }
  return NextResponse.redirect(url, { status: 307, headers: { "Cache-Control": "no-store" } });
}
