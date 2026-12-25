import Link from "next/link";
import { listPhotos, type Photo } from "@/lib/supabase/photos";
import { DEFAULT_LOCATION } from "@/lib/astronomy/location";
import { finishedOf } from "@/lib/compose/finished";
import { dayInZone, photoDateLabel, photoDay } from "@/lib/photo-date";
import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";

// "On this day": a photo taken (or, without EXIF, uploaded) on today's
// date in an earlier year. Most photos have no date taken yet, so on
// days with no match it falls back to a "memory of the day": one photo
// older than a month, picked by the date so it stays put all day and
// changes tomorrow. Renders nothing when there's nothing to show.

const MIN_AGE_DAYS = 30;

const dateOf = (p: Photo) => p.taken_at ?? p.created_at;

// Small stable hash so the pick is the same all day.
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export type Memory = { photo: Photo; kind: "this-day" | "memory"; yearsAgo: number };

export function pickMemory(photos: Photo[], now: Date): Memory | null {
  const today = dayInZone(now, DEFAULT_LOCATION.timezone);
  const seed = `${today.y}-${today.m}-${today.d}`;
  const visible = photos.filter((p) => !p.hidden);

  const sameDay = visible.flatMap((photo) => {
    const day = photoDay(dateOf(photo));
    return day && day.m === today.m && day.d === today.d && day.y < today.y
      ? [{ photo, yearsAgo: today.y - day.y }]
      : [];
  });
  if (sameDay.length > 0) {
    return { ...sameDay[hash(seed) % sameDay.length], kind: "this-day" };
  }

  const cutoff = now.getTime() - MIN_AGE_DAYS * 86_400_000;
  const older = visible
    .filter((p) => Date.parse(dateOf(p)) < cutoff)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  if (older.length === 0) return null;
  const photo = older[hash(seed) % older.length];
  return { photo, kind: "memory", yearsAgo: 0 };
}

export async function MemoryStrip() {
  const result = await listPhotos();
  if (result.kind !== "ok") return null;
  const memory = pickMemory(result.photos, new Date());
  if (!memory) return null;
  const { photo, kind, yearsAgo } = memory;
  const pic = finishedOf(photo);
  if (!pic) return null;
  const when = photoDateLabel(dateOf(photo), "short")?.toLowerCase();

  const wide = (pic.w ?? 4) >= (pic.h ?? 3);

  return (
    <Link
      href={`/photos?photo=${encodeURIComponent(photo.id)}`}
      className="group lift relative grid grid-cols-[minmax(0,1fr)] items-center gap-x-10 gap-y-6 overflow-hidden rounded-lg border border-pink-100 bg-[radial-gradient(circle_at_12%_18%,var(--color-pink-50)_0,transparent_46%),radial-gradient(circle_at_88%_86%,var(--color-lavender-50)_0,transparent_52%)] bg-white px-5 py-8 shadow-soft hover:border-pink-200 sm:grid-cols-[auto_minmax(0,1fr)] sm:px-10 sm:py-8"
      data-testid="memory-strip"
    >
      {/* A print with a strip of tape. */}
      <span className={"relative mx-auto block max-w-full -rotate-[1.6deg] rounded-[6px] bg-white p-2.5 pb-9 shadow-[0_6px_22px_rgba(153,53,86,0.18)] transition-transform duration-300 group-hover:rotate-0 motion-reduce:transition-none " + (wide ? "w-[360px]" : "w-[230px]")}>
        <span aria-hidden className="absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 rotate-2 bg-pink-100/85 shadow-[0_1px_3px_rgba(153,53,86,0.15)] [background-image:repeating-linear-gradient(135deg,transparent_0_6px,rgba(255,255,255,0.6)_6px_9px)]" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={optimizedSrc(pic.src, 828)}
          srcSet={optimizedSrcSet(pic.src, [384, 640, 828, 1200])}
          sizes="(min-width: 640px) 360px, 90vw"
          alt={photo.caption || ""}
          width={pic.w ?? undefined}
          height={pic.h ?? undefined}
          loading="lazy"
          decoding="async"
          className="max-h-[300px] w-full rounded-[3px] object-cover"
        />
        <span className="absolute inset-x-3 bottom-1.5 truncate text-center font-script text-[19px] leading-tight text-pink-800">{when}</span>
      </span>
      <span className="block min-w-0 max-sm:text-center">
        <span className="label block text-pink-600">{kind === "this-day" ? "on this day" : "memory of the day"}</span>
        <span className="mt-2 block font-script text-[32px] leading-tight text-pink-800 md:text-[38px]">
          {kind === "this-day" ? (yearsAgo === 1 ? "one year ago today" : `${yearsAgo} years ago today`) : "a little moment, back again"}
        </span>
        {photo.caption ? <span className="mt-2 line-clamp-3 block text-[15px] leading-relaxed text-ink/80">{photo.caption}</span> : null}
        <span className="mt-4 inline-block text-xs font-semibold text-pink-600">open it →</span>
      </span>
    </Link>
  );
}
