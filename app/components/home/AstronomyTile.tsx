"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SunCalc from "suncalc";
import { moonAt, type MoonSnapshot } from "@/lib/astronomy/moon";
import { MoonDisk } from "@/app/astronomy/components/MoonDisk";
import { useHomeWeather, useSavedLocation } from "./useHomeSky";

function fmtTime(d: Date, tz: string): string {
  return d
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz })
    .replace(" ", "")
    .toLowerCase();
}

// Live "tonight's sky" tile: real moon phase + illumination for the
// saved location, the next sunset (or sunrise, once it's dark), and
// tonight's cloud cover from the shared Open-Meteo fetch.
export function AstronomyTile() {
  const { location, ready } = useSavedLocation();
  const { data } = useHomeWeather(location, ready);
  const [moon, setMoon] = useState<MoonSnapshot | null>(null);
  const [sunLine, setSunLine] = useState<string | null>(null);

  // Computed after mount (time-dependent → avoids hydration mismatch).
  useEffect(() => {
    if (!ready) return;
    const now = new Date();
    setMoon(moonAt(now, location));
    const today = SunCalc.getTimes(now, location.lat, location.lon);
    if (today.sunset && now < today.sunset) {
      setSunLine(`sunset ${fmtTime(today.sunset, location.timezone)}`);
    } else {
      const tomorrow = SunCalc.getTimes(
        new Date(now.getTime() + 86400_000),
        location.lat,
        location.lon
      );
      setSunLine(
        tomorrow.sunrise ? `sunrise ${fmtTime(tomorrow.sunrise, location.timezone)}` : null
      );
    }
  }, [ready, location]);

  const meta = [
    sunLine,
    data?.tonightCloudPct != null ? `${data.tonightCloudPct}% clouds tonight` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href="/astronomy"
      className="lift rounded-lg bg-white border border-pink-100 shadow-soft p-5 flex items-center gap-4 hover:border-pink-200"
    >
      <div className="w-14 h-14 shrink-0 rounded-full bg-skynavy-900 flex items-center justify-center overflow-hidden">
        {moon ? (
          <MoonDisk
            phaseFraction={moon.phaseFraction}
            size={52}
            southern={location.lat < 0}
          />
        ) : null}
      </div>
      <div className="min-w-0">
        <div className="label text-pink-600">tonight&apos;s sky</div>
        <div className="font-script text-pink-800 text-[24px] leading-tight">
          {moon ? moon.phaseName.toLowerCase() : "…"}
        </div>
        <div className="text-xs text-lavender-600 font-medium mt-1">
          {moon ? `${Math.round(moon.illumination * 100)}% lit` : ""}
          {meta ? ` · ${meta}` : ""}
        </div>
      </div>
    </Link>
  );
}
