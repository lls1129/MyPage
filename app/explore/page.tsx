import type { Metadata } from "next";
import { Credit } from "../components/Credit";
import { PageShell } from "../components/PageShell";
import { listPins, picturesOn } from "@/lib/supabase/pins";
import { countDeleted } from "@/lib/supabase/deleted";
import { getCurrentAdmin } from "@/lib/supabase/server";
import {
  getExplorePinMode,
  getPinDisplayMode,
  getCardPhotoMode,
} from "@/lib/supabase/settings";
import { Explorer } from "./Explorer";
import { PageHeader } from "../components/PageHeader";
import { FoldedMap } from "../components/drawings";

export const metadata: Metadata = {
  title: "explore · my world",
  description: "earth + moon, drop a pin",
};

export const dynamic = "force-dynamic";

export default async function ExplorePage(props: PageProps<"/explore">) {
  const sp = await props.searchParams;
  const pinParam = typeof sp.pin === "string" ? sp.pin : null;
  const [result, admin, pinMode, pinDisplay, cardPhoto] = await Promise.all([
    listPins(),
    getCurrentAdmin(),
    getExplorePinMode(),
    getPinDisplayMode(),
    getCardPhotoMode(),
  ]);
  const pins = result.kind === "ok" ? result.pins : [];

  // All at once, so that the cards on the globe, the panel and the viewer
  // don't have to ask again.
  const [pictures, deletedCount] = await Promise.all([picturesOn(pins), admin ? countDeleted("pin") : 0]);

  return (
    <PageShell>
      <PageHeader
        label="explore ✦"
        title="earth + moon"
        intro={`spin the globe, zoom in, ${admin ? "tap the surface to drop a pin and leave yourself a memory" : "tap pins to read the note that came with them"}.`}
        drawing={<FoldedMap />}
      />

      {result.kind === "schema-missing" ? (
        <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-6">
          <p className="label text-lavender-600">setup ✦</p>
          <h2 className="font-script text-pink-600 text-3xl mt-1">
            run the pins migration first
          </h2>
          <p className="text-sm text-ink/80 mt-3">
            paste{" "}
            <code className="tabular-nums bg-pink-50 px-1.5 rounded text-xs">
              supabase/migrations/0004_pins.sql
            </code>{" "}
            into Supabase Dashboard → SQL Editor → Run, then refresh.
          </p>
        </div>
      ) : null}

      {result.kind === "unconfigured" ? (
        <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-6 text-center">
          <p className="font-script text-pink-600 text-3xl">
            supabase isn&apos;t configured yet
          </p>
        </div>
      ) : null}

      {result.kind === "error" ? (
        <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-6">
          <p className="label text-lavender-600">error ✦</p>
          <p className="tabular-nums text-sm text-pink-600 mt-2">{result.message}</p>
        </div>
      ) : null}

      <Explorer
        initialPins={pins}
        isAdmin={Boolean(admin)}
        initialPinMode={pinMode}
        initialPinDisplay={pinDisplay}
        initialCardPhoto={cardPhoto}
        pictures={pictures}
        deletedCount={deletedCount}
        initialPinId={pins.some((p) => p.id === pinParam) ? pinParam : null}
      />

      <p className="-mt-1 px-1 text-[11px] leading-relaxed text-ink/60 max-sm:text-center">
        earth by day and by night: NASA’s{" "}
        <Credit href="https://nasa-gibs.github.io/gibs-api-docs/">Global Imagery Browse Services</Credit> · clouds:{" "}
        <Credit href="https://science.nasa.gov/earth/earth-observatory/collections/blue-marble/">NASA Blue Marble</Credit> ·
        moon and milky way: <Credit href="https://science.nasa.gov/svs/cgi-moon-kit/">NASA’s visualization studio</Credit> · stars: Yale Bright Star Catalogue ·
        constellations: <Credit href="https://github.com/ofrohn/d3-celestial">d3-celestial</Credit> · names and borders:{" "}
        <Credit href="https://www.naturalearthdata.com/">Natural Earth</Credit>
      </p>
    </PageShell>
  );
}
