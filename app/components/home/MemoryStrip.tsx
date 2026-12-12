import Link from "next/link";
import { listPhotos, type Photo } from "@/lib/supabase/photos";
import { DEFAULT_LOCATION } from "@/lib/astronomy/location";
import { finishedOf } from "@/lib/compose/finished";
import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";

// "On this day": a photo taken (or, without EXIF, uploaded) on today's
// date in an earlier year. Most photos have no date taken yet, so on
// days with no match it falls back to a "memory of the day": one photo
// older than a month, picked by the date so it stays put all day and
// changes tomorrow. Renders nothing when there's nothing to show.

const TZ = DEFAULT_LOCATION.timezone;
const MIN_AGE_DAYS = 30;

function ymd(d: Date): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

function photoDate(p: Photo): Date {
  return new Date(p.taken_at ?? p.created_at);
}

// Small stable hash so the pick is the same all day.
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export type Memory = { photo: Photo; kind: "this-day" | "memory"; yearsAgo: number };

export function pickMemory(photos: Photo[], now: Date): Memory | null {
  const today = ymd(now);
  const seed = `${today.y}-${today.m}-${today.d}`;
  const visible = photos.filter((p) => !p.hidden);

  const sameDay = visible.filter((p) => {
    const t = ymd(photoDate(p));
    return t.m === today.m && t.d === today.d && t.y < today.y;
  });
  if (sameDay.length > 0) {
    const photo = sameDay[hash(seed) % sameDay.length];
    return { photo, kind: "this-day", yearsAgo: today.y - ymd(photoDate(photo)).y };
  }

  const cutoff = now.getTime() - MIN_AGE_DAYS * 86_400_000;
  const older = visible
    .filter((p) => photoDate(p).getTime() < cutoff)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  if (older.length === 0) return null;
  const photo = older[hash(seed) % older.length];
  return { photo, kind: "memory", yearsAgo: 0 };
}

function longDate(d: Date): string {
  return d
    .toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric" })
    .toLowerCase();
}

export async function MemoryStrip() {
  const result = await listPhotos();
  if (result.kind !== "ok") return null;
  const memory = pickMemory(result.photos, new Date());
  if (!memory) return null;
  const { photo, kind, yearsAgo } = memory;
  const pic = finishedOf(photo);
  if (!pic) return null;
  const when = longDate(photoDate(photo));

  return (
    <Link
      href={`/photos?photo=${encodeURIComponent(photo.id)}`}
      className="lift rounded-lg bg-white border border-pink-100 shadow-soft p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-6 items-stretch hover:border-pink-200"
      data-testid="memory-strip"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={optimizedSrc(pic.src, 828)}
        srcSet={optimizedSrcSet(pic.src, [384, 640, 828, 1200])}
        sizes="(min-width: 640px) 320px, 100vw"
        alt={photo.caption || ""}
        width={pic.w ?? undefined}
        height={pic.h ?? undefined}
        loading="lazy"
        decoding="async"
        className="w-full sm:w-80 max-h-64 sm:max-h-56 object-cover rounded-md border border-pink-50"
      />
      <div className="flex flex-col gap-2 min-w-0 justify-center">
        <div className="label text-pink-600">
          {kind === "this-day" ? "on this day" : "memory of the day"}
        </div>
        <div className="font-script text-pink-800 text-[28px] leading-tight">
          {kind === "this-day"
            ? yearsAgo === 1
              ? "one year ago today"
              : `${yearsAgo} years ago today`
            : "a little moment, back again"}
        </div>
        {photo.caption ? (
          <p className="text-sm text-ink/75 line-clamp-2">{photo.caption}</p>
        ) : null}
        <div className="text-xs text-lavender-600 font-semibold mt-1">
          {when} · open →
        </div>
      </div>
    </Link>
  );
}
