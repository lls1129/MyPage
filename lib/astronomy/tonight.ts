import SunCalc from "suncalc";
import { altitudeOf, seenFrom, standingAt } from "./chart";
import type { Location } from "./location";
import { nightBetween } from "./night";
import type { Tonight } from "./recommendation";
import { darkNear, moonUpShare, nightNear } from "./times";
import type { HourlyForecast } from "./weather";

const HOUR = 3_600_000;

/** Tonight as it looks from now on. At two in the morning a planet that set
 *  at midnight is no reason to go outside any more. */
export function restOfTonight(now: Date, spot: Location, forecast: HourlyForecast[], cloudsNow: number | null): Tonight {
  const sun = nightNear(now, spot);
  const dark = darkNear(now, spot);
  const { start, end } = dark ?? sun ?? { start: now, end: new Date(now.getTime() + 12 * HOUR) };
  const from = (at: number) => new Date(Math.max(now.getTime(), at));
  const left = { start: from(start.getTime()), end };

  const clouds = forecast
    .filter((h) => new Date(h.iso).getTime() > left.start.getTime() - HOUR && new Date(h.iso) <= end)
    .flatMap((h) => h.cloudCoverPct ?? []);
  return {
    cloudPct: clouds.length ? clouds.reduce((sum, pct) => sum + pct, 0) / clouds.length : cloudsNow,
    moonLit: SunCalc.getMoonIllumination(now).fraction,
    moonUp: moonUpShare(left, spot),
    // (With dusk and dawn, where some of them only show then.)
    planets: planetsUp(from(start.getTime() - 1.5 * HOUR), new Date(end.getTime() + 1.5 * HOUR), spot),
    light: dark ? "dark" : sun || SunCalc.getPosition(now, spot.lat, spot.lon).altitude < 0 ? "twilight" : "day",
  };
}

/** Planets one can see with the naked eye at some time in between, the
 *  brightest first. */
function planetsUp(start: Date, end: Date, spot: Location): string[] {
  const { wanderers } = nightBetween(start, end, spot);
  const high = (id: string, hour: number) =>
    altitudeOf(seenFrom(standingAt(start.getTime() + hour * HOUR, spot.lat, spot.lon), wanderers.find((w) => w.id === id)!.path[hour]));
  return wanderers
    .filter((w) => w.id !== "sun" && w.id !== "moon" && w.magnitude < 1.6 && w.path.some((_, hour) => high("sun", hour) < -5 && high(w.id, hour) > 10))
    .sort((a, b) => a.magnitude - b.magnitude)
    .map((w) => w.id);
}
