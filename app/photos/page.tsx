import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";
import { PageShell } from "../components/PageShell";
import { listPhotos, listAllPhotosAsAdmin } from "@/lib/supabase/photos";
import { listAlbums, withCovers } from "@/lib/supabase/albums";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getGridSort } from "@/lib/supabase/settings";
import { countDeleted } from "@/lib/supabase/deleted";
import { photoPreview } from "@/lib/preview";
import { countTags } from "@/lib/tags";
import { versionsOf } from "@/lib/versions";
import { PhotoGrid } from "./PhotoGrid";
import { AlbumCardGrid } from "../components/AlbumCardGrid";
import { AlbumAdmin } from "./AlbumAdmin";

// Don't cache — we want fresh photo lists when admin adds/removes.
export const dynamic = "force-dynamic";

/** What this visitor may see; asked for once, for the page and its preview. */
const load = cache(async () => {
  const isAdmin = Boolean(await getCurrentAdmin());
  const [result, allAlbums, sort, deletedCount] = await Promise.all([
    isAdmin ? listAllPhotosAsAdmin() : listPhotos(),
    listAlbums("photos", isAdmin),
    getGridSort("photos"),
    isAdmin ? countDeleted("photo") : 0,
  ]);
  // Uncategorized = photos with no album_id. Album-assigned photos
  // render on their own /photos/album/[slug] pages.
  const uncategorized =
    result.kind === "ok" ? result.photos.filter((p) => !p.album_id) : [];
  return { isAdmin, result, allAlbums, sort, deletedCount, uncategorized };
});

export async function generateMetadata(props: PageProps<"/photos">): Promise<Metadata> {
  const { photo } = await props.searchParams;
  const shared = photo ? (await load()).uncategorized.find((p) => p.id === photo) : null;
  if (shared) return photoPreview(shared, null);
  return { title: "photos · my world", description: "little moments, kept here" };
}

export default async function PhotosPage(props: PageProps<"/photos">) {
  const sp = await props.searchParams;
  const deepLinkId = typeof sp.photo === "string" ? sp.photo : null;
  const { isAdmin, result, allAlbums, sort, deletedCount, uncategorized } = await load();
  const albumsWithCovers = withCovers(allAlbums, result.kind === "ok" ? result.photos : []);

  // ?photo=<id> deep links (lightbox share, explorer pins) may point at
  // a photo that lives in an album — forward to that album's page so
  // its grid can open the lightbox.
  if (deepLinkId && result.kind === "ok") {
    const target = result.photos.find((p) => p.id === deepLinkId);
    const album = target?.album_id
      ? allAlbums.find((a) => a.id === target.album_id)
      : null;
    if (album) {
      redirect(
        `/photos/album/${encodeURIComponent(album.slug)}?photo=${encodeURIComponent(deepLinkId)}`
      );
    }
  }

  return (
    <PageShell>
      <header className="mt-2">
        <p className="label text-lavender-600 mb-2">photos ✦</p>
        <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none">
          little moments
        </h1>
        <p className="text-ink/80 text-sm mt-3 max-w-prose">
          a slow album. tap any photo to open it · arrow keys to walk through · ▶ for a slideshow.
        </p>
        {/* Plain <a>: /photos/random is a redirect route handler. */}
        <a
          href="/photos/random"
          className="lift mt-4 inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-sm font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200"
        >
          <span aria-hidden>🎲</span> surprise me
        </a>
        <a
          href="/photos/favorites"
          className="lift mt-4 ml-2 inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-sm font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200"
        >
          <span aria-hidden>♡</span> my favourites
        </a>
      </header>

      {albumsWithCovers.length > 0 ? (
        <section className="flex flex-col gap-3">
          <p className="label text-lavender-600">albums</p>
          <AlbumCardGrid albums={albumsWithCovers} basePath="/photos/album" />
        </section>
      ) : null}

      {isAdmin ? <AlbumAdmin existing={allAlbums} /> : null}

      {result.kind === "ok" && uncategorized.length > 0 ? (
        <section className="flex flex-col gap-3">
          {albumsWithCovers.length > 0 ? (
            <p className="label text-lavender-600">uncategorized</p>
          ) : null}
          <PhotoGrid
            initialSort={sort}
            photos={uncategorized}
            isAdmin={isAdmin}
            albums={allAlbums}
            deletedCount={deletedCount}
            versions={versionsOf("photo", uncategorized, result.photos, allAlbums)}
            knownTags={isAdmin ? countTags(result.photos).map(([t]) => t) : undefined}
          />
        </section>
      ) : null}

      {result.kind === "ok" &&
      result.photos.length === 0 &&
      albumsWithCovers.length === 0 ? (
        <div className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-8 text-center">
          <p className="font-script text-pink-600 text-3xl">no photos yet ✿</p>
          <p className="text-sm text-ink/80 mt-3">
            run the seed file (
            <code className="font-mono bg-pink-50 px-1.5 rounded text-xs">
              supabase/seed_photos.sql
            </code>
            ) in your Supabase SQL editor to drop in a few placeholders, or wait
            for the upload milestone.
          </p>
        </div>
      ) : null}

      {result.kind === "schema-missing" ? (
        <div className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-8">
          <p className="label text-lavender-600">setup ✦</p>
          <h2 className="font-script text-pink-600 text-3xl mt-1">
            run the photos migration first
          </h2>
          <p className="text-sm text-ink/80 mt-3">
            open Supabase Dashboard → <strong>SQL Editor</strong>, paste the
            contents of{" "}
            <code className="font-mono bg-pink-50 px-1.5 rounded text-xs">
              supabase/migrations/0001_photos.sql
            </code>
            , click <strong>Run</strong>. Then refresh this page.
          </p>
        </div>
      ) : null}

      {result.kind === "unconfigured" ? (
        <div className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-8 text-center">
          <p className="font-script text-pink-600 text-3xl">
            supabase isn&apos;t configured yet
          </p>
          <p className="text-sm text-ink/80 mt-3">
            set <code className="font-mono bg-pink-50 px-1.5 rounded text-xs">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
            and{" "}
            <code className="font-mono bg-pink-50 px-1.5 rounded text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
            in your environment to load this page.
          </p>
        </div>
      ) : null}

      {result.kind === "error" ? (
        <div className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-8">
          <p className="label text-lavender-600">error ✦</p>
          <p className="text-sm text-ink/80 mt-3 font-mono">{result.message}</p>
        </div>
      ) : null}
    </PageShell>
  );
}
