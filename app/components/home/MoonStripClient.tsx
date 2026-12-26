"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MoonDisk } from "@/app/astronomy/components/MoonDisk";
import { placeTitle } from "@/lib/astronomy/location";
import { moonAt, moonLit, type MoonSnapshot } from "@/lib/astronomy/moon";
import type { MoonPhaseEvent } from "@/lib/astronomy/moon-events";
import { clockTime, fromNow, monthDay } from "@/lib/clock";
import { useSavedLocation } from "./useHomeSky";

const DAYS = 15; // to either side of today
const HOUR = 3_600_000;

/** The Moon now, and a slider through its month. */
export function MoonStripClient({ initialSnapshot, nowISO, events }: { initialSnapshot: MoonSnapshot; nowISO: string; events: MoonPhaseEvent[] }) {
  // First for the site's own place, then for the one this visitor has chosen.
  const { location } = useSavedLocation();
  const now = useMemo(() => new Date(nowISO).getTime(), [nowISO]);
  const [hours, setHours] = useState(0);
  const [moon, setMoon] = useState(initialSnapshot);
  useEffect(() => setMoon(moonAt(new Date(now + hours * HOUR), location)), [now, hours, location]);

  // The rail is as bright as the Moon on that day.
  const rail = useMemo(() => {
    const steps = Array.from({ length: 25 }, (_, i) => {
      const lit = moonLit(new Date(now + ((i / 12 - 1) * DAYS * 24) * HOUR));
      return `color-mix(in oklab, #15123A, #FFF1D2 ${Math.round(lit * 100)}%) ${((i / 24) * 100).toFixed(1)}%`;
    });
    return `linear-gradient(90deg, ${steps.join()})`;
  }, [now]);
  const next = events[0];
  const at = now + hours * HOUR;

  return (
    <section className="night flex flex-col justify-between gap-5 rounded-lg border border-skynavy-500 bg-skynavy-700 p-5 text-cream shadow-soft sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="label text-pink-200">the moon ✦</h2>
        <Link href="/astronomy#moon" className="-my-1 rounded-pill px-2 py-1 text-xs font-semibold text-cream/75 hover:text-cream">
          more →
        </Link>
      </div>
      <div className="flex items-center gap-5 sm:gap-7">
        <MoonDisk phaseFraction={moon.phaseFraction} size={104} glow southern={location.lat < 0} />
        <div className="min-w-0">
          <p className="font-script text-[30px] leading-tight text-cream">{moon.phaseName}</p>
          <p className="mt-1 text-[13px] font-medium leading-relaxed text-cream/75">
            {Math.round(moon.illumination * 100)}% lit
            <br />
            {[["rises", moon.riseISO], ["sets", moon.setISO]].map(([word, iso]) => (iso ? `${word} ${clockTime(iso, location.timezone)}`.replaceAll(" ", "\u00a0") : "")).filter(Boolean).join(", ")}
            {next ? (
              <>
                <br />
                {next.name} {fromNow((new Date(next.iso).getTime() - now) / 60_000)}
              </>
            ) : null}
          </p>
        </div>
      </div>
      <div>
        <input
          type="range"
          min={-DAYS * 24}
          max={DAYS * 24}
          step={1}
          value={hours}
          onChange={(e) => setHours(Number(e.target.value))}
          aria-label="walk the moon forward or back"
          aria-valuetext={`${monthDay(at, location.timezone)}, ${moon.phaseName}`}
          className="slider-sky w-full"
          style={{ "--sky": rail } as React.CSSProperties}
        />
        <div className="mt-1 flex min-h-7 items-center justify-between gap-3 text-xs font-medium text-cream/65">
          <span>
            {hours === 0 ? "right now" : `${monthDay(at, location.timezone)}, ${fromNow(hours * 60)}`} · {placeTitle(location.name)}
          </span>
          {hours ? (
            <button type="button" onClick={() => setHours(0)} className="rounded-pill border border-cream/20 bg-cream/10 px-2.5 py-1 text-[11px] font-semibold text-cream hover:bg-cream/20">
              ↺ now
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
