"use client";

import { useEffect, useRef, useState } from "react";
import { clipTime } from "@/lib/clock";
import { MAX_SECONDS, openVideo, VideoProblem, type Clip, type VideoInfo } from "@/lib/video";

const FRAMES = 9;

/** The part of a video to keep, and the moment that stands for it among the
 *  photos: a strip of pictures from it with two ends to drag. */
export function ClipEditor({ file, clip, onChange, disabled = false, still: words = "the picture in the album" }: { file: File; clip?: Clip; onChange: (clip: Clip, info: VideoInfo) => void; disabled?: boolean; still?: string }) {
  const [src, setSrc] = useState("");
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [problem, setProblem] = useState("");
  const [unseen, setUnseen] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    let gone = false;
    let close = () => {};
    (async () => {
      const video = await openVideo(file);
      close = video.close;
      if (gone) return close();
      const { seconds } = video.info;
      setInfo(video.info);
      onChange({ start: 0, end: Math.min(seconds, MAX_SECONDS), still: Math.min(1, seconds / 3) }, video.info);
      strip.current?.replaceChildren();
      for await (const frame of video.frames(FRAMES, 112)) {
        if (gone) break;
        // (The library may draw the next one on the same canvas.)
        const copy = document.createElement("canvas");
        copy.width = frame.width;
        copy.height = frame.height;
        copy.getContext("2d")!.drawImage(frame, 0, 0);
        copy.className = "h-full min-w-0 flex-1 object-cover";
        strip.current?.append(copy);
      }
    })()
      .catch((e) => gone || setProblem(e instanceof VideoProblem ? e.message : "this video can’t be read."))
      .finally(() => close());
    return () => {
      gone = true;
      close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  if (problem) {
    return (
      <p role="alert" className="text-xs font-semibold text-pink-600">
        {file.name}: {problem}
      </p>
    );
  }

  const { seconds } = info ?? { seconds: 1 };
  const { start, end, still } = clip ?? { start: 0, end: seconds, still: 0 };
  const shortest = Math.min(1, seconds);
  const share = (t: number) => `${((100 * t) / seconds).toFixed(2)}%`;
  const change = (next: Partial<Clip>, look: number) => {
    const c = { start, end, still, ...next };
    onChange({ ...c, still: Math.min(Math.max(c.still, c.start), c.end) }, info!);
    if (player.current) {
      player.current.pause();
      player.current.currentTime = look;
    }
  };
  const slider = { type: "range", min: 0, max: seconds, step: 0.05, disabled: disabled || !clip } as const;

  return (
    <div className="flex flex-col gap-3 rounded-md border border-pink-100 bg-pink-50/60 p-4" data-testid="clip">
      {src ? (
        <video
          ref={player}
          // (With a moment to begin at, an iPhone shows it before it plays.)
          src={`${src}#t=0.01`}
          controls
          playsInline
          preload="metadata"
          aria-label={file.name}
          onError={() => setUnseen(true)}
          onTimeUpdate={(e) => {
            // Playing shows just the chosen part.
            if (!e.currentTarget.paused && e.currentTarget.currentTime > end) e.currentTarget.pause();
          }}
          className={"mx-auto max-h-80 max-w-full rounded-sm bg-skynavy-900 " + (unseen ? "hidden" : "")}
        />
      ) : null}
      {unseen ? <p className="text-xs text-ink/75">this browser can’t show this video by itself, but it may still be able to convert it.</p> : null}
      <div className="relative h-14 touch-none">
        <div ref={strip} aria-hidden className="absolute inset-0 flex overflow-hidden rounded-sm bg-pink-100" />
        <span aria-hidden className="absolute inset-y-0 left-0 rounded-l-sm bg-white/70" style={{ width: share(start) }} />
        <span aria-hidden className="absolute inset-y-0 right-0 rounded-r-sm bg-white/70" style={{ width: share(seconds - end) }} />
        <span aria-hidden className="absolute inset-y-0 border-y-4 border-pink-400" style={{ left: share(start), right: share(seconds - end) }} />
        <input {...slider} aria-label="where the video begins" aria-valuetext={clipTime(start)} value={start} onChange={(e) => change({ start: Math.min(Number(e.target.value), end - shortest) }, Number(e.target.value))} className="clip-end" />
        <input {...slider} aria-label="where the video ends" aria-valuetext={clipTime(end)} value={end} onChange={(e) => change({ end: Math.max(Number(e.target.value), start + shortest) }, Number(e.target.value))} className="clip-end" />
      </div>
      <p className="text-xs font-semibold text-pink-800" data-testid="clip-length">
        {info ? `${clipTime(start)} to ${clipTime(end)} of ${clipTime(seconds)}` : "opening the video…"}
      </p>
      {end - start > MAX_SECONDS + 0.05 ? (
        <p role="alert" className="text-xs font-semibold text-pink-600">
          a video can be {MAX_SECONDS / 60} minutes long. drag the ends together.
        </p>
      ) : null}
      <label className="flex flex-col gap-1 text-xs text-ink/80">
        <span>
          {words}: <strong>{clipTime(still)}</strong>
        </span>
        <input {...slider} min={start} max={end} value={still} onChange={(e) => change({ still: Number(e.target.value) }, Number(e.target.value))} />
      </label>
    </div>
  );
}
