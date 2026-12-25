import type { Metadata } from "next";
import { RenderWorker } from "@/app/components/composer/RenderWorker";
import Link from "next/link";
import { PageShell } from "../../../components/PageShell";
import { requireAdminPage } from "@/lib/auth";
import { isAdminConfigured } from "@/lib/supabase/admin";
import { listAlbums } from "@/lib/supabase/albums";
import { listAllTags, photosCanBeVideos } from "@/lib/supabase/photos";
import { photosCanBeRestored } from "@/lib/supabase/deleted";
import { UploadForm } from "./UploadForm";

export const metadata: Metadata = {
  title: "upload photo · my world",
};

export const dynamic = "force-dynamic";

export default async function UploadPhotoPage(
  props: PageProps<"/admin/photos/upload">
) {
  await requireAdminPage();
  const params = await props.searchParams;
  const error = typeof params?.error === "string" ? params.error : undefined;
  const status = typeof params?.status === "string" ? params.status : undefined;
  const albumParam =
    typeof params?.album === "string" ? params.album : undefined;

  const adminReady = isAdminConfigured();
  const [albums, existingTags, undoable, videosReady] = adminReady
    ? await Promise.all([listAlbums("photos"), listAllTags(), photosCanBeRestored(), photosCanBeVideos()])
    : [[], [], false, false];
  // Only honor ?album= if it matches a real album id; otherwise default
  // to uncategorized so we don't silently land in nowhere.
  const albumForReturn = albums.find((a) => a.id === albumParam);
  const initialAlbumId = albumForReturn ? albumForReturn.id : "";
  // Cancel returns to where the user came from: the album page if
  // ?album= matched, else the main library.
  const cancelHref = albumForReturn
    ? `/photos/album/${encodeURIComponent(albumForReturn.slug)}`
    : "/photos";

  return (
    <PageShell>
      <section className="max-w-[640px] mx-auto w-full">
        <Link
          href="/admin"
          className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800"
        >
          ← admin home
        </Link>

        <header className="mt-3">
          <p className="label text-lavender-600">admin · photos ✦</p>
          <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none mt-1">
            upload photos and videos
          </h1>
          <p className="text-sm text-ink/80 mt-3">
            the day each was taken is read from the file. a caption and tags help visitors find them.
          </p>
        </header>

        {adminReady ? (
          status === "ok" ? (
            <UploadSuccess />
          ) : (
            <>
            <RenderWorker />
            <UploadForm
              initialError={error}
              albums={albums}
              initialAlbumId={initialAlbumId}
              existingTags={existingTags}
              cancelHref={cancelHref}
              undoable={undoable}
              videosReady={videosReady}
            />
            </>
          )
        ) : (
          <div className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-6">
            <p className="label text-lavender-600">setup ✦</p>
            <h2 className="font-script text-pink-600 text-3xl mt-1">
              one more env var
            </h2>
            <p className="text-sm text-ink/80 mt-3">
              upload writes need server-side admin access. set{" "}
              <code className="font-mono bg-pink-50 px-1.5 rounded text-xs">
                SUPABASE_SERVICE_ROLE_KEY
              </code>{" "}
              (the secret/service_role key from Supabase → Project Settings →
              API) on this server, then reload.
            </p>
          </div>
        )}
      </section>
    </PageShell>
  );
}

function UploadSuccess() {
  return (
    <div className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-8 text-center flex flex-col items-center gap-4">
      <p className="font-script text-pink-600 text-[40px] leading-none">
        uploaded ✿
      </p>
      <p className="text-sm text-ink/80 max-w-prose">
        your photo is live on{" "}
        <Link
          href="/photos"
          className="text-pink-600 underline decoration-pink-200 underline-offset-2 hover:decoration-pink-400 font-semibold"
        >
          /photos
        </Link>
        .
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
        <Link
          href="/admin/photos/upload"
          className="lift rounded-pill bg-pink-200 text-white border border-pink-200 shadow-soft hover:border-pink-400 px-4 py-2 text-sm font-semibold"
        >
          upload another →
        </Link>
        <Link
          href="/photos"
          className="lift rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-4 py-2 text-sm font-semibold"
        >
          view album
        </Link>
      </div>
    </div>
  );
}
