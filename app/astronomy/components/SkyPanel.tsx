"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { altitudeOf, between, directionOf, lightWord, seenFrom, standingAt, type Vector } from "@/lib/astronomy/chart";
import { placeTitle, type Location } from "@/lib/astronomy/location";
import type { Night, Wanderer } from "@/lib/astronomy/night";
import { readFigures, readStars, type Figure, type SkyNames, type Stars } from "@/lib/astronomy/stars";
import { MAPS } from "@/app/explore/surfaces";
import { clockTime, fromNow } from "@/lib/clock";
import { drawSky, loadMilkyWay, skyColours, type MilkyWay, type Seen, type Spot } from "./sky-drawing";

type Heavens = { stars: Stars; figures: Figure[]; names: Map<number, string> };
let heavens: Promise<Heavens> | null = null;
/** The stars, loaded once however often they are looked at. */
const loadHeavens = () =>
  (heavens ??= Promise.all([
    fetch(MAPS.stars).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))),
    fetch(MAPS.sky).then((r): Promise<SkyNames> => (r.ok ? r.json() : Promise.reject(r.status))),
  ])
    .then(([stars, names]) => ({ stars: readStars(stars), figures: readFigures(names), names: new Map(names.stars) }))
    .catch((e) => {
      heavens = null; // tried again the next time
      throw e;
    }));

const HOUR = 60;
/** How far down something is when it seems to touch the horizon: the air lifts
 *  it, and of the Sun and the Moon the upper edge counts. */
const edge = (id: Wanderer["id"]) => (id === "sun" || id === "moon" ? -0.83 : -0.57);
const isUp = (w: Seen) => altitudeOf(w.seen) > edge(w.id);
const MARK: Record<Wanderer["id"], string> = { sun: "#FAC775", moon: "#FFF6E4", mercury: "#E9D3BF", venus: "#FFF4D6", mars: "#FF9F7F", jupiter: "#FFE0B2", saturn: "#F6D58F" };

function placeOf(w: Wanderer, minutes: number): Vector {
  const i = Math.max(0, Math.min(w.path.length - 2, Math.floor(minutes / HOUR)));
  return between(w.path[i], w.path[i + 1], minutes / HOUR - i);
}

