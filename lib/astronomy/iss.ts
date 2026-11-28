// Visible ISS passes for the astronomy page.
//
// Open-Notify (named in the brief) retired its pass-times endpoint and
// only serves the live position now, so we predict passes ourselves:
// fetch the current ISS TLE from CelesTrak, propagate with SGP4
// (satellite.js), and keep the stretches where the station is
//   1. above `minElevationDeg` for the observer,
//   2. sunlit (Earth's shadow fraction < 0.5), and
//   3. the observer's sky is dark enough (sun below -6°, civil dusk).
// That's the same definition of "visible pass" Heavens-Above /
// Spot the Station use (minus brightness estimates).

import {
  twoline2satrec,
  propagate,
  gstime,
  eciToEcf,
  ecfToLookAngles,
  degreesToRadians,
  sunPos,
  shadowFraction,
  jday,
} from "satellite.js";
import SunCalc from "suncalc";

export type IssPass = {
  /** Start / peak / end of the VISIBLE part of the pass (ISO). */
  start: string;
  peak: string;
  end: string;
  maxElevationDeg: number;
  startDir: string;
  endDir: string;
  durationMin: number;
};

export type IssPassesResult =
  | { kind: "ok"; passes: IssPass[]; tleEpoch: string }
  | { kind: "unavailable" };

const TLE_URL =
  "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=tle";

export async function fetchIssTle(): Promise<[string, string] | null> {
  try {
    const res = await fetch(TLE_URL, {
      // CelesTrak asks clients not to poll more than every couple of
      // hours; the TLE only updates a few times a day anyway.
      next: { revalidate: 6 * 3600 },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const lines = (await res.text())
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const l1 = lines.find((l) => l.startsWith("1 "));
    const l2 = lines.find((l) => l.startsWith("2 "));
    return l1 && l2 ? [l1, l2] : null;
  } catch {
    return null;
  }
}

const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
function compass(azRad: number): string {
  const deg = ((azRad * 180) / Math.PI + 360) % 360;
  return DIRS[Math.round(deg / 45) % 8];
}

type Sample = { t: Date; el: number; az: number; visible: boolean };

export function computeIssPasses(
  tle: [string, string],
  lat: number,
  lon: number,
  from: Date,
  opts: { hours?: number; minElevationDeg?: number; limit?: number } = {}
): IssPass[] {
  const hours = opts.hours ?? 72;
  const minEl = opts.minElevationDeg ?? 10;
  const limit = opts.limit ?? 5;
  const satrec = twoline2satrec(tle[0], tle[1]);
  const observer = {
    latitude: degreesToRadians(lat),
    longitude: degreesToRadians(lon),
    height: 0.05,
  };

  const stepMs = 20_000;
  const steps = Math.ceil((hours * 3600_000) / stepMs);
  const passes: IssPass[] = [];
  let run: Sample[] = [];

  const flush = () => {
    const vis = run.filter((s) => s.visible);
    run = [];
    if (vis.length < 2) return;
    const peak = vis.reduce((a, b) => (b.el > a.el ? b : a));
    const first = vis[0];
    const last = vis[vis.length - 1];
    passes.push({
      start: first.t.toISOString(),
      peak: peak.t.toISOString(),
      end: last.t.toISOString(),
      maxElevationDeg: Math.round((peak.el * 180) / Math.PI),
      startDir: compass(first.az),
      endDir: compass(last.az),
      durationMin: Math.max(
        1,
        Math.round((last.t.getTime() - first.t.getTime()) / 60_000)
      ),
    });
  };

  for (let i = 0; i <= steps && passes.length < limit; i++) {
    const t = new Date(from.getTime() + i * stepMs);
    const pv = propagate(satrec, t);
    if (!pv) continue;
    const look = ecfToLookAngles(observer, eciToEcf(pv.position, gstime(t)));
    const el = look.elevation;
    if ((el * 180) / Math.PI < minEl) {
      if (run.length) flush();
      continue;
    }
    const sunAlt =
      (SunCalc.getPosition(t, lat, lon).altitude * 180) / Math.PI;
    const lit = shadowFraction(sunPos(jday(t)).rsun, pv.position) < 0.5;
    run.push({ t, el, az: look.azimuth, visible: sunAlt < -6 && lit });
  }
  if (run.length) flush();
  return passes;
}

function tleEpochIso(l1: string): string {
  // Columns 19-32: YYDDD.DDDDDDDD
  const yy = Number.parseInt(l1.slice(18, 20), 10);
  const doy = Number.parseFloat(l1.slice(20, 32));
  const year = yy < 57 ? 2000 + yy : 1900 + yy;
  return new Date(Date.UTC(year, 0, 1) + (doy - 1) * 86400_000).toISOString();
}

export async function issPassesFor(
  lat: number,
  lon: number,
  from = new Date()
): Promise<IssPassesResult> {
  const tle = await fetchIssTle();
  if (!tle) return { kind: "unavailable" };
  try {
    return {
      kind: "ok",
      passes: computeIssPasses(tle, lat, lon, from),
      tleEpoch: tleEpochIso(tle[0]),
    };
  } catch {
    return { kind: "unavailable" };
  }
}
