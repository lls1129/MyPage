import {
  SearchMoonQuarter,
  NextMoonQuarter,
  SearchLunarEclipse,
  SearchGlobalSolarEclipse,
  SearchLocalSolarEclipse,
  Observer,
} from "astronomy-engine";
import SunCalc from "suncalc";

// astronomy-engine is heavy (~150KB). Keeping the phase-event search in
// its own file means the homepage's client bundle can pull just moon.ts
// (suncalc-only) and skip this.

export type MoonPhaseEventKind =
  | "new"
  | "first-quarter"
  | "full"
  | "last-quarter"
  | "lunar-eclipse"
  | "solar-eclipse";

export type MoonPhaseEvent = {
  kind: MoonPhaseEventKind;
  name: string;
  glyph: string;
  iso: string;
  /** Free-text detail (eclipse kind like "total", "partial") for display. */
  detail?: string;
  /** Eclipses only: whether it can be seen from the selected location. */
  visibleHere?: boolean;
  /** Eclipses only: short note on local visibility. */
  localNote?: string;
};

// Lunar eclipse visibility: visible if the Moon is above the horizon
// at any point during the eclipse's main phase (umbral for partial /
// total, penumbral for penumbral-only). Sampled every 5 min.
function lunarVisibility(
  peak: Date,
  semiDurationMin: number,
  lat: number,
  lon: number
): { visibleHere: boolean; localNote: string } {
  const stepMs = 5 * 60_000;
  const start = peak.getTime() - semiDurationMin * 60_000;
  const end = peak.getTime() + semiDurationMin * 60_000;
  let up = 0;
  let total = 0;
  let peakUp = false;
  for (let t = start; t <= end; t += stepMs) {
    total++;
    if (SunCalc.getMoonPosition(new Date(t), lat, lon).altitude > 0) up++;
  }
  peakUp = SunCalc.getMoonPosition(peak, lat, lon).altitude > 0;
  if (up === 0) return { visibleHere: false, localNote: "moon below horizon here" };
  if (up === total) return { visibleHere: true, localNote: "fully visible here" };
  return {
    visibleHere: true,
    localNote: peakUp ? "visible here (moon rises/sets mid-eclipse)" : "partly visible here",
  };
}

// Solar eclipse visibility: astronomy-engine's local search finds the
// next eclipse seen from this spot. If that's the same event as the
// global one (peaks within a day) and the sun is up for some of it,
// it's visible here, with local kind + obscuration.
function solarVisibility(
  fromDate: Date,
  globalPeak: Date,
  lat: number,
  lon: number
): { visibleHere: boolean; localNote: string } {
  try {
    const local = SearchLocalSolarEclipse(fromDate, new Observer(lat, lon, 0));
    const sameEvent =
      Math.abs(local.peak.time.date.getTime() - globalPeak.getTime()) <
      24 * 3600_000;
    const sunUp =
      local.peak.altitude > 0 ||
      local.partial_begin.altitude > 0 ||
      local.partial_end.altitude > 0;
    if (sameEvent && sunUp) {
      return {
        visibleHere: true,
        localNote: `${local.kind} here · ${Math.round(local.obscuration * 100)}% covered`,
      };
    }
  } catch {
    // fall through
  }
  return { visibleHere: false, localNote: "not visible from here" };
}

const QUARTER_DEFS: { kind: MoonPhaseEventKind; name: string; glyph: string }[] = [
  { kind: "new", name: "new moon", glyph: "🌑" },
  { kind: "first-quarter", name: "first quarter", glyph: "🌓" },
  { kind: "full", name: "full moon", glyph: "🌕" },
  { kind: "last-quarter", name: "last quarter", glyph: "🌗" },
];

// Next `count` lunar quarter phase events starting from `fromDate`.
// astronomy-engine's MoonQuarter.quarter is 0..3, matching QUARTER_DEFS.
export function nextPhaseEvents(
  fromDate: Date,
  count = 4
): MoonPhaseEvent[] {
  const out: MoonPhaseEvent[] = [];
  let mq = SearchMoonQuarter(fromDate);
  while (out.length < count) {
    const def = QUARTER_DEFS[mq.quarter];
    out.push({
      kind: def.kind,
      name: def.name,
      glyph: def.glyph,
      iso: mq.time.date.toISOString(),
    });
    mq = NextMoonQuarter(mq);
  }
  return out;
}

// Next lunar + solar eclipse after `fromDate` (geocentric — eclipses
// aren't visible from every location, but the times are global). Used
// alongside the quarter phases on the moon panel so the strip has 6
// pills total.
export function nextEclipses(
  fromDate: Date,
  location?: { lat: number; lon: number }
): {
  lunar: MoonPhaseEvent | null;
  solar: MoonPhaseEvent | null;
} {
  let lunar: MoonPhaseEvent | null = null;
  let solar: MoonPhaseEvent | null = null;
  try {
    const le = SearchLunarEclipse(fromDate);
    lunar = {
      kind: "lunar-eclipse",
      name: "lunar eclipse",
      glyph: "🌚",
      iso: le.peak.date.toISOString(),
      detail: le.kind,
      ...(location
        ? lunarVisibility(
            le.peak.date,
            le.sd_partial > 0 ? le.sd_partial : le.sd_penum,
            location.lat,
            location.lon
          )
        : {}),
    };
  } catch {
    // astronomy-engine throws if it can't find one; treat as "none upcoming".
  }
  try {
    const se = SearchGlobalSolarEclipse(fromDate);
    solar = {
      kind: "solar-eclipse",
      name: "solar eclipse",
      glyph: "🌝",
      iso: se.peak.date.toISOString(),
      detail: se.kind,
      ...(location
        ? solarVisibility(fromDate, se.peak.date, location.lat, location.lon)
        : {}),
    };
  } catch {
    // ignore
  }
  return { lunar, solar };
}