/** Tonight's sky, to walk through from sunset to sunrise. */
export function SkyPanel({
  night,
  nowISO,
  location,
  faintest,
}: {
  night: Night;
  nowISO: string;
  location: Location;
  /** The faintest star one can see from here, if that's known. */
  faintest: number | null;
}) {
  const start = useMemo(() => new Date(night.startISO).getTime(), [night.startISO]);
  // Minutes since the night began. (Negative during the day before it.)
  const now = (new Date(nowISO).getTime() - start) / 60_000;
  const { lat, lon, timezone } = location;
  // It opens with the sky as it is right now, and by day with the first dark hour.
  const opening = useMemo(() => {
    if (now >= 0 && now <= night.minutes) return now;
    const sun = night.wanderers[0];
    const heights = Array.from({ length: Math.floor(night.minutes / 10) }, (_, i) => altitudeOf(seenFrom(standingAt(start + i * 600_000, lat, lon), placeOf(sun, i * 10))));
    const dark = heights.findIndex((h) => h < -15);
    return 10 * (dark < 0 ? heights.indexOf(Math.min(...heights)) : dark);
  }, [now, night, start, lat, lon]);
  const [picked, setPicked] = useState<number | null>(null);
  const minutes = Math.min(night.minutes, picked ?? opening);
  const [playing, setPlaying] = useState(false);
  const [chosen, setChosen] = useState<Spot | null>(null);

  const clock = (m: number) => clockTime(start + m * 60_000, timezone);
  const skyAt = (m: number): Seen[] => {
    const standing = standingAt(start + m * 60_000, lat, lon);
    return night.wanderers.map((w) => ({
      id: w.id,
      magnitude: w.magnitude,
      seen: seenFrom(standing, placeOf(w, m)),
      lit: w.lit ? w.lit[0] + ((w.lit[1] - w.lit[0]) * m) / night.minutes : 1,
    }));
  };
  const seen = skyAt(minutes);
  const sunUp = altitudeOf(seen[0].seen);
  const morning = altitudeOf(skyAt(Math.min(night.minutes, minutes + 5))[0].seen) > sunUp;

  // How light it is along the slider, and when things rise and set.
  const { track, horizons } = useMemo(() => {
    const steps = Array.from({ length: 25 }, (_, i) => (i / 24) * night.minutes);
    const track = steps.map((m, i) => {
      const [overhead, horizon] = skyColours(altitudeOf(skyAt(m)[0].seen));
      return `rgb(${overhead.map((v, k) => Math.round((v + horizon[k]) / 2)).join()}) ${((i / 24) * 100).toFixed(1)}%`;
    });
    const horizons: Partial<Record<string, { rises?: number; sets?: number }[]>> = {};
    let before = skyAt(0);
    for (let m = 5; m <= night.minutes; m += 5) {
      const here = skyAt(m);
      here.forEach((w, i) => {
        const [was, is] = [before[i], w].map((x) => altitudeOf(x.seen) - edge(x.id));
        if (was > 0 === is > 0) return;
        const at = m - 5 * (is / (is - was)); // between the two
        (horizons[w.id] ??= []).push(is > 0 ? { rises: at } : { sets: at });
      });
      before = here;
    }
    return { track: `linear-gradient(90deg, ${track.join()})`, horizons };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [night, lat, lon]);

  // The night in twenty seconds.
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(t) {
      const passed = Math.max(0, Math.min(100, t - last)); // (the first frame may be from before the click)
      last = t;
      setPicked((m) => Math.min(night.minutes, (m ?? opening) + (passed / 20_000) * night.minutes));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, night.minutes, opening]);
  if (playing && minutes >= night.minutes) setPlaying(false);

  function walk(to: number | null) {
    setPlaying(false);
    setPicked(to);
  }

  const up = seen.filter(isUp);
  const away = Math.round(minutes - now);
  const nowInside = now >= 0 && now <= night.minutes;
  return (
    // On a phone the slider comes right after the map, so that one sees what it does.
    // Beside the map, the clock and its buttons keep their place: what is below
    // them changes while the night plays.
    <div className="grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1fr)_290px] lg:grid-rows-[auto_1fr]">
      <SkyMap at={start + minutes * 60_000} location={location} seen={seen} faintest={faintest} chosen={chosen} onChoose={setChosen} label={`the sky at ${clock(minutes)}: ${up.map((w) => w.id).join(", ") || "stars only"}`} />

      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:col-start-2 lg:row-start-1 lg:flex-col lg:items-start lg:pt-20">
          <div>
            <p className="font-script text-[40px] leading-none whitespace-nowrap text-cream">{clock(minutes)}</p>
            <p className="mt-1.5 text-xs font-semibold text-cream/70">
              {fromNow(away)} · {lightWord(sunUp, morning)}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                if (!playing && minutes >= night.minutes) setPicked(0);
                setPlaying(!playing);
              }}
              className="lift rounded-pill border border-pink-200/50 bg-pink-200/20 px-3 py-1.5 text-xs font-semibold text-cream hover:bg-pink-200/35"
            >
              {playing ? "❚❚ pause" : "▶ play the night"}
            </button>
            {nowInside ? (
              <button
                type="button"
                onClick={() => walk(null)}
                disabled={!away}
                className="rounded-pill border border-cream/20 bg-cream/10 px-3 py-1.5 text-xs font-semibold text-cream hover:bg-cream/20 disabled:opacity-40"
              >
                ↺ now
              </button>
            ) : null}
          </div>
      </div>

      <div className="flex min-w-0 flex-col gap-5 max-lg:order-last lg:col-start-2 lg:row-start-2">
        <ul className="grid gap-x-4 gap-y-1.5 text-[13px] font-semibold sm:grid-cols-2 lg:grid-cols-1">
          {seen
            .filter((w) => w.id !== "sun")
            .sort((a, b) => Number(isUp(b)) - Number(isUp(a)) || a.magnitude - b.magnitude)
            .map((w) => {
              const shown = isUp(w);
              const next = horizons[w.id]?.find((h) => (h.rises ?? h.sets ?? 0) > minutes);
              return (
                <li key={w.id} className={"flex items-baseline gap-2 " + (shown ? "text-cream" : "text-cream/55")}>
                  <span aria-hidden className="h-2 w-2 shrink-0 self-center rounded-full" style={{ background: MARK[w.id], opacity: shown ? 1 : 0.35, boxShadow: shown ? `0 0 8px ${MARK[w.id]}` : "none" }} />
                  <span className="w-[62px] shrink-0">{w.id}</span>
                  <span className="min-w-0 text-[12px] font-medium opacity-80">
                    {shown ? `${Math.max(1, Math.round(altitudeOf(w.seen)))}° up, ${directionOf(w.seen)}` : next?.rises ? `rises ${clock(next.rises)}` : "not up any more"}
                  </span>
                </li>
              );
            })}
        </ul>
        <Overhead at={start + minutes * 60_000} lat={lat} lon={lon} dark={sunUp < -7} faintest={faintest} place={location.name} />
      </div>

      <div className="lg:col-span-2 lg:row-start-3">
        <input
          type="range"
          min={0}
          max={night.minutes}
          step={1}
          value={Math.round(minutes)}
          onChange={(e) => walk(Number(e.target.value))}
          aria-label="time of night"
          aria-valuetext={clock(minutes)}
          className="slider-sky w-full"
          style={{ "--sky": track } as React.CSSProperties}
        />
        <div className="mt-1 flex justify-between text-[11px] font-semibold text-cream/60">
          <span>{clock(0)}</span>
          <span>{clock(night.minutes)}</span>
        </div>
      </div>
    </div>
  );
}

