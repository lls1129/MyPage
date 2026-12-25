import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PageShell } from "../../../components/PageShell";
import { getAstrophoto, listAstrophotoVersions, type Astrophoto } from "@/lib/supabase/astrophotos";
import { finishedOf } from "@/lib/compose/finished";
import { photoDateLabel } from "@/lib/photo-date";
import { linkPreview } from "@/lib/preview";
import { versionsOf } from "@/lib/versions";
import { listAlbums } from "@/lib/supabase/albums";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { AdminBar } from "./AdminBar";
import { PhotoComposition } from "../../../components/PhotoComposition";
import { VersionStrip } from "../../../components/VersionStrip";

export const dynamic = "force-dynamic";

/** What this visitor may see; asked for once, for the page and its preview. */
const load = cache(async (id: string) => {
  const admin = await getCurrentAdmin();
  const [result, albums] = await Promise.all([
    getAstrophoto(id, Boolean(admin)),
    listAlbums("astrophotos", Boolean(admin)),
  ]);
  return { admin, result, albums };
});

export async function generateMetadata(
  props: PageProps<"/astronomy/photo/[id]">
): Promise<Metadata> {
  const { result } = await load((await props.params).id);
  if (result.kind !== "ok") return { title: "astrophoto · my world" };
  const { object_name, caption, taken_at } = result.astrophoto;
  const date = photoDateLabel(taken_at);
  return linkPreview(
    object_name || "an astrophoto",
    (caption !== object_name && caption) || (date ? `captured ${date}` : "from a slow album of the night sky"),
    finishedOf(result.astrophoto)
  );
}

const TECH_FIELDS: { key: keyof Astrophoto; label: string }[] = [
  { key: "telescope", label: "telescope" },
  { key: "mount", label: "mount" },
  { key: "camera", label: "camera" },
  { key: "exposure_stack", label: "exposure" },
  { key: "processing", label: "processing" },
  { key: "location", label: "location" },
];

export default async function AstrophotoDetailPage(
  props: PageProps<"/astronomy/photo/[id]">
) {
  const { admin, result, albums } = await load((await props.params).id);

  if (result.kind === "not-found") notFound();
  if (result.kind === "schema-missing" || result.kind === "unconfigured") {
    return (
      <PageShell>
        <section className="max-w-[640px] mx-auto w-full mt-6">
          <p className="text-sm text-ink/80">astrophoto storage isn&apos;t set up yet.</p>
        </section>
      </PageShell>
    );
  }
  if (result.kind === "error") {
    return (
      <PageShell>
        <section className="max-w-[640px] mx-auto w-full mt-6">
          <p className="tabular-nums text-sm text-pink-600">{result.message}</p>
        </section>
      </PageShell>
    );
  }

  const photo = result.astrophoto;
  const date = photoDateLabel(photo.taken_at) ?? photoDateLabel(photo.created_at);
  const techRows = TECH_FIELDS.filter((f) => Boolean(photo[f.key]));
  const versions = await listAstrophotoVersions(photo, Boolean(admin));

  return (
    <PageShell>
      <article className="max-w-[960px] mx-auto w-full">
        <Link
          href="/astronomy"
          className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800"
        >
          ← back to astronomy
        </Link>

        {admin ? (
          <div className="mt-3">
            <AdminBar photo={photo} albums={albums} />
          </div>
        ) : null}

        {/* Same composition model as the photo grid: crop, frame,
            filter, overlays clipped to the crop, and rotate + flip
            applied to the whole picture. */}
        <div className="rounded-lg overflow-hidden border border-skynavy-500 shadow-soft mt-3 bg-skynavy-900">
          <PhotoComposition
            item={photo}
            // Supplies the frame and filter the photo doesn't set itself.
            album={albums.find((a) => a.id === photo.album_id) ?? null}
            fit="natural"
            alt={photo.object_name || photo.caption || "astrophoto"}
            eager
          />
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-8">
          <header>
            <p className="label text-lavender-600">astrophoto ✦</p>
            <h1 className="font-script text-pink-600 text-[40px] md:text-[52px] leading-none mt-2">
              {photo.object_name || "untitled"}
            </h1>
            {date ? (
              <p className="text-xs text-lavender-600 font-semibold mt-3 tracking-wide">
                captured {date}
              </p>
            ) : null}
            {photo.caption ? (
              <p className="font-serif text-ink/85 text-[16px] leading-[1.7] mt-4">
                {photo.caption}
              </p>
            ) : null}
            <VersionStrip
              versions={versionsOf("astrophoto", [photo], versions, albums)[photo.image_url]}
              currentId={photo.id}
            />
          </header>

          {techRows.length > 0 ? (
            <aside className="rounded-lg bg-white border border-pink-100 shadow-soft p-5 self-start">
              <p className="label text-pink-600 mb-3">capture details</p>
              <dl className="text-sm flex flex-col gap-3">
                {techRows.map((f) => (
                  <div key={f.key} className="flex flex-col gap-0.5">
                    <dt className="text-[11px] uppercase tracking-wider text-lavender-600 font-semibold">
                      {f.label}
                    </dt>
                    <dd className="text-ink/90 tabular-nums text-[13px] break-words">
                      {photo[f.key] as string}
                    </dd>
                  </div>
                ))}
              </dl>
            </aside>
          ) : null}
        </div>
      </article>
    </PageShell>
  );
}
