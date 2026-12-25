import Link from "next/link";
import { DeepSkyIcon } from "@/app/astronomy/components/DeepSkyIcon";
import { constellationName } from "@/lib/astronomy/constellations";
import { computeTonightDSOs, dsoTypeLabel, properName } from "@/lib/astronomy/deepsky";
import { DEFAULT_LOCATION, placeTitle } from "@/lib/astronomy/location";
import { moonAt } from "@/lib/astronomy/moon";
import { darkNear, moonUpShare } from "@/lib/astronomy/times";
import { clockTime } from "@/lib/clock";

/** Three things for tonight, over the site's own place. The astronomy page
 *  has more, for any place. */
export function DeepSkyStrip() {
  const now = new Date();
  const dark = darkNear(now, DEFAULT_LOCATION);
  if (!dark) return null;
  const top = computeTonightDSOs(DEFAULT_LOCATION, dark, {
    minPeakAlt: 30,
    maxMag: 8,
    moonIllumination: moonAt(now, DEFAULT_LOCATION).illumination,
    moonAboveHorizonFraction: moonUpShare(dark, DEFAULT_LOCATION),
  })
    .filter((t) => properName(t.dso))
    .slice(0, 3);
  if (!top.length) return null;
  const { timezone, name } = DEFAULT_LOCATION;

  return (
    <section className="night flex flex-col gap-4 rounded-lg border border-skynavy-500 bg-skynavy-700 p-5 text-cream shadow-soft sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="label text-pink-200">deep sky tonight ✦</h2>
        <Link href="/astronomy#deep-sky" className="-my-1 rounded-pill px-2 py-1 text-xs font-semibold text-cream/75 hover:text-cream">
          more →
        </Link>
      </div>
      <ul className="flex flex-1 flex-col justify-center gap-3">
        {top.map((t) => (
          <li key={t.dso.id} className="flex items-center gap-3.5">
            <DeepSkyIcon type={t.dso.type} size={44} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-script text-[22px] leading-tight text-cream">{properName(t.dso)}</p>
              <p className="truncate text-xs font-medium text-cream/65">
                {dsoTypeLabel(t.dso.type)} in {constellationName(t.dso.con)}
              </p>
            </div>
            <p className="shrink-0 text-right text-xs font-medium leading-snug text-cream/65">
              highest
              <span className="block text-[13px] font-semibold text-amber-100">{clockTime(t.peakAtISO, timezone)}</span>
            </p>
          </li>
        ))}
      </ul>
      <p className="text-xs font-medium text-cream/65">
        truly dark from {clockTime(dark.start, timezone)} to {clockTime(dark.end, timezone)} · {placeTitle(name)}
      </p>
    </section>
  );
}
