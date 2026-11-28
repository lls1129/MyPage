"use client";

import Link from "next/link";
import { describeWeather, useHomeWeather, useSavedLocation } from "./useHomeSky";

// Live current weather (Open-Meteo) for the visitor's saved astronomy
// location — Santa Clara by default. Links to /astronomy where the
// location can be changed.
export function Weather() {
  const { location, ready } = useSavedLocation();
  const { data, failed } = useHomeWeather(location, ready);
  const desc = data ? describeWeather(data.code, data.isDay) : null;
  return (
    <Link
      href="/astronomy"
      className="lift bg-white border border-pink-100 rounded-lg p-5 shadow-soft hover:border-pink-200 block"
    >
      <div className="label text-pink-600">weather</div>
      <div className="flex items-baseline gap-2 mt-2">
        <span className="font-script text-pink-800 text-[32px] leading-none">
          {data ? `${Math.round(data.tempF)}°` : failed ? "—" : "…"}
        </span>
        <span className="text-sm text-lavender-600 font-medium">
          {desc ? `${desc.glyph} ${desc.label}` : failed ? "weather unavailable" : "checking the sky…"}
        </span>
      </div>
      <div className="text-xs text-lavender-600 mt-1 font-medium capitalize truncate">
        {location.name}
      </div>
    </Link>
  );
}
