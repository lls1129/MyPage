"use client";

import { useMemo, useState } from "react";
import type { HourlyForecast } from "@/lib/astronomy/weather";
import { gradeFor } from "@/lib/astronomy/weather";

// From a deep clear blue to a milky white, and pink for trouble: the strip
// looks a little like the sky it describes.
const GRADES = ["#2C2575", "#5148A8", "#9089D6", "#CFC6EE", "#F4B9CD"];
const READABLE = ["#FFFAF3", "#FFFAF3", "#0F0D2E", "#0F0D2E", "#4B1528"];

const ROWS = [
  { key: "cloud", label: "cloud", unit: "%", value: (h: HourlyForecast) => h.cloudCoverPct },
  { key: "humid", label: "humid", unit: "%", value: (h: HourlyForecast) => h.humidityPct },
  { key: "wind", label: "wind", unit: "km/h", value: (h: HourlyForecast) => h.windKph },
  { key: "precip", label: "rain", unit: "%", value: (h: HourlyForecast) => h.precipProbPct },
  { key: "temp", label: "temp", unit: "°C", value: (h: HourlyForecast) => h.temperatureC },
] as const;

/** Lavender for cold, amber for warm. It says nothing about good or bad. */
function warmth(c: number): string {
  const [from, to, t] = c < 12 ? ["#8F86E0", "#FBE6D2", (c + 8) / 20] : ["#FBE6D2", "#F6B05E", (c - 12) / 20];
  return `color-mix(in oklab, ${from}, ${to} ${Math.round(Math.max(0, Math.min(1, t)) * 100)}%)`;
}

const hourOf = (label: string) => (parseInt(label) % 12) + (/pm/i.test(label) ? 12 : 0);
const short = (label: string) => label.replace(" ", "").toLowerCase();