/** The constellations high above, and how many stars one can see. */
function Overhead({ at, lat, lon, dark, faintest, place }: { at: number; lat: number; lon: number; dark: boolean; faintest: number | null; place: string }) {
  const sky = useHeavens();
  // (Every five minutes is often enough.)
  const time = Math.round(at / 300_000) * 300_000;
  const found = useMemo(() => {
    if (!sky) return null;
    const standing = standingAt(time, lat, lon);
    const high = sky.figures
      .map((f) => ({ f, up: seenFrom(standing, f.middle)[2] }))
      .filter(({ f, up }) => up > 0.7 && f.lines.flat().length > 5)
      .sort((a, b) => b.up - a.up)
      .slice(0, 5);
    let [all, here] = [0, 0];
    for (let i = 0; i < sky.stars.count; i++) {
      const [x, y, z] = sky.stars.places.subarray(i * 3, i * 3 + 3);
      if (standing.up[0] * x + standing.up[1] * y + standing.up[2] * z < 0.08) continue;
      all++;
      if (faintest !== null && sky.stars.magnitudes[i] <= faintest) here++;
    }
    return { high, all, here };
  }, [sky, time, lat, lon, faintest]);
  if (!found || !dark) return null;
  const tens = (n: number) => (n < 30 ? n : Math.round(n / 10) * 10).toLocaleString("en-US");
  return (
    <div className="border-t border-cream/15 pt-4 text-[13px] font-medium leading-relaxed text-cream/80">
      <p>
        <span className="label mb-1 block text-pink-200">high above you</span>
        {found.high.map(({ f }, i) => (
          <span key={f.id} title={f.meaning}>
            {i ? " · " : ""}
            {f.name}
          </span>
        ))}
      </p>
      {faintest !== null && found.here < found.all * 0.9 ? (
        <p className="mt-2 text-[12px] text-cream/65">
          about {tens(found.here)} stars can be seen from {place === "my location" ? "where you are" : placeTitle(place).split(",")[0]}. far from any city it would be {tens(found.all)}.
        </p>
      ) : null}
    </div>
  );
}

function useHeavens(): Heavens | null {
  const [sky, setSky] = useState<Heavens | null>(null);
  useEffect(() => {
    let current = true;
    loadHeavens().then(
      (s) => current && setSky(s),
      () => {} // then it's a sky with planets only
    );
    return () => {
      current = false;
    };
  }, []);
  return sky;
}

