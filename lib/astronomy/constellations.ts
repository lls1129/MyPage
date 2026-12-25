// Names of the constellations, for the server. (The browser gets the same
// file for the sky map and the globe.)

import sky from "@/public/globe/1/sky.json";
import type { SkyNames } from "./stars";

const FIGURES = new Map((sky as unknown as SkyNames).figures.map((f) => [f[0], f]));

/** "Per" is "perseus". The two halves of the serpent are one constellation. */
export const constellationName = (short: string) => FIGURES.get(short.replace(/^Se[12]$/, "Ser"))?.[1] ?? short;

/** A constellation's lines, for a small drawing: [right ascension, declination] in degrees. */
export const constellationLines = (short: string) => FIGURES.get(short)?.[4] ?? [];
