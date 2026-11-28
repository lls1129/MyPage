// Small hand-curated gazetteer of named lunar features for Moon pins.
//
// NASA's LROC QuickMap has no public query API, so (per the design
// brief) we start with a hardcoded set: the major maria, the craters
// people can name, polar / far-side highlights, and crewed + robotic
// landing sites. Coordinates are selenographic (lat °N, lon °E, IAU
// gazetteer values rounded to ~0.1°); `size` is diameter (or length
// for mountain ranges / valleys) in km.
//
// The explorer's moon texture is the LROC equirectangular color map
// with lon 0 at the image center and east to the right — the same
// convention pointToLatLon() produces — so pin lat/lon map directly.

export type LunarFeatureType =
  | "mare"
  | "crater"
  | "basin"
  | "mountains"
  | "valley"
  | "landing site";

export type LunarFeature = {
  name: string;
  type: LunarFeatureType;
  lat: number;
  lon: number;
  size: number; // km
  note: string;
};

export const MOON_RADIUS_KM = 1737.4;

export const LUNAR_FEATURES: LunarFeature[] = [
  // ---- maria & lakes ----
  { name: "Mare Tranquillitatis", type: "mare", lat: 8.4, lon: 30.8, size: 873, note: "Sea of Tranquility — Apollo 11 landed on its southern edge." },
  { name: "Mare Serenitatis", type: "mare", lat: 27.3, lon: 18.4, size: 674, note: "Sea of Serenity — the 'left eye' of the man in the moon." },
  { name: "Mare Crisium", type: "mare", lat: 16.2, lon: 59.1, size: 556, note: "Sea of Crises — an isolated dark oval near the eastern limb." },
  { name: "Mare Imbrium", type: "mare", lat: 32.8, lon: -15.6, size: 1146, note: "Sea of Showers — a giant impact basin flooded with lava." },
  { name: "Oceanus Procellarum", type: "mare", lat: 20.7, lon: -56.7, size: 2568, note: "Ocean of Storms — the largest mare on the Moon." },
  { name: "Mare Nubium", type: "mare", lat: -20.6, lon: -17.3, size: 714, note: "Sea of Clouds — home to the Straight Wall (Rupes Recta)." },
  { name: "Mare Fecunditatis", type: "mare", lat: -7.8, lon: 53.7, size: 840, note: "Sea of Fertility — Luna 16 returned samples from here." },
  { name: "Mare Nectaris", type: "mare", lat: -15.2, lon: 34.6, size: 339, note: "Sea of Nectar — a small, well-defined basin." },
  { name: "Mare Frigoris", type: "mare", lat: 57.6, lon: 1.4, size: 1446, note: "Sea of Cold — a long thin band across the north." },
  { name: "Mare Humorum", type: "mare", lat: -24.5, lon: -38.6, size: 420, note: "Sea of Moisture — round basin in the southwest." },
  { name: "Mare Vaporum", type: "mare", lat: 13.2, lon: 4.1, size: 242, note: "Sea of Vapors — between Serenitatis and Imbrium." },
  { name: "Mare Cognitum", type: "mare", lat: -10.5, lon: -22.3, size: 376, note: "The Sea That Has Become Known — named after Ranger 7's images." },
  { name: "Mare Insularum", type: "mare", lat: 7.5, lon: -30.9, size: 513, note: "Sea of Islands — surrounds Copernicus and Kepler." },
  { name: "Mare Orientale", type: "mare", lat: -19.9, lon: -94.7, size: 294, note: "Eastern Sea — a bullseye basin barely visible on the western limb." },
  { name: "Mare Smythii", type: "mare", lat: -1.7, lon: 87.0, size: 373, note: "Smyth's Sea — on the eastern limb, seen only at favorable libration." },
  { name: "Mare Marginis", type: "mare", lat: 12.7, lon: 86.5, size: 358, note: "Sea of the Edge — right on the eastern limb." },
  { name: "Mare Australe", type: "mare", lat: -38.9, lon: 93.0, size: 996, note: "Southern Sea — patchy mare straddling the southeastern limb." },
  { name: "Mare Moscoviense", type: "mare", lat: 27.3, lon: 148.1, size: 276, note: "Sea of Muscovy — one of the few maria on the far side." },
  { name: "Sinus Iridum", type: "mare", lat: 44.1, lon: -31.5, size: 249, note: "Bay of Rainbows — a lovely half-ring bay; Chang'e 3 landed nearby." },
  { name: "Sinus Medii", type: "mare", lat: 2.4, lon: 1.7, size: 335, note: "Bay of the Center — the point closest to Earth." },
  { name: "Lacus Somniorum", type: "mare", lat: 38.0, lon: 29.2, size: 384, note: "Lake of Dreams." },
  { name: "Palus Putredinis", type: "mare", lat: 26.5, lon: 0.4, size: 161, note: "Marsh of Decay — Apollo 15 landed at its edge." },

  // ---- near-side craters ----
  { name: "Tycho", type: "crater", lat: -43.3, lon: -11.4, size: 85, note: "Young (~108 Myr) crater with rays visible at full moon." },
  { name: "Copernicus", type: "crater", lat: 9.6, lon: -20.1, size: 93, note: "'Monarch of the Moon' — terraced walls and central peaks." },
  { name: "Kepler", type: "crater", lat: 8.1, lon: -38.0, size: 31, note: "Bright rayed crater in Oceanus Procellarum." },
  { name: "Aristarchus", type: "crater", lat: 23.7, lon: -47.5, size: 40, note: "The brightest large feature on the Moon." },
  { name: "Plato", type: "crater", lat: 51.6, lon: -9.4, size: 101, note: "Dark lava-flooded floor north of Mare Imbrium." },
  { name: "Clavius", type: "crater", lat: -58.6, lon: -14.7, size: 231, note: "Huge southern crater with an arc of smaller craters inside." },
  { name: "Ptolemaeus", type: "crater", lat: -9.2, lon: -1.8, size: 154, note: "Old walled plain near the center of the disk." },
  { name: "Alphonsus", type: "crater", lat: -13.4, lon: -3.2, size: 108, note: "Ranger 9 impacted here; dark volcanic patches on the floor." },
  { name: "Archimedes", type: "crater", lat: 29.7, lon: -4.0, size: 81, note: "Flat flooded crater in eastern Mare Imbrium." },
  { name: "Eratosthenes", type: "crater", lat: 14.5, lon: -11.3, size: 58, note: "Gives its name to a whole lunar geologic period." },
  { name: "Grimaldi", type: "crater", lat: -5.2, lon: -68.6, size: 173, note: "One of the darkest spots on the near side." },
  { name: "Langrenus", type: "crater", lat: -8.9, lon: 61.0, size: 132, note: "Prominent crater on the edge of Mare Fecunditatis." },
  { name: "Petavius", type: "crater", lat: -25.3, lon: 60.4, size: 177, note: "Has a striking rille running across its floor." },
  { name: "Theophilus", type: "crater", lat: -11.4, lon: 26.4, size: 98, note: "Deep crater with a big central mountain group." },
  { name: "Posidonius", type: "crater", lat: 31.9, lon: 29.9, size: 95, note: "Floor-fractured crater on Mare Serenitatis' edge." },
  { name: "Gassendi", type: "crater", lat: -17.6, lon: -40.1, size: 110, note: "Crater on the north shore of Mare Humorum." },
  { name: "Schickard", type: "crater", lat: -44.4, lon: -54.6, size: 206, note: "Large walled plain near the southwestern limb." },

  // ---- poles & far side ----
  { name: "Shackleton", type: "crater", lat: -89.7, lon: 129.8, size: 21, note: "At the south pole; its floor is in permanent shadow (likely water ice)." },
  { name: "Peary", type: "crater", lat: 88.6, lon: 33.0, size: 73, note: "Near the north pole; its rim is almost always in sunlight." },
  { name: "Tsiolkovskiy", type: "crater", lat: -20.4, lon: 129.1, size: 185, note: "Far-side crater with a dark lava floor and a bright central peak." },
  { name: "Korolev", type: "crater", lat: -4.4, lon: -157.4, size: 437, note: "Large far-side impact basin." },
  { name: "Hertzsprung", type: "basin", lat: 2.6, lon: -128.7, size: 536, note: "Multi-ring far-side basin." },
  { name: "Von Kármán", type: "crater", lat: -44.8, lon: 175.9, size: 186, note: "Chang'e 4 made the first far-side landing here (2019)." },
  { name: "Apollo basin", type: "basin", lat: -36.1, lon: -151.8, size: 524, note: "Large basin inside South Pole–Aitken." },
  { name: "South Pole–Aitken basin", type: "basin", lat: -53.0, lon: -169.0, size: 2500, note: "The largest, oldest known impact basin on the Moon." },
  { name: "Daedalus", type: "crater", lat: -5.9, lon: 179.4, size: 93, note: "Near the center of the far side — a proposed radio-telescope site." },
  { name: "Mendeleev", type: "crater", lat: 5.7, lon: 140.9, size: 313, note: "Huge far-side walled plain." },

  // ---- mountains & valleys ----
  { name: "Montes Apenninus", type: "mountains", lat: 18.9, lon: -3.7, size: 600, note: "Lunar Apennines — rim of the Imbrium basin, peaks up to ~5 km." },
  { name: "Vallis Alpes", type: "valley", lat: 48.5, lon: 3.2, size: 166, note: "Alpine Valley — a straight 166 km cut through the Alps." },

  // ---- landing sites ----
  { name: "Apollo 11", type: "landing site", lat: 0.67, lon: 23.47, size: 0, note: "Tranquility Base — first crewed landing, July 1969." },
  { name: "Apollo 12", type: "landing site", lat: -3.01, lon: -23.42, size: 0, note: "Pinpoint landing next to Surveyor 3, Nov 1969." },
  { name: "Apollo 14", type: "landing site", lat: -3.65, lon: -17.47, size: 0, note: "Fra Mauro highlands, Feb 1971." },
  { name: "Apollo 15", type: "landing site", lat: 26.13, lon: 3.63, size: 0, note: "Hadley–Apennine, first lunar rover, Jul 1971." },
  { name: "Apollo 16", type: "landing site", lat: -8.97, lon: 15.5, size: 0, note: "Descartes highlands, Apr 1972." },
  { name: "Apollo 17", type: "landing site", lat: 20.19, lon: 30.77, size: 0, note: "Taurus–Littrow valley — last crewed landing, Dec 1972." },
  { name: "Luna 9", type: "landing site", lat: 7.08, lon: -64.37, size: 0, note: "First soft landing on the Moon, Feb 1966." },
  { name: "Chang'e 3", type: "landing site", lat: 44.12, lon: -19.51, size: 0, note: "Yutu rover, Mare Imbrium, Dec 2013." },
  { name: "Chang'e 4", type: "landing site", lat: -45.44, lon: 177.6, size: 0, note: "First far-side landing, Jan 2019." },
  { name: "Chang'e 5", type: "landing site", lat: 43.06, lon: -51.92, size: 0, note: "Sample return from Oceanus Procellarum, Dec 2020." },
  { name: "Chandrayaan-3", type: "landing site", lat: -69.37, lon: 32.32, size: 0, note: "First landing near the south pole, Aug 2023." },
];

