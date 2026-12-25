"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { placeTitle, type Location } from "@/lib/astronomy/location";
import { BORTLE, SKY_STORAGE_KEY } from "@/lib/astronomy/bortle";
import type { SkyBrightness } from "@/lib/astronomy/sky-brightness";
import { Icon } from "../components/Icon";

type GeocodeHit = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
  country?: string;
  admin1?: string;
};

const STORAGE_KEY = "myworld:astronomy:location:v1";

function readSavedSky(): string | null {
  try {
    const v = window.localStorage.getItem(SKY_STORAGE_KEY);
    return v && /^[1-9]$/.test(v) ? v : null;
  } catch {
    return null;
  }
}

function saveSky(sky: string | null) {
  try {
    if (sky) window.localStorage.setItem(SKY_STORAGE_KEY, sky);
    else window.localStorage.removeItem(SKY_STORAGE_KEY);
  } catch {
    // storage blocked — the URL still carries it
  }
}

function readSavedLocation(): Location | null {
  try {
    const loc = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Location | null;
    return loc &&
      typeof loc.lat === "number" &&
      typeof loc.lon === "number" &&
      typeof loc.name === "string" &&
      typeof loc.timezone === "string"
      ? loc
      : null;
  } catch {
    return null;
  }
}

function locationToParams(loc: Location, sky: string | null): URLSearchParams {
  const p = new URLSearchParams({
    lat: loc.lat.toFixed(4),
    lon: loc.lon.toFixed(4),
    tz: loc.timezone,
    name: loc.name,
  });
  if (sky) p.set("sky", sky);
  return p;
}

function describeHit(hit: GeocodeHit): string {
  const parts = [hit.name, hit.admin1, hit.country].filter(Boolean);
  return parts.join(", ").toLowerCase();
}

export function LocationPicker({
  current,
  bortle,
  sky,
}: {
  current: Location;
  /** The visitor's own estimate, if they picked one. */
  bortle: number | null;
  /** What the light pollution atlas says about this place. */
  sky: SkyBrightness | null;
}) {
  const router = useRouter();
  const params = useSearchParams();

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [geoState, setGeoState] = useState<"idle" | "loading" | "denied" | "unsupported">("idle");
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // First-load restore: if the URL says nothing about the place or sky and
  // something is saved from a previous session, swap to it silently.
  useEffect(() => {
    if (params?.get("lat") || params?.get("sky")) return;
    const loc = readSavedLocation();
    const savedSky = readSavedSky();
    // (Whoever came for one part of the page, like #moon, stays there.)
    if (loc || savedSky) router.replace(`/astronomy?${locationToParams(loc ?? current, savedSky).toString()}${window.location.hash}`, { scroll: false });
    // Run only once on mount; the searchParams check above guards against loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyLocation(loc: Location) {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
    }
    // An own estimate was about the old place; look the new one up.
    saveSky(null);
    router.push(`/astronomy?${locationToParams(loc, null).toString()}`);
    setQuery("");
    setResults([]);
  }

  function useMyLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoState("unsupported");
      return;
    }
    setGeoState("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoState("idle");
        // Browser tz is a reasonable proxy for the user's coords.
        const tz =
          Intl.DateTimeFormat().resolvedOptions().timeZone ||
          current.timezone;
        applyLocation({
          name: "my location",
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          timezone: tz,
        });
      },
      () => {
        setGeoState("denied");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 }
    );
  }

  function refresh() {
    router.refresh();
  }

  function applySky(value: string) {
    const own = /^[1-9]$/.test(value) ? value : null;
    saveSky(own);
    router.push(`/astronomy?${locationToParams(current, own).toString()}`);
  }

  // Debounced geocoding search.
  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounce.current = setTimeout(async () => {
      try {
        const url =
          `https://geocoding-api.open-meteo.com/v1/search` +
          `?name=${encodeURIComponent(q)}&count=5&language=en&format=json`;
        const res = await fetch(url);
        const data = await res.json();
        setResults(Array.isArray(data?.results) ? data.results : []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, [query]);

  return (
    <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-4 md:p-5 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 justify-between">
        <p className="text-sm font-semibold text-pink-800">
          <Icon name="place" /> {placeTitle(current.name)}
          <span className="text-xs text-lavender-600 font-medium ml-2 whitespace-nowrap">
            {current.lat.toFixed(2)}°, {current.lon.toFixed(2).replace("-", "−")}°
          </span>
        </p>
        <div className="flex min-w-0 items-center gap-2 max-sm:w-full">
          <label className="flex min-w-0 flex-1 items-center gap-1.5 text-xs font-semibold text-pink-800">
            <span title="how bright the night sky is here (higher = darker) — sets how faint tonight's deep-sky targets can be">
              sky
            </span>
            <select
              value={bortle ?? ""}
              onChange={(e) => applySky(e.target.value)}
              className="min-w-0 flex-1 rounded-pill bg-white border border-pink-100 hover:border-pink-200 pl-3 py-1.5 text-xs text-pink-800 focus:outline-none"
            >
              <option value="">
                {sky ? `looked up · ${sky.mag.toFixed(1)} mag/arcsec²` : "not known here"}
              </option>
              <optgroup label="your own estimate">
                {BORTLE.map((b) => (
                  <option key={b.bortle} value={b.bortle}>
                    bortle {b.bortle} · {b.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <button
            type="button"
            onClick={refresh}
            title="look everything up again"
            aria-label="refresh"
            className="lift flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-pink-800 border border-pink-100 hover:border-pink-200 text-sm font-semibold"
          >
            ↻
          </button>
        </div>
      </div>

      <div className="relative">
        <div className="flex gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="search a city…"
            aria-label="search a city"
            className="min-w-0 flex-1 bg-pink-50 border border-pink-100 rounded-sm px-3 py-2 text-[16px] sm:text-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-200"
          />
          <button
            type="button"
            onClick={useMyLocation}
            disabled={geoState === "loading"}
            className="lift shrink-0 rounded-pill bg-pink-200 text-white border border-pink-200 shadow-soft hover:border-pink-400 px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60"
          >
            {geoState === "loading" ? "locating…" : "use my location"}
          </button>
        </div>
        {results.length > 0 ? (
          <ul className="absolute z-10 mt-1 left-0 right-0 max-h-64 overflow-auto bg-white border border-pink-100 rounded-md shadow-soft">
            {results.map((hit) => (
              <li key={hit.id}>
                <button
                  type="button"
                  onClick={() =>
                    applyLocation({
                      name: describeHit(hit),
                      lat: hit.latitude,
                      lon: hit.longitude,
                      timezone: hit.timezone,
                    })
                  }
                  className="w-full text-left px-3 py-2 text-sm text-ink hover:bg-pink-50"
                >
                  <span className="capitalize">{hit.name}</span>
                  {hit.admin1 ? (
                    <span className="text-lavender-600">, {hit.admin1}</span>
                  ) : null}
                  {hit.country ? (
                    <span className="text-lavender-600">, {hit.country}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : query.length >= 2 && !searching ? (
          <p className="text-xs text-lavender-600 mt-1">no matches.</p>
        ) : null}
      </div>

      {geoState === "denied" ? (
        <p className="text-xs text-pink-600">
          location permission denied. you can still search for a city above.
        </p>
      ) : null}
      {geoState === "unsupported" ? (
        <p className="text-xs text-pink-600">
          your browser doesn&apos;t expose geolocation. search instead.
        </p>
      ) : null}
    </div>
  );
}
