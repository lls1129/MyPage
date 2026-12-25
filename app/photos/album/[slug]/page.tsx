import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PageShell } from "../../../components/PageShell";
import {
  listPhotos,
  listAllPhotosAsAdmin,
} from "@/lib/supabase/photos";
import { listAlbums, withCovers } from "@/lib/supabase/albums";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getGridSort } from "@/lib/supabase/settings";
import { countDeleted } from "@/lib/supabase/deleted";
import { albumPreview, photoPreview } from "@/lib/preview";
import { countTags } from "@/lib/tags";
import { versionsOf } from "@/lib/versions";
import { PhotoGrid } from "../../PhotoGrid";
import { PhotoAlbumPageAdminWrapper } from "./PhotoAlbumPageAdminWrapper";

export const dynamic = "force-dynamic";

/** What this visitor may see; asked for once, for the page and its preview. */
const load = cache(async (slug: string) => {
  const isAdmin = Boolean(await getCurrentAdmin());
  const [result, allAlbums, sort, deletedCount] = await Promise.all([
    isAdmin ? listAllPhotosAsAdmin() : listPhotos(),
    // With the hidden ones for the admin, who has to be able to unhide them.
    listAlbums("photos", isAdmin),
    getGridSort("photos"),
    isAdmin ? countDeleted("photo") : 0,
  ]);
  const album = allAlbums.find((a) => a.slug === slug);
  const allPhotos = result.kind === "ok" ? result.photos : [];
  const photos = album ? allPhotos.filter((p) => p.album_id === album.id) : [];
  return { isAdmin, allAlbums, sort, deletedCount, album, allPhotos, photos };
});

export async function generateMetadata(props: PageProps<"/photos/album/[slug]">): Promise<Metadata> {
  const [{ slug }, { photo }] = await Promise.all([props.params, props.searchParams]);
  const { album, photos } = await load(slug);
  if (!album) return { title: "album · photos · my world" };
  const shared = photos.find((p) => p.id === photo);
  return shared ? photoPreview(shared, album) : albumPreview(withCovers([album], photos)[0], "photo");
}

export default async function PhotoAlbumPage(
  props: PageProps<"/photos/album/[slug]">
) {
  const { slug } = await props.params;
  const { isAdmin, allAlbums, sort, deletedCount, album, allPhotos, photos } = await load(slug);
  if (!album) notFound();

  return (
    <PageShell>
      <header className="mt-2">
        <Link
          href="/photos"
          className="inline-block py-1.5 label text-lavender-600 hover:underline"
        >
          ← all photos
        </Link>
        <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none mt-2">
          {album.name}
        </h1>
        <p className="text-ink/80 text-sm mt-3 max-w-prose">
          {photos.length} photo{photos.length === 1 ? "" : "s"} in this album.
        </p>
      </header>

      {isAdmin ? (
        <PhotoAlbumPageAdminWrapper
          album={album}
          coverCandidates={photos.map((p) => ({
            id: p.id,
            image_url: p.image_url,
          }))}
          allAlbums={allAlbums}
        />
      ) : null}

      {photos.length > 0 ? (
        <PhotoGrid
          initialSort={sort}
          photos={photos}
          isAdmin={isAdmin}
          albums={allAlbums}
          albumId={album.id}
          deletedCount={deletedCount}
          versions={versionsOf("photo", photos, allPhotos, allAlbums)}
          knownTags={isAdmin ? countTags(allPhotos).map(([t]) => t) : undefined}
        />
      ) : (
        <div className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-8 text-center">
          <p className="font-script text-pink-600 text-3xl">
            no photos here yet ✿
          </p>
          {isAdmin ? (
            <p className="text-sm text-ink/80 mt-3">
              upload one directly into this album from{" "}
              <Link
                href={`/admin/photos/upload?album=${encodeURIComponent(
                  album.id
                )}`}
                className="underline"
              >
                the upload page
              </Link>
              , or assign existing photos from the edit modal on{" "}
              <Link href="/photos" className="underline">
                the main photo page
              </Link>
              .
            </p>
          ) : (
            <p className="text-sm text-ink/80 mt-3">
              new photos land here soon ✦
            </p>
          )}
        </div>
      )}
    </PageShell>
  );
}