/** The map itself. Pointing at something says what it is. */
function SkyMap({
  at,
  location: { lat, lon },
  seen,
  faintest,
  chosen,
  onChoose,
  label,
}: {
  at: number;
  location: Location;
  seen: Seen[];
  faintest: number | null;
  chosen: Spot | null;
  onChoose: (spot: Spot | null) => void;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const script = useRef<HTMLSpanElement>(null);
  const spots = useRef<Spot[]>([]);
  const sky = useHeavens();
  const [milkyWay, setMilkyWay] = useState<MilkyWay | null>(null);
  const [size, setSize] = useState(0);
  const [fonts, setFonts] = useState(0); // counts up when they have arrived

  useEffect(() => {
    let current = true;
    loadMilkyWay(MAPS.milkyWay).then((m) => current && setMilkyWay(m), () => {});
    document.fonts?.ready.then(() => current && setFonts((n) => n + 1));
    const measure = new ResizeObserver(([entry]) => setSize(Math.round(entry.contentRect.width)));
    measure.observe(box.current!);
    return () => {
      current = false;
      measure.disconnect();
    };
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c || size < 120) return; // (while the page is still being put together)
    const sharp = Math.min(3, window.devicePixelRatio || 1);
    if (c.width !== Math.round(size * sharp)) c.width = c.height = Math.round(size * sharp);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(sharp, 0, 0, sharp, 0, 0);
    spots.current = drawSky(ctx, {
      size,
      standing: standingAt(at, lat, lon),
      wanderers: seen,
      stars: sky?.stars ?? null,
      figures: sky?.figures ?? [],
      names: sky?.names ?? new Map(),
      milkyWay,
      faintest,
      chosen: chosen?.key ?? null,
      fonts: { text: getComputedStyle(c).fontFamily, script: getComputedStyle(script.current!).fontFamily },
    });
  }, [at, lat, lon, seen, sky, milkyWay, faintest, chosen, size, fonts]);

  function pointAt(e: React.PointerEvent) {
    const r = canvas.current!.getBoundingClientRect();
    const [x, y] = [e.clientX - r.x, e.clientY - r.y];
    const near = spots.current
      .map((s) => ({ s, far: Math.hypot(s.x - x, s.y - y) }))
      .filter(({ s, far }) => far < s.reach * (e.pointerType === "touch" ? 1.5 : 1))
      // A planet comes before a star, and a star before a constellation's lines.
      .sort((a, b) => RANK[a.s.kind] - RANK[b.s.kind] || a.far - b.far)[0]?.s;
    if (near?.key !== chosen?.key || near?.kind !== chosen?.kind) onChoose(near ?? null);
  }

  // Where it is by now (the sky turns while one looks).
  const here = chosen && (spots.current.find((s) => s.kind === chosen.kind && s.key === chosen.key) ?? null);
  const about = here && describe(here, sky, seen, standingAt(at, lat, lon));
  return (
    <div ref={box} className="relative mx-auto aspect-square w-full max-w-[600px] lg:col-start-1 lg:row-span-2 lg:row-start-1">
      <div aria-hidden className="absolute inset-[26px] rounded-full bg-skynavy-900" />
      <span ref={script} aria-hidden className="font-script" />
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        data-testid="sky-map"
        onPointerMove={(e) => e.pointerType === "mouse" && pointAt(e)}
        onPointerDown={pointAt}
        onPointerLeave={(e) => e.pointerType === "mouse" && onChoose(null)}
        className="absolute inset-0 h-full w-full"
      />
      {about ? (
        <p
          role="status"
          className="pointer-events-none absolute z-10 w-max max-w-[210px] rounded-md bg-white px-3 py-2 text-[12px] font-semibold leading-snug text-pink-800 shadow-soft"
          style={{ left: Math.max(4, Math.min(size - 214, here.x - 105)), top: here.y > size * 0.62 ? undefined : here.y + 16, bottom: here.y > size * 0.62 ? size - here.y + 16 : undefined }}
        >
          {about[0]}
          <span className="block text-[11px] font-medium text-lavender-600">{about[1]}</span>
        </p>
      ) : null}
    </div>
  );
}
const RANK = { body: 0, star: 1, figure: 2 };

function describe(spot: Spot, sky: Heavens | null, seen: Seen[], standing: ReturnType<typeof standingAt>): [string, string] | null {
  const where = (v: Vector) => `${Math.max(0, Math.round(altitudeOf(v)))}° up, ${directionOf(v)}`;
  if (spot.kind === "body") {
    const body = seen.find((w) => w.id === spot.key)!;
    return [body.id === "moon" ? `the moon, ${Math.round(body.lit * 100)}% lit` : body.id === "sun" ? "the sun" : body.id, where(body.seen)];
  }
  if (!sky) return null;
  if (spot.kind === "star") {
    const i = Number(spot.key);
    const place = [...sky.stars.places.subarray(i * 3, i * 3 + 3)] as Vector;
    // The constellation whose lines go through it, if any.
    const home = sky.figures.find((f) => f.lines.some((l) => l.some((p) => p[0] * place[0] + p[1] * place[1] + p[2] * place[2] > 0.99999)));
    return [sky.names.get(i)! + (home ? `, in ${home.name}` : ""), `${where(seenFrom(standing, place))} · magnitude ${sky.stars.magnitudes[i].toFixed(1).replace("-", "−")}`];
  }
  const figure = sky.figures.find((f) => f.id === spot.key)!;
  return [figure.name, figure.meaning];
}
