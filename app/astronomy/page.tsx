import type { Metadata } from "next";
import { PageShell } from "../components/PageShell";
import { locationFromSearchParams, placeTitle, type Location } from "@/lib/astronomy/location";
import { clockTime } from "@/lib/clock";
import { altitudeOf, seenFrom, standingAt } from "@/lib/astronomy/chart";
import { constellationName } from "@/lib/astronomy/constellations";
import { nightBetween, type Night } from "@/lib/astronomy/night";
import { darkNear, moonRiseAndSet, moonUpShare, nightNear } from "@/lib/astronomy/times";
import { moonAt } from "@/lib/astronomy/moon";
import { nextPhaseEvents, nextEclipses } from "@/lib/astronomy/moon-events";
import { computeTonightDSOs } from "@/lib/astronomy/deepsky";
import SunCalc from "suncalc";
import { fetchTonightWeather, fetchHourlyForecast } from "@/lib/astronomy/weather";
import { pickRecommendation } from "@/lib/astronomy/recommendation";
import { listAstrophotos, listAllAstrophotosAsAdmin } from "@/lib/supabase/astrophotos";
import { listAlbums, withCovers } from "@/lib/supabase/albums";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getGridSort } from "@/lib/supabase/settings";
import { countDeleted } from "@/lib/supabase/deleted";
import { LocationPicker } from "./LocationPicker";
import { SkyPanel } from "./components/SkyPanel";
import { WeatherGrid } from "./components/WeatherGrid";
import { MoonDisk } from "./components/MoonDisk";
import { MoonPanel } from "./components/MoonPanel";
import { DeepSkyPanel } from "./components/DeepSkyPanel";
import { AstrophotoGrid } from "./components/AstrophotoGrid";
import { IssPanel } from "./components/IssPanel";
import { parseBortle } from "@/lib/astronomy/bortle";
import { ATLAS_YEAR, fetchSkyBrightness } from "@/lib/astronomy/sky-brightness";
import { issPassesFor } from "@/lib/astronomy/iss";
import { AlbumCardGrid } from "../components/AlbumCardGrid";
import { AstrophotoAlbumAdmin } from "./components/AstrophotoAlbumAdmin";

export const metadata: Metadata = {
  title: "astronomy · my world",
  description: "tonight's sky + a slow album of astrophotos",
};

export const dynamic = "force-dynamic";