/** The next two days for stargazing, all at once. */
export function WeatherGrid({ hours, dark, timezone }: { hours: HourlyForecast[]; /** Which of the hours are night. */ dark: boolean[]; timezone: string }) {
  const [chosen, setChosen] = useState(0);
  const dayOf = (h: HourlyForecast) => new Date(h.iso).toLocaleDateString("en-US", { weekday: "long", timeZone: timezone }).toLowerCase();
  const days = useMemo(() => {
    const list: { name: string; hours: number }[] = [];
    for (const h of hours) {
      const name = dayOf(h);
      if (list.at(-1)?.name === name) list.at(-1)!.hours++;
      else list.push({ name, hours: 1 });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hours, timezone]);
  if (!hours.length) return null;
  const at = hours[Math.min(chosen, hours.length - 1)];
  const say = (v: number | null, unit: string) => (v === null ? "—" : `${Math.round(v)}${unit}`);

  return (
    <div className="border-t border-cream/15 pt-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="label text-pink-200">the next 48 hours</p>
        <p className="text-[13px] font-semibold text-cream/85" data-testid="best-hours">
          {bestHours(hours, dark, dayOf)}
        </p>
      </div>

      <div className="relative">
        <table className="w-full table-fixed border-separate border-spacing-x-px border-spacing-y-[3px] text-center text-[10px] font-semibold">
          <colgroup>
            <col className="w-[44px] lg:w-[68px]" />
            {hours.map((h) => (
              <col key={h.iso} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <td />
              {days.map((d) => (
                <th key={d.name} scope="colgroup" colSpan={d.hours} className={"truncate pb-0.5 pl-1.5 text-left text-[11px] font-semibold text-cream/80 " + (d.hours > 5 ? "border-l border-cream/25" : "")}>
                  {d.hours > 5 ? d.name : ""}
                </th>
              ))}
            </tr>
            <tr>
              <th scope="row" className="text-left text-[11px] font-semibold text-cream/60 max-lg:text-[0px]">
                hour
              </th>
              {hours.map((h, i) => {
                const hour = hourOf(h.hourLabel);
                return (
                  <th key={h.iso} scope="col" className={"h-5 whitespace-nowrap p-0 font-semibold " + (i === chosen ? "text-amber-100" : "text-cream/65")}>
                    <span className={"flex w-0 justify-center overflow-visible mx-auto " + (hour % 6 ? (hour % 3 ? "text-[0px]" : "max-lg:text-[0px]") : "")}>{short(h.hourLabel)}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.key} data-row={row.key}>
                <th scope="row" className="truncate text-left text-[11px] font-semibold text-cream/80">
                  {row.label} <span className="text-[9px] font-normal text-cream/55 max-lg:hidden">{row.unit}</span>
                </th>
                {hours.map((h, i) => {
                  const v = row.value(h);
                  const grade = row.key === "temp" ? 0 : gradeFor(row.key, v);
                  const isTemp = row.key === "temp" && v !== null;
                  return (
                    <td
                      key={h.iso}
                      className={"h-[18px] overflow-hidden rounded-[3px] p-0 leading-none tabular-nums max-lg:text-[0px] lg:h-6 " + (i === chosen ? "outline-1 outline-amber-100" : "")}
                      style={{
                        background: isTemp ? warmth(v) : GRADES[grade],
                        color: isTemp ? "#0F0D2E" : READABLE[grade],
                        // By day it doesn't matter for the stars.
                        opacity: dark[i] || i === chosen ? 1 : 0.45,
                      }}
                    >
                      {v === null ? "—" : v >= 99.5 ? <span className="tracking-[-0.06em]">100</span> : Math.round(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {/* Works with a mouse, a finger and the arrow keys. */}
        <input
          type="range"
          min={0}
          max={hours.length - 1}
          value={chosen}
          onChange={(e) => setChosen(Number(e.target.value))}
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse") return;
            const r = e.currentTarget.getBoundingClientRect();
            setChosen(Math.max(0, Math.min(hours.length - 1, Math.floor(((e.clientX - r.x) / r.width) * hours.length))));
          }}
          onPointerLeave={(e) => e.pointerType === "mouse" && setChosen(0)}
          aria-label="hour of the forecast"
          aria-valuetext={`${dayOf(at)}, ${short(at.hourLabel)}`}
          className="peer absolute inset-y-0 right-0 left-[45px] h-full! w-[calc(100%-45px)] cursor-crosshair opacity-0 lg:left-[69px] lg:w-[calc(100%-69px)]"
        />
        <span aria-hidden className="pointer-events-none absolute -inset-1.5 hidden rounded-md outline-2 outline-pink-200 peer-focus-visible:block" />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[12px] font-semibold">
        <p className="text-cream/80">
          <span className="text-amber-100">{chosen === 0 ? "now" : `${dayOf(at)}, ${short(at.hourLabel)}`}</span>
          {" · "}
          {say(at.cloudCoverPct, "%")} cloud · {say(at.humidityPct, "%")} humidity · wind {say(at.windKph, " km/h")} · {say(at.precipProbPct, "%")} rain ·{" "}
          {say(at.temperatureC, " °C")}
          {at.temperatureC === null ? "" : ` (${Math.round(at.temperatureC * 1.8 + 32)} °F)`}
        </p>
        <p className="flex items-center gap-1 text-[11px] text-cream/60">
          good
          {GRADES.map((c) => (
            <span key={c} aria-hidden className="h-2.5 w-4 rounded-[3px]" style={{ background: c }} />
          ))}
          bad for stars
        </p>
      </div>
    </div>
  );
}

/** The longest stretch of clear, dark hours, in words. */
function bestHours(hours: HourlyForecast[], dark: boolean[], dayOf: (h: HourlyForecast) => string): string {
  if (!dark.some(Boolean)) return "it doesn’t get dark here these days";
  if (hours.every((h) => h.cloudCoverPct === null)) return "";
  let best = { from: 0, count: 0, cloud: 100 };
  for (let i = 0; i < hours.length; i++) {
    let [count, cloud] = [0, 0];
    while (i + count < hours.length && dark[i + count] && (hours[i + count].cloudCoverPct ?? 100) <= 35 && (hours[i + count].precipProbPct ?? 0) <= 30) {
      cloud += hours[i + count].cloudCoverPct ?? 0;
      count++;
    }
    if (count > best.count) best = { from: i, count, cloud: cloud / count };
    i += count;
  }
  if (!best.count) return "no clear, dark hours in sight ☁";
  const [first, after] = [hours[best.from], hours[best.from + best.count]];
  const until = after ? ` to ${short(after.hourLabel)}` : " on";
  return `✦ best for stars: ${best.from === 0 ? "now" : `${dayOf(first)} ${short(first.hourLabel)}`}${until}, ${Math.round(best.cloud)}% cloud`;
}
