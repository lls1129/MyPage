"use client";

import { useEffect, useState } from "react";
import { DEFAULT_LOCATION, type Location } from "@/lib/astronomy/location";

// Shared client state for the homepage weather card + "tonight's sky"
// tile: the visitor's saved astronomy location (same localStorage key
// as /astronomy's LocationPicker and the moon strip) and one Open-Meteo
// request (keyless, CORS-enabled) shared by both cards.

const LOCATION_KEY = "myworld:astronomy:location:v1";

export function useSavedLocation(): { location: Location; ready: boolean } {
  const [location, setLocation] = useState<Location>(DEFAULT_LOCATION);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LOCATION_KEY);
      if (raw) {
        const p = JSON.parse(raw) as Location;
        if (
          p &&
          typeof p.lat === "number" &&
          typeof p.lon === "number" &&
          typeof p.timezone === "string" &&
          typeof p.name === "string"
        )
          setLocation(p);
      }
    } catch {
      // storage blocked / bad JSON → default location
    }
    setReady(true);
  }, []);
  return { location, ready };
}

export type HomeWeather = {
  tempF: number;
  code: number;
  isDay: boolean;
  /** Mean cloud cover (%) over tonight's evening hours (20:00–02:00). */
  tonightCloudPct: number | null;
};

const cache = new Map<string, Promise<HomeWeather | null>>();

function fetchHomeWeather(loc: Location): Promise<HomeWeather | null> {
  const key = `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const url =
    "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${loc.lat}&longitude=${loc.lon}` +
    "&current=temperature_2m,weather_code,is_day" +
    "&hourly=cloud_cover&forecast_days=2&timezone=auto&temperature_unit=fahrenheit";
  // Time out so the card falls back to "unavailable" instead of
  // "checking the sky…" forever when the API is unreachable.
  const p = fetch(url, { signal: AbortSignal.timeout(8000) })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d?.current) return null;
      // hourly.time is local time at the location (timezone=auto):
      // "YYYY-MM-DDTHH:00". Tonight = today 20–23h + tomorrow 00–02h.
      const times: string[] = d.hourly?.time ?? [];
      const clouds: number[] = d.hourly?.cloud_cover ?? [];
      const today = String(d.current.time ?? "").slice(0, 10);
      const vals: number[] = [];
      times.forEach((t, i) => {
        const day = t.slice(0, 10);
        const h = Number(t.slice(11, 13));
        if ((day === today && h >= 20) || (day > today && h <= 2 && vals.length < 7))
          if (typeof clouds[i] === "number") vals.push(clouds[i]);
      });
      return {
        tempF: d.current.temperature_2m,
        code: d.current.weather_code,
        isDay: d.current.is_day === 1,
        tonightCloudPct: vals.length
          ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
          : null,
      } satisfies HomeWeather;
    })
    .catch(() => null);
  cache.set(key, p);
  // Don't pin a failure for the whole session — let a later mount retry.
  p.then((w) => {
    if (!w) cache.delete(key);
  });
  return p;
}

export function useHomeWeather(loc: Location, enabled: boolean) {
  const [data, setData] = useState<HomeWeather | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetchHomeWeather(loc).then((w) => {
      if (!alive) return;
      if (w) setData(w);
      else setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [loc, enabled]);
  return { data, failed };
}

// WMO weather interpretation codes → short lowercase label + glyph.
// Glyphs get U+FE0E (text presentation) so they render as typographic
// flourishes in the site's ink color, not as color emoji (per brief).
export function describeWeather(code: number, isDay: boolean): { label: string; glyph: string } {
  const d = describeWeatherRaw(code, isDay);
  return { label: d.label, glyph: d.glyph + "\uFE0E" };
}

function describeWeatherRaw(code: number, isDay: boolean): { label: string; glyph: string } {
  if (code === 0) return { label: isDay ? "clear" : "clear night", glyph: isDay ? "☀" : "☾" };
  if (code === 1) return { label: "mostly clear", glyph: isDay ? "☀" : "☾" };
  if (code === 2) return { label: "partly cloudy", glyph: "☁" };
  if (code === 3) return { label: "overcast", glyph: "☁" };
  if (code === 45 || code === 48) return { label: "foggy", glyph: "≋" };
  if (code >= 51 && code <= 57) return { label: "drizzle", glyph: "☂" };
  if (code >= 61 && code <= 67) return { label: code >= 65 ? "heavy rain" : "rain", glyph: "☂" };
  if (code >= 71 && code <= 77) return { label: "snow", glyph: "❄" };
  if (code >= 80 && code <= 82) return { label: "showers", glyph: "☂" };
  if (code === 85 || code === 86) return { label: "snow showers", glyph: "❄" };
  if (code >= 95) return { label: "thunderstorm", glyph: "ϟ" };
  return { label: "—", glyph: "✦" };
}