export default async function AstronomyPage(
  props: PageProps<"/astronomy">
) {
  const sp = await props.searchParams;
  const pickFirst = (v: string | string[] | undefined) =>
    Array.isArray(v) ? v[0] : v;
  const location = locationFromSearchParams({
    lat: pickFirst(sp?.lat),
    lon: pickFirst(sp?.lon),
    tz: pickFirst(sp?.tz),
    name: pickFirst(sp?.name),
  });

  const now = new Date();
  // Everything that has to be fetched starts now and runs side by side. The
  // forecast always spans 48 hours from now, whenever the page is loaded.
  const fetched = Promise.all([
    fetchSkyBrightness(location),
    fetchTonightWeather(location),
    fetchHourlyForecast(
      location,
      now.toISOString(),
      new Date(now.getTime() + 48 * 60 * 60_000).toISOString()
    ),
    getGridSort("astrophotos"),
    getCurrentAdmin().then(async (admin) => {
      const isAdmin = Boolean(admin);
      return Promise.all([
        isAdmin,
        isAdmin ? listAllAstrophotosAsAdmin() : listAstrophotos(),
        listAlbums("astrophotos", isAdmin),
        isAdmin ? countDeleted("astrophoto") : 0,
      ]);
    }),
    // ISS prediction: network + ~13k SGP4 steps.
    issPassesFor(location.lat, location.lon, now),
  ]);

  const bortle = parseBortle(pickFirst(sp?.sky));
  // Tonight, from half an hour before sunset to half an hour after sunrise.
  // Near the poles, where the Sun may do neither: the next twelve hours.
  const sun = nightNear(now, location);
  const start = sun ? new Date(sun.start.getTime() - 30 * 60_000) : now;
  const end = sun ? new Date(sun.end.getTime() + 30 * 60_000) : new Date(now.getTime() + 12 * HOUR);
  const night = nightBetween(start, end, location);
  // Moonrise around this night, even if it's after midnight.
  const moonTimes = moonRiseAndSet(new Date(start.getTime() - 5 * HOUR), location);

  // Moon: ship just an initial snapshot + bounds + events; MoonPanel
  // computes the slider snapshots on the fly (5-minute granularity)
  // via suncalc, which is already in the client bundle. The window
  // spans 3 days back → 3 days past the last phase event, so all 4
  // "next phases" pills land within the slider.
  const phaseEvents = nextPhaseEvents(now, 4);
  const { lunar, solar } = nextEclipses(now, location);
  // Pills shown on the moon panel: 4 quarter phases + the next lunar
  // and solar eclipses, sorted by date so they read chronologically.
  const moonEvents = [
    ...phaseEvents,
    ...(lunar ? [lunar] : []),
    ...(solar ? [solar] : []),
  ].sort((a, b) => a.iso.localeCompare(b.iso));
  const lastEventTs =
    phaseEvents.length > 0
      ? new Date(phaseEvents[phaseEvents.length - 1].iso).getTime()
      : now.getTime() + 30 * 24 * 60 * 60_000;
  const moonStart = new Date(now.getTime() - 3 * 24 * 60 * 60_000);
  const moonEnd = new Date(lastEventTs + 3 * 24 * 60 * 60_000);
  const moonInitialSnapshot = moonAt(now, location);

  const [atlasSky, weather, hourly, gridSort, pictures, iss] = await fetched;
  const [isAdmin, astrophotosResult, astrophotoAlbums, deletedCount] = pictures;

  // Deep sky: what climbs high while it's dark, and is bright enough for
  // this sky. A Moon that's up for most of the night counts against it.
  // How faint a target can be: the visitor's own word first, then the atlas.
  const maxMag = bortle?.dsoMaxMag ?? atlasSky?.faintest ?? 10;
  const dark = darkNear(now, location);
  const lit = moonInitialSnapshot.illumination;
  const moonUp = dark ? moonUpShare(dark, location) : 1;
  const ranked = dark ? computeTonightDSOs(location, dark, { minPeakAlt: 25, maxMag, moonIllumination: lit, moonAboveHorizonFraction: moonUp }) : [];
  const topTargets = ranked.slice(0, 8).map((t) => ({ ...t, constellation: constellationName(t.dso.con) }));
  const photographicCount = ranked.filter((r) => r.peakAltDeg >= 35 && r.dso.mag !== null && r.dso.mag < maxMag).length;
  const moonNote = moonWords(lit, moonUp);

  const nightHours = hourly.filter((h) => dark && h.cloudCoverPct !== null && new Date(h.iso) >= dark.start && new Date(h.iso) <= dark.end);
  const rec = pickRecommendation({
    cloudPct: nightHours.length ? nightHours.reduce((sum, h) => sum + h.cloudCoverPct!, 0) / nightHours.length : weather.cloudCoverPct,
    moonLit: lit,
    moonUp,
    planets: planetsOf(night, location),
  });

  const allAstrophotos =
    astrophotosResult.kind === "ok" ? astrophotosResult.astrophotos : [];
  const astrophotos = allAstrophotos.filter((a) => !a.album_id);
  const astrophotoAlbumsWithCovers = withCovers(astrophotoAlbums, allAstrophotos);
  return (
    <PageShell>
      <header className="mt-2">
        <p className="label text-lavender-600 mb-2">astronomy ✦</p>
        <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none">
          tonight&apos;s sky
        </h1>
        <p className="text-ink/80 text-sm mt-3 max-w-prose">
          what&apos;s up there, worked out live for one spot on Earth. walk
          through the night with the slider, or point at something to see what
          it is.
        </p>
        <nav aria-label="on this page" className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
          {[
            ["#moon", "☾ the moon"],
            ["#deep-sky", "✺ deep sky"],
            ["#station", "✧ space station"],
            ["#photos", "✿ astrophotos"],
          ].map(([href, name]) => (
            <a key={href} href={href} className="lift rounded-pill border border-lavender-200 bg-white/70 px-3 py-1.5 text-lavender-800 hover:border-lavender-400">
              {name}
            </a>
          ))}
        </nav>
      </header>

      <div className="flex flex-col gap-4">
        <LocationPicker current={location} bortle={bortle?.bortle ?? null} sky={atlasSky} />
        <section className="rounded-lg border-2 border-amber-100 bg-[linear-gradient(135deg,rgba(250,199,117,0.18)_0%,rgba(239,159,39,0.10)_100%)] px-5 py-4 md:flex md:items-baseline md:gap-6 md:px-6">
          <h2 className="shrink-0 font-script text-[28px] leading-tight text-amber-800">
            <span className="sr-only">tonight&apos;s recommendation: </span>
            {rec.headline}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ink/85">{rec.body}</p>
        </section>
      </div>

      {/* Dark navy panel */}
      <section id="tonight" className="rounded-lg bg-skynavy-700 border border-skynavy-500 shadow-soft text-cream p-4 sm:p-6 md:p-8 flex flex-col gap-7">
        {/* static for the night */}
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Metric label="sunset" value={clockTime(sun?.start, location.timezone)} sub={sun ? `up again ${clockTime(sun.end, location.timezone)}` : "not today, this far north or south"} />
          <Metric label="moonrise" value={clockTime(moonTimes.rise, location.timezone)} sub={moonTimes.set ? `sets ${clockTime(moonTimes.set, location.timezone)}` : undefined} />
          <Metric label="the moon" value={moonInitialSnapshot.phaseName} sub={`${Math.round(lit * 100)}% lit`}>
            <MoonDisk phaseFraction={moonInitialSnapshot.phaseFraction} size={34} southern={location.lat < 0} />
          </Metric>
          <Metric
            label="clouds now"
            value={weather.cloudCoverPct === null ? "—" : `${Math.round(weather.cloudCoverPct)}%`}
            sub={weather.temperatureC === null ? undefined : `${Math.round(weather.temperatureC)} °C, ${Math.round(weather.temperatureC * 1.8 + 32)} °F`}
          />
        </dl>

        <SkyPanel night={night} nowISO={now.toISOString()} location={location} faintest={bortle?.nelm ?? atlasSky?.nakedEye ?? null} />

        <WeatherGrid
          hours={hourly}
          dark={hourly.map((h) => (SunCalc.getPosition(new Date(h.iso), location.lat, location.lon).altitude * 180) / Math.PI < -12)}
          timezone={location.timezone}
        />

        <p className="-mb-2 text-[11px] leading-relaxed text-cream/50">
          for {placeTitle(location.name)}. stars: Yale Bright Star Catalogue · constellations:{" "}
          <Credit href="https://github.com/ofrohn/d3-celestial">d3-celestial</Credit> · milky way: NASA · weather:{" "}
          <Credit href="https://open-meteo.com/">Open-Meteo</Credit> · city lights:{" "}
          <Credit href="https://djlorenz.github.io/astronomy/lp/">light pollution atlas {ATLAS_YEAR}</Credit> by David Lorenz
        </p>
      </section>

      <MoonPanel
        initialSnapshot={moonInitialSnapshot}
        startISO={moonStart.toISOString()}
        endISO={moonEnd.toISOString()}
        nowISO={now.toISOString()}
        events={moonEvents}
        location={location}
      />

      <DeepSkyPanel
        darkStartISO={dark ? dark.start.toISOString() : null}
        darkEndISO={dark ? dark.end.toISOString() : null}
        nowISO={now.toISOString()}
        topTargets={topTargets}
        photographicCount={photographicCount}
        moonNote={moonNote}
        skyNote={
          bortle
            ? `bortle ${bortle.bortle} · ${bortle.label} — naked eye to ~mag ${bortle.nelm}, targets brighter than mag ${bortle.dsoMaxMag}`
            : atlasSky
              ? `${describeSky(atlasSky.times)} — naked eye to ~mag ${atlasSky.nakedEye.toFixed(1)}, targets brighter than mag ${atlasSky.faintest}`
              : null
        }
        magCutoff={maxMag}
        location={location}
      />

      <IssPanel result={iss} timezone={location.timezone} nowISO={now.toISOString()} />

      {/* Astrophoto album */}
      <section id="photos" className="mt-2 flex scroll-mt-6 flex-col gap-5">
        <header>
          <p className="label text-lavender-600 mb-2">astrophotos ✦</p>
          <h2 className="font-script text-pink-600 text-[32px] md:text-[40px] leading-none">
            slow album
          </h2>
          <p className="text-ink/80 text-sm mt-3 max-w-prose">
            things i pointed a telescope at. click any image for the full
            equipment story.
          </p>
        </header>

        {astrophotoAlbumsWithCovers.length > 0 ? (
          <div className="flex flex-col gap-3">
            <p className="label text-lavender-600">albums</p>
            <AlbumCardGrid
              albums={astrophotoAlbumsWithCovers}
              basePath="/astronomy/album"
            />
          </div>
        ) : null}

        {isAdmin ? (
          <AstrophotoAlbumAdmin existing={astrophotoAlbums} />
        ) : null}

        {astrophotos.length > 0 ? (
          <div className="flex flex-col gap-3">
            {astrophotoAlbumsWithCovers.length > 0 ? (
              <p className="label text-lavender-600">uncategorized</p>
            ) : null}
            <AstrophotoGrid
              initialSort={gridSort}
              astrophotos={astrophotos}
              isAdmin={isAdmin}
              albums={astrophotoAlbums}
              deletedCount={deletedCount}
            />
          </div>
        ) : null}
      </section>
    </PageShell>
  );
}

