"use client";

import { useMemo, useState } from "react";
import { altAtTime, dsoTypeLabel, properName, shortName, type DSOObservability } from "@/lib/astronomy/deepsky";
import { placeTitle, type Location } from "@/lib/astronomy/location";
import { clockTime, duration } from "@/lib/clock";
import { DeepSkyIcon } from "./DeepSkyIcon";

const STEP = 2 * 60_000; // of the slider
const POINTS = 40; // of a curve
/** (With the name of its constellation, which the page looks up.) */
export type Target = DSOObservability & { constellation: string };

type Props = {
  darkStartISO: string | null;
  darkEndISO: string | null;
  nowISO: string;
  topTargets: Target[];
  photographicCount: number;
  moonNote: string | null;
  /** How dark the sky is: looked up, or the visitor's own estimate. */
  skyNote?: string | null;
  /** Faintest magnitude counted as workable under that sky. */
  magCutoff?: number;
  location: Location;
};

/** Galaxies, clusters and nebulae that stand well tonight. */
export function DeepSkyPanel(props: Props) {
  const { darkStartISO, darkEndISO, moonNote, skyNote, location } = props;
  const dark = darkStartISO && darkEndISO ? { start: new Date(darkStartISO).getTime(), end: new Date(darkEndISO).getTime() } : null;
  return (
    <section id="deep-sky" className="night scroll-mt-6 rounded-lg bg-skynavy-700 border border-skynavy-500 shadow-soft text-cream p-5 sm:p-6 md:p-8 flex flex-col gap-6">
      <header className="flex flex-col gap-x-10 gap-y-3 md:flex-row md:items-end md:justify-between">
        <div className="shrink-0">
          <h2 className="label text-pink-200">deep sky tonight ✦</h2>
          <p className="font-script text-cream text-[34px] leading-none mt-1.5">
            {dark ? `${clockTime(dark.start, location.timezone)} → ${clockTime(dark.end, location.timezone)}` : "no true dark tonight"}
          </p>
          <p className="text-xs text-cream/60 font-semibold mt-1.5">
            {dark ? `${duration((dark.end - dark.start) / 60_000)} of true dark · ` : ""}
            {placeTitle(location.name)}
          </p>
        </div>
        {dark && (moonNote || skyNote) ? (
          <div className="flex max-w-[46ch] flex-col gap-1 text-xs font-medium leading-relaxed text-cream/75">
            {moonNote ? <p>☾ {moonNote}</p> : null}
            {skyNote ? <p>✦ {skyNote}</p> : null}
          </div>
        ) : null}
      </header>
      {dark ? (
        <Targets {...props} {...dark} />
      ) : (
        <p className="max-w-prose text-sm text-cream/80 leading-relaxed">
          the Sun doesn&apos;t sink deep enough tonight (18° below the horizon)
          for faint things to show. that&apos;s how it is this far from the
          equator around midsummer.
        </p>
      )}
    </section>
  );
}

