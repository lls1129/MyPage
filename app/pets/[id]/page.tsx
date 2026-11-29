import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "../../components/PageShell";
import { getPet } from "@/lib/supabase/pets";
import { getAlbumById, listAlbums } from "@/lib/supabase/albums";
import { listPhotos, listAllPhotosAsAdmin } from "@/lib/supabase/photos";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getGridSort } from "@/lib/supabase/settings";
import { PhotoGrid } from "../../photos/PhotoGrid";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  props: PageProps<"/pets/[id]">
): Promise<Metadata> {
  const { id } = await props.params;
  const pet = await getPet(id, false);
  return { title: `${pet?.name ?? "pet"} · pets · my world` };
}

// One pet's page: header card (photo, name, breed, notes) + their
// gallery, which is a regular photo album linked via pets.album_id.
export default async function PetPage(props: PageProps<"/pets/[id]">) {
  const { id } = await props.params;
  const isAdmin = Boolean(await getCurrentAdmin());
  const pet = await getPet(id, isAdmin);
  if (!pet) notFound();

  const album = pet.album_id ? await getAlbumById(pet.album_id, isAdmin) : null;
  const [result, allAlbums] = album
    ? await Promise.all([
        isAdmin ? listAllPhotosAsAdmin() : listPhotos(),
        listAlbums("photos", isAdmin),
      ])
    : [null, []];
  const photos =
    album && result?.kind === "ok"
      ? result.photos.filter((p) => p.album_id === album.id)
      : [];

  return (
    <PageShell>
      <header className="mt-2">
        <Link href="/pets" className="inline-block py-1.5 label text-lavender-600 hover:underline">
          ← all pets
        </Link>
        <div className="mt-3 flex flex-col sm:flex-row gap-5 items-start">
          <div className="w-full sm:w-56 aspect-[4/3] sm:aspect-square shrink-0 relative rounded-lg overflow-hidden border border-pink-100 shadow-soft bg-gradient-to-br from-pink-50 to-lavender-100">
            {pet.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={optimizedSrc(pet.image_url, 640)}
                alt={pet.name}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center font-script text-pink-400/85 text-6xl">
                ♡
              </span>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none">
              {pet.name}
            </h1>
            {pet.breed ? (
              <p className="text-sm text-lavender-600 font-semibold">{pet.breed}</p>
            ) : null}
            {pet.notes ? (
              <p className="text-ink/80 text-sm max-w-prose whitespace-pre-wrap">
                {pet.notes}
              </p>
            ) : null}
            {pet.hidden ? (
              <span className="self-start text-[10px] uppercase tracking-wide font-bold rounded-pill bg-lavender-100 text-lavender-800 px-2 py-0.5 border border-lavender-200">
                hidden
              </span>
            ) : null}
          </div>
        </div>
      </header>

      {!album ? (
        <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-8 text-center">
          <p className="font-script text-pink-600 text-3xl">no gallery yet ♡</p>
          <p className="text-sm text-ink/80 mt-3">
            {isAdmin
              ? "use “+ gallery” on this pet’s card on the pets page to start one."
              : "more photos coming soon ✦"}
          </p>
        </div>
      ) : photos.length > 0 ? (
        <PhotoGrid
          initialSort={await getGridSort("photos")}
          photos={photos}
          isAdmin={isAdmin}
          albums={allAlbums}
          albumId={album.id}
        />
      ) : (
        <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-8 text-center">
          <p className="font-script text-pink-600 text-3xl">no photos here yet ✿</p>
          {isAdmin ? (
            <p className="text-sm text-ink/80 mt-3">
              <Link
                href={`/admin/photos/upload?album=${encodeURIComponent(album.id)}`}
                className="underline"
              >
                upload some
              </Link>{" "}
              straight into {pet.name}&apos;s gallery, or move existing photos
              into the “{album.name}” album from /photos.
            </p>
          ) : (
            <p className="text-sm text-ink/80 mt-3">new photos land here soon ✦</p>
          )}
        </div>
      )}
    </PageShell>
  );
}