const HOUR = 3_600_000;

function moonWords(lit: number, up: number): string {
  const share = up > 0.97 ? "all night" : up < 0.03 ? "" : `for ${Math.round(up * 100)}% of the night`;
  if (!share || lit < 0.1) return `the moon hardly disturbs${lit < 0.1 ? ` (${Math.round(lit * 100)}% lit)` : ", it isn't up"}: great for faint nebulae`;
  return `the moon is ${Math.round(lit * 100)}% lit and up ${share}${lit * up > 0.5 ? ": faint ones will be hard to see" : ""}`;
}

/** Planets one can see with the naked eye at some time of the night. */
function planetsOf(night: Night, { lat, lon }: Location): string[] {
  const start = new Date(night.startISO).getTime();
  const high = (id: string, hour: number) => {
    const path = night.wanderers.find((w) => w.id === id)!.path;
    return altitudeOf(seenFrom(standingAt(start + hour * HOUR, lat, lon), path[hour]));
  };
  return night.wanderers
    .filter((w) => w.id !== "sun" && w.id !== "moon" && w.magnitude < 1.6 && w.path.some((_, hour) => high("sun", hour) < -5 && high(w.id, hour) > 10))
    .sort((a, b) => a.magnitude - b.magnitude)
    .map((w) => w.id);
}

function describeSky(times: number): string {
  if (times < 1.1) return "the sky here is as dark as it gets";
  return `city lights make the sky here ${times < 10 ? times.toFixed(1) : Math.round(times)}× as bright as a natural night`;
}

function Credit({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="underline decoration-cream/30 underline-offset-2 hover:text-cream">
      {children}
    </a>
  );
}

function Metric({ label, value, sub, children }: { label: string; value: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-skynavy-900/60 border border-skynavy-500 px-3.5 py-3 sm:px-4">
      <div className="min-w-0">
        <dt className="label text-pink-200">{label}</dt>
        <dd className="mt-1 font-script text-[22px] leading-tight text-cream sm:text-2xl">
          {value}
          {sub ? <span className="block font-sans text-[11px] font-semibold text-cream/60">{sub}</span> : null}
        </dd>
      </div>
      {children}
    </div>
  );
}
