// When the Sun and the Moon come up and go down. Small enough for the browser.

import SunCalc from "suncalc";
import type { Location } from "./location";
import { moonDistance, moonOverEarth } from "./overhead";

const DAY = 86_400_000;
const RAD = Math.PI / 180;
type Spot = Pick<Location, "lat" | "lon">;
export type Stretch = { start: Date; end: Date };
const real = (d: Date | null | undefined) => (d && !Number.isNaN(d.getTime()) ? d : null);

/** From an evening to the next morning: the one that is on, or the next. */
function overnight(now: Date, { lat, lon }: Spot, evening: "sunset" | "night", morning: "sunrise" | "nightEnd"): Stretch | null {
  // SunCalc answers for the day whose noon is nearest, so at one in the
  // morning "today's" sunset is the coming one, and the last one yesterday's.
  for (const day of [-1, 0]) {
    const [first, next] = [day, day + 1].map((d) => SunCalc.getTimes(new Date(now.getTime() + d * DAY), lat, lon));
    const [start, end] = [real(first[evening]), real(next[morning])];
    if (start && end && end > now) return { start, end };
  }
  return null;
}

/** Sunset to sunrise. Null where the Sun doesn't rise or doesn't set. */
export const nightNear = (now: Date, spot: Spot) => overnight(now, spot, "sunset", "sunrise");

/** The hours when it's truly dark (the Sun more than 18° down), if any. */
export function darkNear(now: Date, spot: Spot): Stretch | null {
  const found = overnight(now, spot, "night", "nightEnd");
  if (found) return found;
  // Close to the poles it can stay dark around the clock.
  const noon = new Date(now.getTime() + DAY / 2);
  const down = [now, noon].every((at) => SunCalc.getPosition(at, spot.lat, spot.lon).altitude < -18 * RAD);
  return down ? { start: now, end: noon } : null;
}

/** The next time the Sun rises or sets. */
export function nextSun(now: Date, { lat, lon }: Spot): { kind: "sunrise" | "sunset"; at: Date } | null {
  return (
    [-1, 0, 1]
      .flatMap((d) => {
        const times = SunCalc.getTimes(new Date(now.getTime() + d * DAY), lat, lon);
        return (["sunrise", "sunset"] as const).map((kind) => ({ kind, at: real(times[kind])! }));
      })
      .filter(({ at }) => at && at > now)
      .sort((a, b) => a.at.getTime() - b.at.getTime())[0] ?? null
  );
}

/** How many degrees up the Moon is. (It's so near that this depends a little
 *  on where on Earth one stands.) */
export function moonHeight(at: Date, { lat, lon }: Spot): number {
  const over = moonOverEarth(at);
  const up = Math.sin(lat * RAD) * Math.sin(over.lat * RAD) + Math.cos(lat * RAD) * Math.cos(over.lat * RAD) * Math.cos((lon - over.lon) * RAD);
  const height = Math.asin(Math.max(-1, Math.min(1, up))) / RAD;
  return height - Math.asin((6378 / moonDistance(at)) * Math.cos(height * RAD)) / RAD;
}

/** The first moonrise and the first moonset in the 24 hours after `from`. */
export function moonRiseAndSet(from: Date, spot: Spot): { rise: Date | null; set: Date | null } {
  // Its upper edge counts, and the air lifts what's at the horizon.
  const up = (t: number) => moonHeight(new Date(t), spot) > -0.83;
  const found: { rise: Date | null; set: Date | null } = { rise: null, set: null };
  const step = DAY / 72;
  for (let t = from.getTime(), i = 0; i < 72; i++, t += step) {
    const before = up(t);
    if (up(t + step) === before) continue;
    let [a, b] = [t, t + step];
    while (b - a > 20_000) {
      const middle = (a + b) / 2;
      if (up(middle) === before) a = middle;
      else b = middle;
    }
    found[before ? "set" : "rise"] ??= new Date(b);
  }
  return found;
}

/** For how much of that time the Moon is up (0…1). */
export function moonUpShare({ start, end }: Stretch, spot: Spot): number {
  const times = Array.from({ length: 25 }, (_, i) => start.getTime() + ((end.getTime() - start.getTime()) * i) / 24);
  return times.filter((t) => moonHeight(new Date(t), spot) > 0).length / times.length;
}

/** Midnight at the beginning of that day, on the clocks there. */
export function dayStart(at: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(at);
  const [h, m, s] = ["hour", "minute", "second"].map((type) => Number(parts.find((p) => p.type === type)?.value));
  return new Date(at.getTime() - ((h * 60 + m) * 60 + s) * 1000);
}
