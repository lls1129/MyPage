import type { AlbumWithCover } from "@/lib/supabase/albums";
import type { SortableLibrary } from "@/lib/supabase/settings";
import { AlbumCardGrid } from "./AlbumCardGrid";
import { ArrangeAlbums } from "./ArrangeAlbums";

/** A library's albums. The admin can also put them in order. */
export function AlbumShelf({ library, albums, canArrange }: { library: SortableLibrary; albums: AlbumWithCover[]; canArrange: boolean }) {
  const cards = <AlbumCardGrid albums={albums} basePath={library === "photos" ? "/photos/album" : "/astronomy/album"} />;
  const label = <h2 className="label text-lavender-600">albums</h2>;
  if (!canArrange || albums.length < 2) {
    return (
      <>
        {label}
        {cards}
      </>
    );
  }
  return (
    <ArrangeAlbums library={library} albums={albums.map((a) => ({ id: a.id, name: a.name, src: a.rendered_url ?? a.cover_image_url, hidden: a.hidden }))} label={label}>
      {cards}
    </ArrangeAlbums>
  );
}
