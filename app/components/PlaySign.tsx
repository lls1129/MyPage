import { clipTime } from "@/lib/clock";

/** On the picture of a video: that it can be played, and how long it is. */
export function PlaySign({ photo, small = false }: { photo: { video_url?: string | null; video_seconds?: number | null }; small?: boolean }) {
  if (!photo.video_url) return null;
  return (
    <span
      className={
        "pointer-events-none absolute inline-flex items-center rounded-pill bg-skynavy-900/70 font-semibold tabular-nums text-cream backdrop-blur-sm " +
        (small ? "bottom-1 right-1 gap-1 px-1.5 py-px text-[10px]" : "bottom-2 right-2 gap-1.5 px-2.5 py-1 text-xs")
      }
    >
      <span className="sr-only">video, </span>
      <svg aria-hidden viewBox="0 0 10 12" className={small ? "h-2" : "h-2.5"}>
        <path d="M1 1.6v8.8a.8.8 0 0 0 1.2.7l7.2-4.4a.8.8 0 0 0 0-1.4L2.2.9A.8.8 0 0 0 1 1.6Z" fill="currentColor" />
      </svg>
      {photo.video_seconds ? clipTime(photo.video_seconds) : null}
    </span>
  );
}
