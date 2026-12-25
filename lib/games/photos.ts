// Photos of the site for the games. Only for the server.

import { finishedOf } from "@/lib/compose/finished";
import { listAstrophotos } from "@/lib/supabase/astrophotos";
import { listPhotos } from "@/lib/supabase/photos";
import { shuffled } from "./random";

export type GamePhoto = { src: string; name: string; href: string };

const MOST = 60;

/** Some of the photos everybody may see, in a different order each time. */
export async function gamePhotos(withSky = false): Promise<GamePhoto[]> {
  const [photos, sky] = await Promise.all([listPhotos(), withSky ? listAstrophotos() : null]);
  const rows = [
    ...(photos.kind === "ok" ? photos.photos : []).filter((p) => !p.hidden).map((p) => ({ row: p, name: p.caption, href: `/photos?photo=${p.id}` })),
    ...(sky?.kind === "ok" ? sky.astrophotos : []).filter((p) => !p.hidden).map((p) => ({ row: p, name: p.object_name || p.caption, href: `/astronomy/photo/${p.id}` })),
  ];
  return shuffled(rows)
    .slice(0, MOST)
    .flatMap(({ row, name, href }) => {
      const f = finishedOf(row);
      return f ? [{ src: f.src, name: name ?? "", href }] : [];
    });
}