export type LunarHit = LunarFeature & {
  /** Great-circle distance from the pin to the feature center, km. */
  distanceKm: number;
  /** True when the pin sits within the feature's footprint. */
  inside: boolean;
  wikiUrl: string;
};

const RAD = Math.PI / 180;

export function lunarDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = (lat2 - lat1) * RAD;
  const dLon = (lon2 - lon1) * RAD;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * MOON_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

function wikiUrlFor(f: LunarFeature): string {
  // Crater titles on Wikipedia are inconsistent ("Tycho (crater)" vs
  // "Copernicus (lunar crater)"), so let Wikipedia's search resolve it.
  const q =
    f.type === "crater" ? `${f.name} lunar crater` : f.name;
  return `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}&go=Go`;
}

function toHit(f: LunarFeature, lat: number, lon: number): LunarHit {
  const distanceKm = lunarDistanceKm(lat, lon, f.lat, f.lon);
  return {
    ...f,
    distanceKm,
    inside: f.size > 0 && distanceKm <= f.size / 2,
    wikiUrl: wikiUrlFor(f),
  };
}

/**
 * Features relevant to a pin: anything the pin sits inside (smallest
 * first — "Copernicus" beats "Mare Insularum"), then the nearest
 * others by distance to their rim, excluding landing sites.
 */
export function nearbyLunarFeatures(
  lat: number,
  lon: number,
  limit = 3
): LunarHit[] {
  const hits = LUNAR_FEATURES.filter((f) => f.type !== "landing site").map(
    (f) => toHit(f, lat, lon)
  );
  const inside = hits.filter((h) => h.inside).sort((a, b) => a.size - b.size);
  const outside = hits
    .filter((h) => !h.inside)
    .sort(
      (a, b) =>
        a.distanceKm - a.size / 2 - (b.distanceKm - b.size / 2)
    );
  return [...inside, ...outside].slice(0, limit);
}

export function nearestLandingSites(
  lat: number,
  lon: number,
  limit = 2
): LunarHit[] {
  return LUNAR_FEATURES.filter((f) => f.type === "landing site")
    .map((f) => toHit(f, lat, lon))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}
