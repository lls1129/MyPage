import SunCalc from "suncalc";
import type { Location } from "./location";
import { moonDistance } from "./overhead";
import { dayStart, moonHeight, moonRiseAndSet } from "./times";

// (Also used in the browser, so without astronomy-engine. The search for
// phases and eclipses, which needs it, is in moon-events.ts.)

export type MoonSnapshot = {
  /** 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter. */
  phaseFraction: number;
  /** How much of the side we see is lit (0…1). */
  illumination: number;
  /** Days since the last new moon (0…29.5), roughly. */
  ageDays: number;
  phaseName: string;
  distanceKm: number;
  aboveHorizon: boolean;
  altDeg: number;
  /** Moonrise and moonset of that day, as the days are counted there. */
  riseISO: string | null;
  setISO: string | null;
};

const MONTH_DAYS = 29.530588853;

export function moonPhaseName(fraction: number): string {
  const f = ((fraction % 1) + 1) % 1;
  if (f < 0.03 || f > 0.97) return "new moon";
  if (f < 0.22) return "waxing crescent";
  if (f < 0.28) return "first quarter";
  if (f < 0.47) return "waxing gibbous";
  if (f < 0.53) return "full moon";
  if (f < 0.72) return "waning gibbous";
  if (f < 0.78) return "last quarter";
  return "waning crescent";
}

export const moonLit = (at: Date) => SunCalc.getMoonIllumination(at).fraction;

export function moonAt(at: Date, location: Location): MoonSnapshot {
  const { phase, fraction } = SunCalc.getMoonIllumination(at);
  const { rise, set } = moonRiseAndSet(dayStart(at, location.timezone), location);
  const altDeg = moonHeight(at, location);
  return {
    phaseFraction: phase,
    illumination: fraction,
    ageDays: phase * MONTH_DAYS,
    phaseName: moonPhaseName(phase),
    distanceKm: moonDistance(at),
    aboveHorizon: altDeg > -0.83,
    altDeg,
    riseISO: rise?.toISOString() ?? null,
    setISO: set?.toISOString() ?? null,
  };
}
