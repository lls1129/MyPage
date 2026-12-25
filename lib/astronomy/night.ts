import { Body, Equator, Illumination, Observer } from "astronomy-engine";
import { starVector, type Vector } from "./chart";
import type { Location } from "./location";

/** Something that moves among the stars. */
export type Wanderer = {
  id: "sun" | "moon" | "mercury" | "venus" | "mars" | "jupiter" | "saturn";
  magnitude: number;
  /** Where it is among the stars, every hour. In between, it's in between. */
  path: Vector[];
  /** How much of it is lit, in the first and the last hour (the Moon). */
  lit?: [number, number];
};
export type Night = { startISO: string; minutes: number; wanderers: Wanderer[] };

const BODIES = { sun: Body.Sun, moon: Body.Moon, mercury: Body.Mercury, venus: Body.Venus, mars: Body.Mars, jupiter: Body.Jupiter, saturn: Body.Saturn };

/** The Sun, the Moon and the planets from `start` to `end`. (The browser knows
 *  the stars, and turns all of it by itself.) */
export function nightBetween(start: Date, end: Date, location: Location): Night {
  const observer = new Observer(location.lat, location.lon, 0);
  const minutes = Math.ceil((end.getTime() - start.getTime()) / 60_000);
  const hours = Array.from({ length: Math.ceil(minutes / 60) + 1 }, (_, i) => new Date(start.getTime() + i * 3_600_000));
  const short = (v: Vector) => v.map((n) => Math.round(n * 1e4) / 1e4) as Vector;
  const wanderers = Object.entries(BODIES).map(([id, body]): Wanderer => {
    const path = hours.map((at) => {
      const { ra, dec } = Equator(body, at, observer, false, true);
      return short(starVector(ra * 15, dec));
    });
    const [first, last] = [hours[0], hours.at(-1)!].map((at) => (body === Body.Sun ? null : Illumination(body, at)));
    return {
      id: id as Wanderer["id"],
      magnitude: Math.round((first?.mag ?? -26.7) * 10) / 10,
      path,
      ...(id === "moon" ? { lit: [first!.phase_fraction, last!.phase_fraction].map((f) => Math.round(f * 1000) / 1000) as [number, number] } : {}),
    };
  });
  return { startISO: start.toISOString(), minutes, wanderers };
}
