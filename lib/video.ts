// Videos are cut and converted in the browser before they're uploaded, to an
// MP4 (H.264) that plays everywhere. iPhones film in a format that many
// browsers can't play, the free Supabase plan takes no file over 50 MB, and a
// video straight from a phone also says where it was filmed.

import type { ConversionVideoOptions, Input, InputVideoTrack } from "mediabunny";

/** The longest part of a video that still looks good within MAX_BYTES. */
export const MAX_SECONDS = 300;
const MAX_BYTES = 47_000_000;
const SOUND_BITS = 128_000;

/** Seconds from the start of the original: the part to keep, and the moment
 *  that stands for it among the photos. */
export type Clip = { start: number; end: number; still: number };

export type VideoInfo = {
  seconds: number;
  width: number;
  height: number;
  /** The camera's own date and place, like a photo's. */
  takenAt: string | null;
  lat: number | null;
  lon: number | null;
};

export type ReadyVideo = { film: Blob; still: Blob; width: number; height: number; seconds: number };

/** Something the admin can do something about, in plain words. */
export class VideoProblem extends Error {}

export function isVideoFile(file: File): boolean {
  return file.type.startsWith("video/") || /\.(mov|mp4|m4v|webm|mkv)$/i.test(file.name);
}

/** What a file becomes: as sharp as fits, never larger than it was. */
export function planFor(seconds: number, width: number, height: number): { width: number; height: number; bits: number } {
  const room = (MAX_BYTES * 8 * 0.96) / Math.max(1, seconds) - SOUND_BITS;
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  for (const side of [1920, 1280, 960]) {
    const scale = Math.min(1, side / Math.max(width, height));
    const good = 5_000_000 * ((width * height * scale * scale) / (1920 * 1080)) ** 0.75;
    if (room >= good * 0.6 || side === 960) {
      return { width: even(width * scale), height: even(height * scale), bits: Math.round(Math.max(300_000, Math.min(good, room))) };
    }
  }
  throw new Error("unreachable");
}

type Raw = Record<string, unknown>;
const words = (v: unknown): string => (typeof v === "string" ? v : v instanceof Uint8Array ? new TextDecoder("latin1").decode(v) : "");

/** "+35.0116+135.7681+45/", as phones write it */
export function placeOf(raw: Raw): { lat: number; lon: number } | null {
  for (const [key, value] of Object.entries(raw)) {
    if (!/location|xyz/i.test(key)) continue;
    const found = /([+-]\d{1,2}(?:\.\d+)?)([+-]\d{1,3}(?:\.\d+)?)/.exec(words(value));
    if (found) return { lat: Number(found[1]), lon: Number(found[2]) };
  }
  return null;
}

/** The clock on the camera's wall, read like the date of a photo. */
export function takenAtOf(raw: Raw, created: Date | null | undefined): string | null {
  const wall = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)/.exec(words(raw["com.apple.quicktime.creationdate"]));
  const date = wall ? new Date(+wall[1], +wall[2] - 1, +wall[3], +wall[4], +wall[5], +wall[6]) : created;
  // (Cameras without a clock write 1904 or 1970.)
  return date && !Number.isNaN(date.getTime()) && date.getFullYear() > 1975 ? date.toISOString() : null;
}

const library = () => import("mediabunny");

async function read(file: Blob): Promise<{ input: Input; track: InputVideoTrack }> {
  const { Input, BlobSource, MP4, QTFF, WEBM, MATROSKA } = await library();
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM, MATROSKA] });
  const track = await input.getPrimaryVideoTrack().catch(() => null);
  if (!track) {
    input.dispose();
    throw new VideoProblem("this file can’t be read as a video.");
  }
  return { input, track };
}

/** A file, opened to look at. Call `close` when done. */
export async function openVideo(file: File) {
  const { CanvasSink } = await library();
  const { input, track } = await read(file);
  const first = Math.max(0, await track.getFirstTimestamp());
  const seconds = (await input.computeDuration()) - first;
  const tags = await input.getMetadataTags().catch(() => null);
  const raw = (tags?.raw ?? {}) as Raw;
  const place = placeOf(raw);
  const info: VideoInfo = {
    seconds,
    width: await track.getDisplayWidth(),
    height: await track.getDisplayHeight(),
    takenAt: takenAtOf(raw, tags?.creationTime ?? tags?.date),
    lat: place?.lat ?? null,
    lon: place?.lon ?? null,
  };
  return {
    info,
    /** Small pictures from it, evenly spread, as far as this browser can
     *  read them. */
    async *frames(count: number, height: number) {
      if (!(await track.canDecode())) return;
      const at = Array.from({ length: count }, (_, i) => first + (seconds * (i + 0.5)) / count);
      for await (const frame of new CanvasSink(track, { height }).canvasesAtTimestamps(at)) if (frame) yield frame.canvas;
    },
    close: () => input.dispose(),
  };
}