function Targets({ nowISO, topTargets, photographicCount, magCutoff = 10, location, start, end }: Props & { start: number; end: number }) {
  const { lat, lon, timezone } = location;
  const now = new Date(nowISO).getTime();
  const nowInside = now >= start && now <= end;
  const [picked, setPicked] = useState<number | null>(null);
  const at = Math.max(start, Math.min(end, picked ?? now));
  const along = (at - start) / (end - start);

  const curves = useMemo(
    () =>
      topTargets.map(({ dso }) => {
        const heights = Array.from({ length: POINTS + 1 }, (_, i) => Math.max(0, altAtTime(dso.ra, dso.dec, lat, lon, new Date(start + ((end - start) * i) / POINTS))));
        return heights.map((h, i) => `${((i / POINTS) * 100).toFixed(1)},${(30 - (h / 90) * 28).toFixed(1)}`).join(" ");
      }),
    [topTargets, lat, lon, start, end]
  );

  if (!topTargets.length) {
    return <p className="text-sm text-cream/80">nothing stands higher than 25° tonight. another place, or another night, may do better.</p>;
  }
  return (
    <>
      <div>
        <p className="mb-2 flex items-baseline justify-between gap-3 text-xs font-semibold text-cream/70">
          <span>how high each one stands at</span>
          <span className="font-script text-[24px] leading-none text-cream">{clockTime(at, timezone)}</span>
        </p>
        <input
          type="range"
          min={0}
          max={Math.round((end - start) / STEP)}
          step={1}
          value={Math.round((at - start) / STEP)}
          onChange={(e) => setPicked(start + Number(e.target.value) * STEP)}
          aria-label="time of night for deep sky"
          aria-valuetext={clockTime(at, timezone)}
          className="w-full"
        />
        <div className="mt-1.5 flex items-center justify-between text-[11px] text-cream/60 font-semibold">
          <span>dusk</span>
          {nowInside ? (
            <button
              type="button"
              onClick={() => setPicked(null)}
              disabled={at === now}
              className="rounded-pill border border-cream/20 bg-cream/10 px-3 py-1 text-[11px] text-cream hover:bg-cream/20 disabled:opacity-40"
            >
              ↺ now
            </button>
          ) : null}
          <span>dawn</span>
        </div>
      </div>

      <div>
        <ul className="flex flex-col gap-2">
          {topTargets.map((t, i) => {
            const height = altAtTime(t.dso.ra, t.dso.dec, lat, lon, new Date(at));
            const up = height > 0;
            const name = properName(t.dso);
            return (
              <li
                key={t.dso.id}
                className={"flex items-center gap-3 rounded-md border border-skynavy-500/60 bg-skynavy-900/40 px-3 py-2.5 sm:gap-4 " + (up ? "" : "opacity-60")}
              >
                <DeepSkyIcon type={t.dso.type} />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 font-script text-[21px] leading-tight text-cream">{name ?? shortName(t.dso)}</p>
                  <p className="text-[11.5px] font-medium leading-snug text-cream/65">
                    {name ? `${shortName(t.dso)} · ` : ""}
                    {dsoTypeLabel(t.dso.type)} in {t.constellation}
                    {t.dso.mag !== null ? <span className="whitespace-nowrap"> · mag {t.dso.mag.toFixed(1)}</span> : null}
                  </p>
                </div>
                <div aria-hidden className="relative h-9 w-[150px] shrink-0 max-sm:hidden md:w-[220px]">
                  <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
                    <polygon points={`0,30 ${curves[i]} 100,30`} fill="#AFA9EC" opacity=".14" />
                    <polyline points={curves[i]} fill="none" stroke="#AFA9EC" strokeOpacity=".8" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                    <line x1="0" x2="100" y1="30" y2="30" stroke="#FFFAF3" strokeOpacity=".25" vectorEffect="non-scaling-stroke" />
                  </svg>
                  <span
                    className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-100 shadow-[0_0_8px_#FAC775]"
                    style={{ left: `${(along * 100).toFixed(2)}%`, top: `${(100 - (Math.max(0, height) / 90) * 93.3).toFixed(2)}%` }}
                  />
                </div>
                <p className="w-[96px] shrink-0 text-right text-[13px] font-semibold tabular-nums text-amber-100 sm:w-[118px]">
                  {up ? `${Math.round(height)}° up` : "not up"}
                  <span className="block text-[11px] font-medium leading-snug text-cream/60" title={`${Math.round(t.peakAltDeg)}° up then`}>
                    highest {clockTime(t.peakAtISO, timezone)}
                  </span>
                </p>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-cream/60 font-medium mt-3">
          and {Math.max(0, photographicCount - topTargets.length)}{" "}more that a camera can catch (brighter than mag {magCutoff}, higher than 35°).
        </p>
      </div>
    </>
  );
}
