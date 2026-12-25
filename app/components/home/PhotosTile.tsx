import { optimizedSrc } from "@/lib/image-url";
import Link from "next/link";
import { listPhotos } from "@/lib/supabase/photos";
import { PlaySign } from "../PlaySign";

const SWATCHES = [
  "bg-pink-100",
  "bg-lavender-100",
  "bg-amber-100",
  "bg-pink-200",
];

// Laid down by hand, like prints on a table.
const TILTS = ["-rotate-2", "rotate-[1.5deg]", "rotate-1", "-rotate-[1.5deg]"];

export async function PhotosTile() {
  const result = await listPhotos();
  const photos = result.kind === "ok" ? result.photos.slice(0, 4) : [];
  const total = result.kind === "ok" ? result.photos.length : 0;

  return (
    <Link
      href="/photos"
      className="group lift col-span-1 row-span-1 md:row-span-2 rounded-lg bg-white border border-pink-100 shadow-soft p-6 flex flex-col gap-4 hover:border-pink-200"
    >
      <div className="flex items-baseline justify-between">
        <span className="label text-pink-600">photos</span>
        {total > 0 ? <span className="text-xs text-lavender-600 font-semibold">{total} so far</span> : null}
      </div>
      <div className="font-script text-pink-800 text-[28px] leading-none">
        little moments ❤
      </div>
      <div className="grid grid-cols-2 gap-2.5 my-auto">
        {Array.from({ length: 4 }).map((_, i) => {
          const photo = photos[i];
          if (photo) {
            return (
              <span key={photo.id} className={`${TILTS[i]} relative block transition-transform duration-300 group-hover:rotate-0 motion-reduce:transition-none`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={optimizedSrc(photo.rendered_url || photo.image_url, 384)}
                  alt={photo.caption || ""}
                  loading="lazy"
                  className="aspect-square w-full rounded-sm border-[3px] border-white object-cover shadow-[0_2px_8px_rgba(153,53,86,0.18)]"
                />
                <PlaySign photo={photo} small />
              </span>
            );
          }
          return (
            <div
              key={`swatch-${i}`}
              className={`${SWATCHES[i % SWATCHES.length]} ${TILTS[i]} aspect-square rounded-sm border-[3px] border-white shadow-[0_2px_8px_rgba(153,53,86,0.12)]`}
            />
          );
        })}
      </div>
      <div className="text-xs text-pink-600 font-semibold">browse the album →</div>
    </Link>
  );
}
