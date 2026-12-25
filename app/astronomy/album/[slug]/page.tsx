import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PageShell } from "../../../components/PageShell";
import {
  listAstrophotos,
  listAllAstrophotosAsAdmin,
} from "@/lib/supabase/astrophotos";
import { listAlbums, withCovers } from "@/lib/supabase/albums";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getGridSort } from "@/lib/supabase/settings";
import { countDeleted } from "@/lib/supabase/deleted";
import { albumPreview } from "@/lib/preview";
import { AstrophotoGrid } from "../../components/AstrophotoGrid";
import { AstrophotoAlbumPageAdminWrapper } from "./AstrophotoAlbumPageAdminWrapper";

export const dynamic = "force-dynamic";

/** What this visitor may see; asked for once, for the page and its preview. */
const load = cache(async (slug: string) => {
  const isAdmin = Boolean(await getCurrentAdmin());
  const [result, allAlbums, sort, deletedCount] = await Promise.all([
    isAdmin ? listAllAstrophotosAsAdmin() : listAstrophotos(),
    // With the hidden ones for the admin, who has to be able to unhide them.
    listAlbums("astrophotos", isAdmin),
    getGridSort("astrophotos"),
    isAdmin ? countDeleted("astrophoto") : 0,
  ]);
  const album = allAlbums.find((a) => a.slug === slug);
  const astrophotos =
    album && result.kind === "ok"
      ? result.astrophotos.filter((a) => a.album_id === album.id)
      : [];
  return { isAdmin, allAlbums, sort, deletedCount, album, astrophotos };
});

export async function generateMetadata(props: PageProps<"/astronomy/album/[slug]">): Promise<Metadata> {
  const { album, astrophotos } = await load((await props.params).slug);
  if (!album) return { title: "album · astrophotos · my world" };
  return albumPreview(withCovers([album], astrophotos)[0], "astrophoto");
}

export default async function AstrophotoAlbumPage(
  props: PageProps<"/astronomy/album/[slug]">
) {
  const { slug } = await props.params;
  const { isAdmin, allAlbums, sort, deletedCount, album, astrophotos } = await load(slug);
  if (!album) notFound();

  return (
    <PageShell>
      <header className="mt-2">
        <Link
          href="/astronomy"
          className="inline-block py-1.5 label text-lavender-600 hover:underline"
        >
          ← astronomy
        </Link>
        <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none mt-2">
          {album.name}
        </h1>
        <p className="text-ink/80 text-sm mt-3 max-w-prose">
          {astrophotos.length} astrophoto
          {astrophotos.length === 1 ? "" : "s"} in this album.
        </p>
      </header>

      {isAdmin ? (
        <AstrophotoAlbumPageAdminWrapper
          album={album}
          coverCandidates={astrophotos.map((a) => ({
            id: a.id,
            image_url: a.image_url,
          }))}
          allAlbums={allAlbums}
        />
      ) : null}

      {astrophotos.length > 0 ? (
        <AstrophotoGrid
          initialSort={sort}
          astrophotos={astrophotos}
          isAdmin={isAdmin}
          albums={allAlbums}
          albumId={album.id}
          deletedCount={deletedCount}
        />
      ) : (
        <div className="mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-8 text-center">
          <p className="font-script text-pink-600 text-3xl">
            no astrophotos here yet ✦
          </p>
          {isAdmin ? (
            <p className="text-sm text-ink/80 mt-3">
              upload one directly into this album from{" "}
              <Link
                href={`/admin/astrophotos/upload?album=${encodeURIComponent(
                  album.id
                )}`}
                className="underline"
              >
                the upload page
              </Link>
              , or assign existing astrophotos from the edit modal on{" "}
              <Link href="/astronomy" className="underline">
                the astronomy page
              </Link>
              .
            </p>
          ) : (
            <p className="text-sm text-ink/80 mt-3">
              new captures arriving soon ✦
            </p>
          )}
        </div>
      )}
    </PageShell>
  );
}
