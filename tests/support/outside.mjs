// Loaded into the site's server during tests. Answers for the outside
// services the site uses (weather, satellites, recipes…), so tests give the
// same result every time and never depend on somebody else's server.

import { gzipSync } from "node:zlib";

const real = globalThis.fetch;
const json = (body) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

/** Real time zones of a few places. Everywhere else is open sea. */
const ZONES = [
  ["Asia/Tokyo", 35, 135.8], // Kyoto
  ["Asia/Shanghai", 39.5, 76], // Kashgar, far west of the clock it keeps
  ["Atlantic/Reykjavik", 65, -18.5],
  ["Pacific/Honolulu", 19.8, -155.5],
];
const zoneOf = (lat, lon) => {
  const land = ZONES.find(([, a, b]) => Math.abs(a - lat) < 3 && Math.abs(b - lon) < 3);
  const hours = Math.round(lon / 15);
  return land?.[0] ?? (hours ? `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}` : "GMT");
};

/** Made-up weather: every value can be worked out from the hour it's for. */
function weather(url) {
  const q = url.searchParams;
  const [lat, lon] = [Number(q.get("latitude")), Number(q.get("longitude"))];
  if (Math.hypot(lat, lon) < 1) return new Response("out of order", { status: 503 }); // for 0°, 0° nobody answers
  const zone = q.get("timezone") === "auto" ? zoneOf(lat, lon) : q.get("timezone") || "UTC";
  const out = { timezone: zone, current: { time: "2026-01-01T00:00", cloud_cover: 12, temperature_2m: 9 } };
  if (q.get("hourly")) {
    const local = (ms) => {
      const p = Object.fromEntries(
        new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
          .formatToParts(new Date(ms))
          .map((x) => [x.type, x.value])
      );
      return `${p.year}-${p.month}-${p.day}T${p.hour}:00`;
    };
    const hours = Number(q.get("forecast_days") ?? 3) * 24;
    // Start at local midnight, like the real service.
    let start = Math.floor(Date.now() / 3600e3) * 3600e3;
    while (!local(start).endsWith("T00:00")) start -= 3600e3;
    const at = Array.from({ length: hours }, (_, i) => start + i * 3600e3);
    out.hourly = { time: at.map((ms) => (q.get("timeformat") === "unixtime" ? ms / 1000 : local(ms))) };
    // Humidity = 40 + the hour on the clock at that place.
    const byHour = at.map((ms) => 40 + Number(local(ms).slice(11, 13)));
    for (const name of q.get("hourly").split(",")) out.hourly[name] = name === "relative_humidity_2m" ? byHour : at.map(() => 10);
  }
  return json(out);
}

/** Made-up light pollution: one value for a whole file, by its column. */
function atlas(file) {
  const [, column, row] = file.match(/binary_tile_(\d+)_(\d+)\.dat\.gz$/) ?? [];
  if (!column || (column === "22" && row === "22")) return new Response("not found", { status: 404 }); // New York
  const value = 100 + 20 * (column % 10);
  const data = new Int8Array(600 * 600 + 1);
  data[0] = Math.floor(value / 128);
  data[1] = value % 128;
  return new Response(gzipSync(data));
}

globalThis.fetch = async function (input, init) {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.protocol === "data:" || url.hostname === "127.0.0.1" || url.hostname === "localhost") return real(input, init);
  if (url.hostname === "api.open-meteo.com") return weather(url);
  if (url.hostname === "djlorenz.github.io") return atlas(url.pathname);
  if (url.hostname === "celestrak.org") {
    return new Response(
      "ISS (ZARYA)\n1 25544U 98067A   26001.50000000  .00016717  00000-0  10270-3 0  9000\n2 25544  51.6400 208.9163 0006317  69.9862  25.2906 15.49560532    17\n"
    );
  }
  if (url.hostname === "www.themealdb.com") return json({ meals: null });
  if (url.hostname.endsWith("wikipedia.org") || url.hostname.endsWith("wikivoyage.org")) return json({ query: { pages: {}, geosearch: [] } });
  console.error(`[tests] the site asked an outside service for ${url.href.slice(0, 300)}`);
  return new Response("not available in tests", { status: 503 });
};
