import { Horizon, Observer } from "astronomy-engine";
import type { Location } from "./location";
import catalog from "./deepsky-catalog.json";

// Compact per-object record loaded from the OpenNGC-derived JSON. RA in
// hours (0..24), Dec in degrees (-90..90), magnitude V (or B - 0.8 when V
// is missing), constellation 3-letter abbreviation.
export type DSO = {
  id: string;
  m: number | null;
  type: string;
  ra: number;
  dec: number;
  mag: number | null;
  con: string;
  name: string | null;
};

export const CATALOG: DSO[] = catalog as DSO[];

/** "M31", "NGC 752" */
export const shortName = ({ m, id }: DSO) => (m ? `M${m}` : id.replace(/(\D)(\d)/, "$1 $2"));

// Better known by another name than the catalogue's.
const KNOWN_AS: Record<string, string> = {
  "30 Dor Cluster": "tarantula nebula",
  "47 Tuc Cluster": "47 tucanae",
  "h Persei Cluster": "double cluster, west half",
  "chi Persei Cluster": "double cluster, east half",
  "lam Cen Nebula": "running chicken nebula",
  "omi Vel Cluster": "omicron velorum cluster",
  "rho Oph Nebula": "rho ophiuchi cloud",
  "S Nor Cluster": "s normae cluster",
  "Upper Sword": "upper end of orion's sword",
  "Lower Sword": "lower end of orion's sword",
};
/** "andromeda galaxy". Some of the catalogue's names only repeat what it is
 *  and where ("Open cluster in Perseus"); those aren't names. */
export const properName = ({ name }: DSO) => (name && !/ in \p{Lu}/u.test(name) ? (KNOWN_AS[name] ?? name.toLowerCase()) : null);

const TYPES: Record<string, string> = {
  G: "galaxy",
  GPair: "pair of galaxies",
  GTrpl: "three galaxies",
  GGroup: "group of galaxies",
  OCl: "open cluster",
  GCl: "globular cluster",
  PN: "planetary nebula",
  Neb: "nebula",
  HII: "glowing nebula",
  EmN: "glowing nebula",
  RfN: "reflection nebula",
  "Cl+N": "cluster with a nebula",
  SNR: "supernova remnant",
};
export const dsoTypeLabel = (type: string) => TYPES[type] ?? type;

// Lightweight RA/Dec → altitude (degrees) for the time slider's live
// per-row alt. No astronomy-engine in the client bundle — accurate to
// ~0.5° which is plenty for visualization. Server-side ranking still
// uses astronomy-engine's Horizon() for precession + refraction.
export function altAtTime(
  raHours: number,
  decDeg: number,
  latDeg: number,
  lonDeg: number,
  date: Date
): number {
  const jd = date.getTime() / 86_400_000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525;
  // Greenwich Mean Sidereal Time (Meeus 12.4) in degrees → hours.
  let gmstDeg =
    280.46061837 +
    360.98564736629 * (jd - 2451545.0) +
    0.000387933 * T * T -
    (T * T * T) / 38_710_000;
  gmstDeg = ((gmstDeg % 360) + 360) % 360;
  const gmstHours = gmstDeg / 15;
  const lstHours = (gmstHours + lonDeg / 15 + 24) % 24;
  const haDeg = ((((lstHours - raHours) * 15) % 360) + 360) % 360;
  const haRad = (haDeg * Math.PI) / 180;
  const decRad = (decDeg * Math.PI) / 180;
  const latRad = (latDeg * Math.PI) / 180;
  const sinAlt =
    Math.sin(latRad) * Math.sin(decRad) +
    Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad);
  return (Math.asin(Math.max(-1, Math.min(1, sinAlt))) * 180) / Math.PI;
}

export type DSOObservability = {
  dso: DSO;
  peakAltDeg: number;
  peakAtISO: string;
  // Composite score for ranking. Higher = better. Combines altitude,
  // magnitude, and moon impact.
  score: number;
};

// Sample each DSO's altitude across the dark window in `stepMin`
// increments and find the peak. Returns DSOs sorted by score (best
// first), filtered to those above `minPeakAlt`.
export function computeTonightDSOs(
  location: Location,
  dark: { start: Date; end: Date },
  opts: {
    minPeakAlt?: number; // default 25°
    maxMag?: number; // default 10
    moonIllumination?: number; // 0..1, lowers scores when above 0.5
    moonAboveHorizonFraction?: number; // 0..1
    sampleMinutes?: number; // default 20
  } = {}
): DSOObservability[] {
  const minAlt = opts.minPeakAlt ?? 25;
  const maxMag = opts.maxMag ?? 10;
  const stepMs = (opts.sampleMinutes ?? 20) * 60_000;
  const moonImpact =
    (opts.moonIllumination ?? 0) * (opts.moonAboveHorizonFraction ?? 0);

  const observer = new Observer(location.lat, location.lon, 0);
  const out: DSOObservability[] = [];
  for (const dso of CATALOG) {
    if (dso.mag === null || dso.mag > maxMag) continue;
    let peakAlt = -90;
    let peakAt = dark.start.getTime();
    for (let t = dark.start.getTime(); t <= dark.end.getTime(); t += stepMs) {
      const alt = Horizon(new Date(t), observer, dso.ra, dso.dec, "normal")
        .altitude;
      if (alt > peakAlt) {
        peakAlt = alt;
        peakAt = t;
      }
    }
    if (peakAlt < minAlt) continue;
    // Score: peak altitude + brightness bonus − moon penalty.
    // mag<3 is bright, mag=8 is binocular-friendly, mag>9 is hard.
    const magBonus = (8 - dso.mag) * 3;
    const moonPenalty = moonImpact * 25; // up to −25 if full moon high
    const score = peakAlt + magBonus - moonPenalty;
    out.push({
      dso,
      peakAltDeg: peakAlt,
      peakAtISO: new Date(peakAt).toISOString(),
      score,
    });
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}
