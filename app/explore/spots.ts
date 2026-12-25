// Finding a spot by its name: on Earth by asking OpenStreetMap, on the Moon
// in this site's own list. For the admin's browser.

import { LUNAR_FEATURES } from "@/lib/astronomy/lunar-features";
import { matcher } from "@/lib/match";
import type { PinBody } from "@/lib/supabase/pins";

export type Spot = {
  body: PinBody;
  name: string;
  /** To tell it from others of that name: "California, United States". */
  about: string;
  lat: number;
  lon: number;
};

export type PinChoice = { id: string; body: PinBody; name: string; lat: number; lon: number; photo_ids: string[] };

const RAD = Math.PI / 180;
const RADIUS_KM = { earth: 6371, moon: 1737.4 };

export function kmBetween(a: Pick<Spot, "body" | "lat" | "lon">, b: Pick<Spot, "body" | "lat" | "lon">): number {
  if (a.body !== b.body) return Infinity;
  const half = (x: number) => Math.sin((x * RAD) / 2) ** 2;
  const h = half(a.lat - b.lat) + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * half(a.lon - b.lon);
  return 2 * RADIUS_KM[a.body] * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function findOnMoon(question: string): Spot[] {
  const matches = matcher(question);
  const byName = LUNAR_FEATURES.filter((f) => matches(f.name));
  // The notes know the English names: "Sea of Tranquility".
  const byNote = LUNAR_FEATURES.filter((f) => !byName.includes(f) && matches(f.note));
  return [...byName, ...byNote].slice(0, 4).map(({ name, type, lat, lon }) => ({ body: "moon", name, about: `${type} on the moon`, lat, lon }));
}

type Found = {
  name?: string;
  display_name: string;
  lat: string;
  lon: string;
  importance?: number;
  address?: Record<string, string>;
};

/** Best known first. Places that are listed twice (a city and its area, both
 *  lanes of a bridge) appear once. */
export function spotsFrom(found: Found[]): Spot[] {
  const spots: Spot[] = [];
  for (const f of [...found].sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0))) {
    const a = f.address ?? {};
    const name = f.name || f.display_name.split(",")[0];
    const near = [a.city ?? a.town ?? a.village, a.state].find((x) => x && x !== name);
    const spot: Spot = {
      body: "earth",
      name,
      about: [near, a.country].filter((x) => x && x !== name).join(", "),
      lat: Number(f.lat),
      lon: Number(f.lon),
    };
    if (!spots.some((s) => s.name === name && kmBetween(s, spot) < 50)) spots.push(spot);
  }
  return spots.slice(0, 5);
}

/** Their rules: ask when somebody presses a button, never while they type. */
export async function findOnEarth(question: string): Promise<Spot[]> {
  const q = new URLSearchParams({ q: question, format: "jsonv2", addressdetails: "1", limit: "10", "accept-language": "en" });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${q}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`the place search answered ${res.status}`);
  return spotsFrom(await res.json());
}
