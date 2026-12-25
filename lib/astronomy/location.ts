export type Location = {
  name: string;
  lat: number;
  lon: number;
  timezone: string; // IANA tz name
};

/** Until the visitor picks a place of their own. */
export const DEFAULT_LOCATION: Location = {
  name: "santa clara, ca",
  lat: 37.3541,
  lon: -121.9552,
  timezone: "America/Los_Angeles",
};

export function isTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat([], { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// Build a Location from URL search params, falling back to DEFAULT_LOCATION
// for missing/invalid values. Safe against any user input.
export function locationFromSearchParams(params: {
  lat?: string;
  lon?: string;
  tz?: string;
  name?: string;
}): Location {
  const lat = parseFloat(params.lat ?? "");
  const lon = parseFloat(params.lon ?? "");
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return DEFAULT_LOCATION;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return DEFAULT_LOCATION;

  const tz = params.tz && isTimezone(params.tz)
    ? params.tz
    : DEFAULT_LOCATION.timezone;

  const trimmedName = (params.name ?? "").trim();
  const name = trimmedName.length > 0 && trimmedName.length <= 80
    ? trimmedName
    : `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;

  return { name, lat, lon, timezone: tz };
}

const SMALL = new Set("of the and de del della di da do dos du la le les el al der den am an im sur upon y e".split(" "));

/** Places are kept in lower case. For showing: "Santa Clara, CA". */
export function placeTitle(name: string): string {
  if (!/\p{L}/u.test(name) || name === "my location") return name;
  return name
    .split(", ")
    .map((part, i, all) => {
      // "ca", "uk", "usa": a state or a country in short.
      if (i > 0 && i === all.length - 1 && part.length <= 3) return part.toUpperCase();
      return part
        .split(" ")
        .map((word, k) => (k > 0 && SMALL.has(word) ? word : word.replace(/(^|-|['’(])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase())))
        .join(" ");
    })
    .join(", ");
}
