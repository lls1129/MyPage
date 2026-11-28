// Sky darkness (Bortle scale) for the astronomy page.
//
// There is no free, keyless light-pollution API (lightpollutionmap.info
// and the World Atlas tiles need keys or heavy raster lookups), so the
// sky class is a per-device setting the visitor picks, carried in the
// URL as ?sky=1..9. It tunes how faint a deep-sky object can be and
// still make tonight's target list.
//
// nelm = naked-eye limiting magnitude (typical, from Bortle 2001).
// dsoMaxMag = rough integrated-magnitude cutoff for a small telescope /
// camera under that sky (extended objects suffer more than stars).

export type BortleClass = {
  bortle: number;
  label: string;
  nelm: number;
  dsoMaxMag: number;
};

export const BORTLE: BortleClass[] = [
  { bortle: 1, label: "excellent dark site", nelm: 7.8, dsoMaxMag: 11.5 },
  { bortle: 2, label: "typical dark site", nelm: 7.3, dsoMaxMag: 11 },
  { bortle: 3, label: "rural sky", nelm: 6.8, dsoMaxMag: 10.5 },
  { bortle: 4, label: "rural / suburban transition", nelm: 6.3, dsoMaxMag: 10 },
  { bortle: 5, label: "suburban sky", nelm: 5.8, dsoMaxMag: 9.5 },
  { bortle: 6, label: "bright suburban sky", nelm: 5.3, dsoMaxMag: 9 },
  { bortle: 7, label: "suburban / urban transition", nelm: 4.8, dsoMaxMag: 8.5 },
  { bortle: 8, label: "city sky", nelm: 4.3, dsoMaxMag: 8 },
  { bortle: 9, label: "inner-city sky", nelm: 4.0, dsoMaxMag: 7.5 },
];

export function parseBortle(v: string | undefined | null): BortleClass | null {
  const n = Number.parseInt(v ?? "", 10);
  return BORTLE.find((b) => b.bortle === n) ?? null;
}

export const SKY_STORAGE_KEY = "myworld:astronomy:sky:v1";
