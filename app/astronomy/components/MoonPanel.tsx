"use client";

import { useMemo, useState } from "react";
import { moonAt, moonLit, type MoonSnapshot } from "@/lib/astronomy/moon";
import type { MoonPhaseEvent } from "@/lib/astronomy/moon-events";
import { placeTitle, type Location } from "@/lib/astronomy/location";
import { clockTime, fromNow, monthDay } from "@/lib/clock";
import { MoonDisk } from "./MoonDisk";

// Five minutes between two positions of the slider. Each one is worked out
// when it's reached (SunCalc, cheap).
const STEP = 5 * 60_000;
const PHASE = { new: 0, "first-quarter": 0.25, full: 0.5, "last-quarter": 0.75 } as Record<string, number>;

/** The Moon now, and over the coming month. */
export function MoonPanel({
  initialSnapshot,
  startISO,
  endISO,
  nowISO,
  events,
  location,
}: {
  initialSnapshot: MoonSnapshot;
  startISO: string;
  endISO: string;
  nowISO: string;
  events: MoonPhaseEvent[];
  location: Location;
}) {
  const [start, end, now] = [startISO, endISO, nowISO].map((iso) => new Date(iso).getTime());
  const { timezone } = location;
  // Now, until somebody picks another moment. Tapping an event gives its exact
  // minute: an eclipse may be months away, far beyond the end of the slider.
  const [picked, setPicked] = useState<number | null>(null);
  const at = picked ?? now;
  const moon = useMemo(() => (at === now ? initialSnapshot : moonAt(new Date(at), location)), [at, now, initialSnapshot, location]);

  // The rail is as bright as the Moon on that day.
  const rail = useMemo(() => {
    const steps = Array.from({ length: 41 }, (_, i) => {
      const lit = moonLit(new Date(start + ((end - start) * i) / 40));
      return `color-mix(in oklab, #15123A, #FFF1D2 ${Math.round(lit * 100)}%) ${(i * 2.5).toFixed(1)}%`;
    });
    return `linear-gradient(90deg, ${steps.join()})`;
  }, [start, end]);

  return (
    <section id="moon" className="night scroll-mt-6 rounded-lg bg-skynavy-700 border border-skynavy-500 shadow-soft text-cream p-5 sm:p-6 md:p-8 flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 className="label text-pink-200">the moon ✦</h2>
          <p className="font-script text-cream text-[34px] leading-none mt-1.5">{moon.phaseName}</p>
        </div>
        <p className="text-xs text-cream/70 font-semibold sm:text-right">
          <span className="text-cream">
            {monthDay(at, timezone)}, {clockTime(at, timezone)}
          </span>
          <br className="max-sm:hidden" />
          <span className="sm:hidden"> · </span>
          {fromNow((at - now) / 60_000)}
        </p>
      </header>

      <div className="flex flex-col md:flex-row md:items-center gap-6 md:gap-10">
        <div className="self-center shrink-0">
          <MoonDisk phaseFraction={moon.phaseFraction} size={220} glow southern={location.lat < 0} />
        </div>
        <dl className="grid w-full flex-1 min-w-0 grid-cols-2 gap-3 lg:grid-cols-3">
          <Metric label="lit" value={`${Math.round(moon.illumination * 100)}%`} sub="of the side we see" />
          <Metric label="age" value={`${moon.ageDays.toFixed(1)} days`} sub="since new moon" />
          <Metric label="distance" value={`${(Math.round(moon.distanceKm / 1000) * 1000).toLocaleString("en-US")} km`} sub={howFar(moon.distanceKm)} />
          <Metric label="rises" value={clockTime(moon.riseISO, timezone)} sub="on that day" />
          <Metric label="sets" value={clockTime(moon.setISO, timezone)} sub="on that day" />
          <Metric label="height" value={moon.aboveHorizon ? `${Math.round(moon.altDeg)}° up` : "below"} sub={`in ${placeTitle(location.name)}`} />
        </dl>
      </div>

      <div>
        <input
          type="range"
          min={0}
          max={Math.round((end - start) / STEP)}
          step={1}
          value={Math.round((at - start) / STEP)}
          onChange={(e) => setPicked(start + Number(e.target.value) * STEP)}
          aria-label="day of the moon"
          aria-valuetext={`${monthDay(at, timezone)}, ${moon.phaseName}`}
          className="slider-sky w-full"
          style={{ "--sky": rail } as React.CSSProperties}
        />
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-cream/60 font-semibold">
          <span>{monthDay(start, timezone)}</span>
          <button
            type="button"
            onClick={() => setPicked(null)}
            disabled={at === now}
            className="rounded-pill border border-cream/20 bg-cream/10 px-3 py-1 text-[11px] text-cream hover:bg-cream/20 disabled:opacity-40"
          >
            ↺ now
          </button>
          <span>{monthDay(end, timezone)}</span>
        </div>
      </div>

      <div>
        <h3 className="label text-pink-200 mb-3">coming up</h3>
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => {
            const eclipse = ev.kind === "lunar-eclipse" || ev.kind === "solar-eclipse";
            const time = new Date(ev.iso).getTime();
            return (
              <li key={ev.iso + ev.kind}>
                <button
                  type="button"
                  onClick={() => setPicked(time)}
                  aria-pressed={at === time}
                  className={
                    "lift flex h-full w-full items-center gap-3 rounded-md border px-3.5 py-2.5 text-left text-[13px] font-semibold " +
                    (eclipse ? "border-amber-100/35 bg-amber-100/10 text-amber-100 hover:bg-amber-100/20 " : "border-cream/15 bg-cream/5 text-cream hover:bg-cream/10 ") +
                    (at === time ? "outline-2 outline-pink-200" : "")
                  }
                >
                  {eclipse ? <EclipseIcon solar={ev.kind === "solar-eclipse"} /> : <MoonDisk phaseFraction={PHASE[ev.kind]} size={30} southern={location.lat < 0} />}
                  <span className="min-w-0">
                    {ev.name}
                    {ev.detail ? <span className="font-medium opacity-75">, {ev.detail}</span> : null}
                    <span className="block text-[11.5px] font-medium opacity-75">
                      {fromNow((time - now) / 60_000)} · {monthDay(time, timezone)}, {clockTime(time, timezone)}
                    </span>
                    {ev.localNote ? (
                      <span className={"block text-[11.5px] font-medium " + (ev.visibleHere ? "" : "text-cream/55")}>
                        {ev.visibleHere ? "✓ " : ""}
                        {ev.localNote}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/** It comes as close as 356,000 km and goes as far as 407,000. */
const howFar = (km: number) => (km < 367_000 ? "close, and a little bigger" : km > 397_000 ? "far, and a little smaller" : "from the Earth");

function EclipseIcon({ solar }: { solar: boolean }) {
  return (
    <svg aria-hidden width="30" height="30" viewBox="0 0 30 30" className="shrink-0">
      {solar ? (
        <>
          <circle cx="15" cy="15" r="14" fill="#FAC775" opacity=".3" />
          <circle cx="15" cy="15" r="11.5" fill="#FAC775" />
          <circle cx="15" cy="15" r="9.5" fill="#0F0D2E" />
        </>
      ) : (
        <>
          <circle cx="15" cy="15" r="13" fill="#A4543C" />
          <circle cx="11" cy="11" r="3" fill="#7C3B30" opacity=".7" />
          <circle cx="18" cy="17" r="4" fill="#7C3B30" opacity=".6" />
          <path d="M3.5 21A13 13 0 0 0 26 22 15 12 0 0 1 3.5 21Z" fill="#F6D3A4" opacity=".75" />
        </>
      )}
    </svg>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-md bg-skynavy-900/60 border border-skynavy-500 px-3.5 py-2.5">
      <dt className="label text-pink-200">{label}</dt>
      <dd className="mt-1 font-script text-[23px] leading-tight text-cream">
        {value}
        {sub ? <span className="block font-sans text-[11px] font-medium text-cream/60">{sub}</span> : null}
      </dd>
    </div>
  );
}
