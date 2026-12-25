import type { NextRequest } from "next/server";
import { placeName } from "@/lib/places";

// What a spot on the globe is called ("Japan", "Mare Imbrium"), for the panel
// of a pin. A page of its own because it hardly ever changes: the answer is
// kept, and an action would have to wait for the ones before it.
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const body = q.get("body");
  const lat = parseFloat(q.get("lat") ?? "");
  const lon = parseFloat(q.get("lon") ?? "");
  if ((body !== "earth" && body !== "moon") || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) {
    return new Response("body=earth|moon, lat and lon, please", { status: 400 });
  }
  const name = await placeName(body, lat, lon);
  const day = 24 * 60 * 60;
  return new Response(name, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": name ? `public, max-age=${day}, s-maxage=${30 * day}` : "no-store",
    },
  });
}
