"use client";

import { useEffect, useState } from "react";

// Wikipedia image fallback for Earth pin cards that have no linked
// photo (always-photo mode). One request per pin — geosearch as a
// generator + pageimages returns nearby articles with thumbnails in a
// single call — run with low concurrency and cached per device, keyed
// by rounded coords so moving a pin slightly reuses the cache.

const CACHE_KEY = "myworld:explore:wiki-thumbs:v1";
const MAX_CONCURRENT = 3;

type Cache = Record<string, string>; // key → url ("" = nothing found)

function loadCache(): Cache {
  try {
    return JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? "{}") as Cache;
  } catch {
    return {};
  }
}
function saveCache(c: Cache) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(c));
  } catch {
    // quota / private mode — fine, just refetch next time
  }
}

export function wikiThumbKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`;
}

async function fetchThumb(lat: number, lon: number): Promise<string> {
  const url =
    "https://en.wikipedia.org/w/api.php?action=query&generator=geosearch" +
    `&ggscoord=${lat}|${lon}&ggsradius=10000&ggslimit=8` +
    "&prop=pageimages&piprop=thumbnail&pithumbsize=240&format=json&origin=*";
  try {
    const res = await fetch(url);
    if (!res.ok) return "";
    const data = (await res.json()) as {
      query?: {
        pages?: Record<string, { index?: number; thumbnail?: { source?: string } }>;
      };
    };
    const pages = Object.values(data.query?.pages ?? {})
      .filter((p) => p.thumbnail?.source)
      // generator results carry `index` in distance order
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    return pages[0]?.thumbnail?.source ?? "";
  } catch {
    return "";
  }
}

/** Returns key → thumbnail URL for the requested coords (fetching misses). */
export function useWikiThumbs(
  points: { lat: number; lon: number }[],
  enabled: boolean
): Record<string, string> {
  const [thumbs, setThumbs] = useState<Cache>({});
  const wanted = enabled
    ? Array.from(new Set(points.map((p) => wikiThumbKey(p.lat, p.lon)))).sort()
    : [];
  const wantedKey = wanted.join(";");

  useEffect(() => {
    if (!enabled || wanted.length === 0) return;
    let cancelled = false;
    const cache = loadCache();
    setThumbs((prev) => ({ ...cache, ...prev }));
    const missing = wanted.filter((k) => !(k in cache));
    if (missing.length === 0) return;

    let i = 0;
    async function worker() {
      while (!cancelled && i < missing.length) {
        const key = missing[i++];
        const [lat, lon] = key.split(",").map(Number);
        const url = await fetchThumb(lat, lon);
        if (cancelled) return;
        cache[key] = url;
        saveCache(cache);
        setThumbs((prev) => ({ ...prev, [key]: url }));
      }
    }
    for (let w = 0; w < Math.min(MAX_CONCURRENT, missing.length); w++) worker();
    return () => {
      cancelled = true;
    };
    // wantedKey captures the set of coords
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, wantedKey]);

  return thumbs;
}