/** The chosen part of a file, ready to upload, and its still. */
export async function convertVideo(file: File, clip: Clip, onProgress: (share: number) => void, signal?: AbortSignal): Promise<ReadyVideo> {
  const m = await library();
  const { input, track } = await read(file);
  try {
    const first = Math.max(0, await track.getFirstTimestamp());
    const seconds = clip.end - clip.start;
    const plan = planFor(seconds, await track.getDisplayWidth(), await track.getDisplayHeight());
    const { averageBitrate, averagePacketRate: rate } = await track.computePacketStats(240);
    const bright = await track.hasHighDynamicRange();
    const same = plan.width >= (await track.getDisplayWidth()) - 1;
    // Good as it is: only the notes in the file are left out.
    const keep = (await track.getCodec()) === "avc" && same && !bright && clip.start < 0.05 && averageBitrate < plan.bits * 1.4;
    if (!keep && !(await track.canDecode())) {
      throw new VideoProblem("this browser can’t read this kind of video. try Safari or Chrome on a Mac or iPhone, or export it as MP4 first.");
    }
    const aac = await m.canEncodeAudio("aac");
    const channels = (await (await input.getPrimaryAudioTrack())?.getNumberOfChannels()) ?? 1;

    const convert = async (bits: number) => {
      const quality = new m.Quality({ bitrate: bits });
      if (!keep && !(await m.canEncodeVideo("avc", { width: plan.width, height: plan.height, quality }))) {
        throw new VideoProblem("this browser can’t convert videos. try Chrome or Safari.");
      }
      const video: ConversionVideoOptions = keep
        ? { codec: "avc" }
        : {
            codec: "avc",
            quality,
            width: plan.width,
            height: plan.height,
            fit: "fill", // (the same shape, up to a pixel)
            keyFrameInterval: 2,
            allowTransformationMetadata: false,
            forceTranscode: true,
            ...(rate > 31 ? { frameRate: 30 } : {}),
            ...(bright ? { process: calmer(plan.width, plan.height) } : {}),
          };
      const output = new m.Output({ format: new m.Mp4OutputFormat({ fastStart: "in-memory" }), target: new m.BufferTarget() });
      const conversion = await m.Conversion.init({
        input,
        output,
        tracks: "primary",
        video,
        audio: { codec: aac ? "aac" : "opus", ...(channels > 2 ? { numberOfChannels: 2 } : {}), ...(keep ? {} : { quality: new m.Quality({ bitrate: SOUND_BITS }) }) },
        trim: { start: first + clip.start, end: first + clip.end },
        // Nothing about the place, the phone or the day.
        tags: { creationTime: null },
        showWarnings: false,
      });
      if (!conversion.isValid) throw new VideoProblem("this video can’t be converted in this browser. try Chrome or Safari.");
      conversion.onProgress = (share) => onProgress(Math.min(1, share));
      const stop = () => void conversion.cancel();
      signal?.addEventListener("abort", stop, { once: true });
      try {
        await conversion.execute();
      } finally {
        signal?.removeEventListener("abort", stop);
      }
      return output.target.buffer!;
    };

    signal?.throwIfAborted();
    let film = await convert(plan.bits);
    // Encoders take the wanted size as a suggestion.
    if (film.byteLength > MAX_BYTES * 1.04 && !keep) film = await convert(Math.round((plan.bits * 0.85 * MAX_BYTES) / film.byteLength));
    if (film.byteLength > MAX_BYTES * 1.04) throw new VideoProblem("this part is too big to store. choose a shorter one.");
    const blob = new Blob([film], { type: "video/mp4" });
    return { film: blob, ...(await stillOf(blob, clip.still - clip.start)) };
  } finally {
    input.dispose();
  }
}

/** Phones film brighter than an ordinary picture can show; through a canvas
 *  the browser brings that into range. */
function calmer(width: number, height: number): ConversionVideoOptions["process"] {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  return (sample) => {
    sample.draw(ctx, 0, 0, width, height);
    return canvas;
  };
}

async function stillOf(film: Blob, at: number): Promise<Omit<ReadyVideo, "film">> {
  const { CanvasSink } = await library();
  const { input, track } = await read(film);
  try {
    const first = await track.getFirstTimestamp();
    const seconds = (await input.computeDuration()) - first;
    const sink = new CanvasSink(track);
    const frame = await sink.getCanvas(first + Math.max(0, Math.min(at, seconds - 0.1)));
    if (!frame) throw new VideoProblem("no still picture could be made from this video.");
    const canvas = frame.canvas as HTMLCanvasElement;
    const still = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
    if (!still) throw new VideoProblem("no still picture could be made from this video.");
    return { still, width: canvas.width, height: canvas.height, seconds };
  } finally {
    input.dispose();
  }
}
