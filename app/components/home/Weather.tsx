"use client";

import Link from "next/link";
import { placeTitle } from "@/lib/astronomy/location";
import { describeWeather, useHomeWeather, useSavedLocation } from "./useHomeSky";
import { WeatherIcon } from "./WeatherIcon";

/** The weather right now (Open-Meteo) at the place this visitor has chosen on
 *  the astronomy page, or else where the site lives. */
export function Weather() {
  const { location, ready } = useSavedLocation();
  const { data, failed } = useHomeWeather(location, ready);
  const weather = data ? describeWeather(data.code, data.isDay) : null;
  return (
    <Link href="/astronomy" className="lift flex items-center justify-between gap-4 rounded-lg border border-pink-100 bg-white p-5 shadow-soft hover:border-pink-200">
      <span className="min-w-0">
        <span className="label block text-pink-600">weather</span>
        <span className="mt-2 flex items-baseline gap-3.5">
          <span className="font-script text-[34px] leading-none text-pink-800">{data ? `${Math.round(data.tempF)}°` : failed ? "—" : "…"}</span>
          <span className="text-sm font-medium text-lavender-600">{weather ? weather.label : failed ? "no answer right now" : "looking outside…"}</span>
        </span>
        <span className="mt-1.5 block truncate text-xs font-medium text-lavender-600">{placeTitle(location.name)}</span>
      </span>
      {weather ? <WeatherIcon kind={weather.kind} day={data!.isDay} /> : null}
    </Link>
  );
}
