"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MoonDisk } from "@/app/astronomy/components/MoonDisk";
import { moonAt, type MoonSnapshot } from "@/lib/astronomy/moon";
import { nextSun } from "@/lib/astronomy/times";
import { clockTime } from "@/lib/clock";
import { useHomeWeather, useSavedLocation } from "./useHomeSky";

/** The Moon as it is now, the next sunset or sunrise, and tonight's clouds,
 *  for the place this visitor has chosen. */
export function AstronomyTile() {
  const { location, ready } = useSavedLocation();
  const { data } = useHomeWeather(location, ready);
  // Worked out in the browser: the page may have been made a while ago.
  const [sky, setSky] = useState<{ moon: MoonSnapshot; sun: string | null } | null>(null);
  useEffect(() => {
    if (!ready) return;
    const now = new Date();
    const next = nextSun(now, location);
    setSky({ moon: moonAt(now, location), sun: next && `${next.kind} ${clockTime(next.at, location.timezone)}` });
  }, [ready, location]);

  const facts = [
    sky ? `${Math.round(sky.moon.illumination * 100)}% lit` : null,
    sky?.sun,
    data?.tonightCloudPct != null ? `${data.tonightCloudPct}% clouds tonight` : null,
  ].filter(Boolean);
  return (
    <Link href="/astronomy" className="lift rounded-lg bg-white border border-pink-100 shadow-soft p-5 flex items-center gap-4 hover:border-pink-200">
      <div className="w-16 h-16 shrink-0 rounded-full bg-skynavy-900 flex items-center justify-center overflow-hidden">
        {sky ? <MoonDisk phaseFraction={sky.moon.phaseFraction} size={60} southern={location.lat < 0} /> : null}
      </div>
      <div className="min-w-0">
        <div className="label text-pink-600">tonight&apos;s sky</div>
        <div className="font-script text-pink-800 text-[24px] leading-tight">{sky ? sky.moon.phaseName : "…"}</div>
        <div className="text-xs text-lavender-600 font-medium mt-1 leading-relaxed">{facts.join(" · ") || " "}</div>
      </div>
    </Link>
  );
}
