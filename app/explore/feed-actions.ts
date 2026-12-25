"use server";

import { listPhotos } from "@/lib/supabase/photos";
import SunCalc from "suncalc";
import { moonAt } from "@/lib/astronomy/moon";
import { clockTime } from "@/lib/clock";
import { fetchTonightWeather } from "@/lib/astronomy/weather";
import { latLonOf } from "@/lib/pin-position";
import { zoneAt } from "@/lib/places";
import type { Pin } from "@/lib/supabase/pins";
import {
  nearbyLunarFeatures,
  nearestLandingSites,
  type LunarHit,
} from "@/lib/astronomy/lunar-features";

export type WikiSummary = {
  title: string;
  extract: string;
  url: string;
  thumbnail: string | null;
  distanceM: number;
};

export type PinFeed =
  | { kind: "earth-travel"; articles: WikiSummary[]; guides: WikiSummary[] }
  | { kind: "earth-diary"; photoCount: number }
  | {
      kind: "earth-astronomy";
      sunset: string;
      sunrise: string;
      moonPhase: string;
      moonIllumination: number;
      cloudCoverPct: number | null;
      timezone: string;
      /** False: the zone is only a guess, so the times can be an hour or two off. */
      timezoneKnown: boolean;
      lat: number;
      lon: number;
    }
  | { kind: "moon-travel" | "moon-diary" | "moon-astronomy"; features: LunarHit[]; landings: LunarHit[] }
  | { kind: "empty" }
  | { kind: "error"; message: string };

/** Only for when the real one can't be looked up: countries choose their own. */
function approxTimezoneFromLon(lon: number): string {
  const offsetHours = Math.round(lon / 15);
  const sign = offsetHours >= 0 ? "+" : "-";
  const abs = Math.abs(offsetHours).toString().padStart(2, "0");
  return `Etc/GMT${sign === "+" ? "-" : "+"}${parseInt(abs, 10)}`;
}

// Same geosearch + REST summary flow works on any MediaWiki site with
// GeoData: Wikipedia for "what's here", Wikivoyage for travel guides.
async function fetchWikipediaNearby(
  lat: number,
  lon: number,
  limit = 3,
  host = "en.wikipedia.org"
): Promise<WikiSummary[]> {
  try {
    const geo = await fetch(
      `https://${host}/w/api.php?action=query&list=geosearch&gscoord=${lat}|${lon}&gsradius=10000&gslimit=${limit}&format=json&origin=*`,
      { next: { revalidate: 3600 } }
    );
    if (!geo.ok) return [];
    const geoData = (await geo.json()) as {
      query?: { geosearch?: { pageid: number; title: string; dist: number }[] };
    };
    const hits = geoData.query?.geosearch ?? [];
    if (hits.length === 0) return [];

    const summaries = await Promise.all(
      hits.map(async (hit) => {
        try {
          const res = await fetch(
            `https://${host}/api/rest_v1/page/summary/${encodeURIComponent(
              hit.title
            )}`,
            { next: { revalidate: 3600 } }
          );
          if (!res.ok) return null;
          const data = (await res.json()) as {
            title?: string;
            extract?: string;
            content_urls?: { desktop?: { page?: string } };
            thumbnail?: { source?: string };
          };
          const url =
            data.content_urls?.desktop?.page ??
            `https://${host}/wiki/${encodeURIComponent(hit.title)}`;
          return {
            title: data.title ?? hit.title,
            extract: data.extract ?? "",
            url,
            thumbnail: data.thumbnail?.source ?? null,
            distanceM: hit.dist,
          } satisfies WikiSummary;
        } catch {
          return null;
        }
      })
    );

    return summaries.filter((s): s is WikiSummary => s !== null);
  } catch {
    return [];
  }
}

export async function getPinFeed(pin: Pin): Promise<PinFeed> {
  try {
    const { lat, lon } = latLonOf([pin.position_x, pin.position_y, pin.position_z]);

    if (pin.body === "moon") {
      return {
        kind: `moon-${pin.type}`,
        features: nearbyLunarFeatures(lat, lon, 3),
        landings: nearestLandingSites(lat, lon, 2),
      };
    }

    if (pin.type === "travel") {
      const [articles, guides] = await Promise.all([
        fetchWikipediaNearby(lat, lon),
        fetchWikipediaNearby(lat, lon, 2, "en.wikivoyage.org"),
      ]);
      return { kind: "earth-travel", articles, guides };
    }

    if (pin.type === "diary") {
      const result = await listPhotos();
      const photoCount = result.kind === "ok" ? result.photos.length : 0;
      return { kind: "earth-diary", photoCount };
    }

    // earth astronomy
    const zone = await zoneAt(lat, lon);
    const tz = zone ?? approxTimezoneFromLon(lon);
    const location = { name: "pin", lat, lon, timezone: tz };
    const now = new Date();
    const sun = SunCalc.getTimes(now, lat, lon);
    const moon = moonAt(now, location);
    const weather = await fetchTonightWeather(location);
    return {
      kind: "earth-astronomy",
      sunset: clockTime(sun.sunset, tz),
      sunrise: clockTime(sun.sunrise, tz),
      moonPhase: moon.phaseName,
      moonIllumination: moon.illumination,
      cloudCoverPct: weather.cloudCoverPct,
      timezone: tz,
      timezoneKnown: zone !== null,
      lat,
      lon,
    };
  } catch (e) {
    return { kind: "error", message: e instanceof Error ? e.message : String(e) };
  }
}
