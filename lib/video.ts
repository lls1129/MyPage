// Videos are cut and converted in the browser before they're uploaded, to an
// MP4 (H.264) that plays everywhere. iPhones film in a format that many
// browsers can't play, the free Supabase plan takes no file over 50 MB, and a
// video straight from a phone also says where it was filmed.

import type { ConversionAudioOptions, ConversionVideoOptions, Input, InputAudioTrack, InputVideoTrack } from "mediabunny";

/** The longest part of a video that still looks good within MAX_BYTES. */
export const MAX_SECONDS = 300;
const MAX_BYTES = 47_000_000;
/** What may really come out: encoders take the wanted size as a suggestion. */
const TOO_BIG = MAX_BYTES * 1.04;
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
export function planFor(seconds: number, width: number, height: number, sound = SOUND_BITS): { width: number; height: number; bits: number } {
  const room = (MAX_BYTES * 8 * 0.96) / Math.max(1, seconds) - sound;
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

/** Is a film good as it is? Then only the notes in the file are left out.
 *  `kind` is its exact format: "avc1.640028" plays everywhere, "avc1.7a…" and
 *  the like (from big cameras) only in some programs. */
export function goodAsIs(film: { kind: string; bits: number; sound: number; width: number; bright: boolean }, clip: Clip, plan: { width: number; bits: number }): boolean {
  const bytes = ((film.bits + film.sound) * (clip.end - clip.start)) / 8;
  return (
    /^avc[13]\.(42|4d|58|64)/i.test(film.kind) &&
    !film.bright &&
    film.width <= plan.width + 1 &&
    clip.start < 0.05 &&
    film.bits < plan.bits * 1.4 &&
    bytes < MAX_BYTES
  );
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

/** The clock on the camera's wall, read like the date of a photo. An iPhone
 *  makes a new file when a video is chosen, "created" at that moment; the day
 *  the file was changed (`changed`) is the older one then, and the right one. */
export function takenAtOf(raw: Raw, created: Date | null | undefined, changed = Infinity): string | null {
  const wall = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)/.exec(words(raw["com.apple.quicktime.creationdate"]));
  const date = wall ? new Date(+wall[1], +wall[2] - 1, +wall[3], +wall[4], +wall[5], +wall[6]) : created && new Date(Math.min(created.getTime(), changed));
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
    takenAt: takenAtOf(raw, tags?.creationTime ?? tags?.date, file.lastModified),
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

/** The sound that belongs to a film: the main track, or the first one that
 *  can be read. (Newer iPhones write a second one that only Apple reads.) */
async function soundOf(input: Input): Promise<InputAudioTrack | null> {
  const main = await input.getPrimaryAudioTrack();
  if (!main) return null;
  for (const track of [main, ...(await input.getAudioTracks())]) {
    if ((await track.getCodec()) === "aac" || (await track.canDecode())) return track;
  }
  throw new VideoProblem("this browser can’t read the sound of this video. try Safari or Chrome on a Mac or iPhone, or export it as MP4 first.");
}

/** The chosen part of a file, ready to upload, and its still. */
export async function convertVideo(file: File, clip: Clip, onProgress: (share: number) => void, signal?: AbortSignal): Promise<ReadyVideo> {
  const m = await library();
  const { input, track } = await read(file);
  try {
    const first = Math.max(0, await track.getFirstTimestamp());
    const [width, height] = [await track.getDisplayWidth(), await track.getDisplayHeight()];
    const { averageBitrate, averagePacketRate: rate } = await track.computePacketStats(240);
    const bright = await track.hasHighDynamicRange();

    // AAC is the sound that plays everywhere. Not every browser can make it,
    // but where the video has it already, it only needs to be copied.
    const sound = await soundOf(input);
    const hasAac = (await sound?.getCodec()) === "aac";
    const makesAac = await m.canEncodeAudio("aac");
    if (sound && !hasAac && !makesAac) throw new VideoProblem("this browser can’t convert the sound of this video. try Chrome or Safari.");
    const soundBits = !sound ? 0 : hasAac ? (await sound.computePacketStats(240)).averageBitrate : SOUND_BITS;

    const plan = planFor(clip.end - clip.start, width, height, hasAac && !makesAac ? soundBits : SOUND_BITS);
    const kind = (await track.getDecoderConfig())?.codec ?? "";

    const convert = async (bits: number, asIs: boolean) => {
      const quality = new m.Quality({ bitrate: bits });
      if (!asIs && !(await track.canDecode())) {
        throw new VideoProblem("this browser can’t read this kind of video. try Safari or Chrome on a Mac or iPhone, or export it as MP4 first.");
      }
      if (!asIs && !(await m.canEncodeVideo("avc", { width: plan.width, height: plan.height, quality }))) {
        throw new VideoProblem("this browser can’t convert videos. try Chrome or Safari.");
      }
      const video: ConversionVideoOptions = asIs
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
      const audio: ConversionAudioOptions =
        hasAac && (asIs || !makesAac)
          ? { codec: "aac" }
          : { codec: "aac", quality: new m.Quality({ bitrate: SOUND_BITS }), ...(((await sound?.getNumberOfChannels()) ?? 1) > 2 ? { numberOfChannels: 2 } : {}) };
      const output = new m.Output({ format: new m.Mp4OutputFormat({ fastStart: "in-memory" }), target: new m.BufferTarget() });
      const conversion = await m.Conversion.init({
        input,
        output,
        tracks: "all",
        video: (t) => (t === track ? video : { discard: true }),
        audio: (t) => (t === sound ? audio : { discard: true }),
        trim: { start: first + clip.start, end: first + clip.end },
        // Nothing about the place, the phone or the day.
        tags: { creationTime: null },
        showWarnings: false,
      });
      if (!conversion.isValid || conversion.discardedTracks.some((d) => d.track === track || d.track === sound)) {
        throw new VideoProblem("this video can’t be converted in this browser. try Chrome or Safari.");
      }
      conversion.onProgress = (share) => onProgress(Math.min(1, share));
      signal?.throwIfAborted(); // (stopped while it was getting ready)
      const stop = () => void conversion.cancel();
      signal?.addEventListener("abort", stop, { once: true });
      try {
        await conversion.execute();
      } finally {
        signal?.removeEventListener("abort", stop);
      }
      return output.target.buffer!;
    };

    let asIs = goodAsIs({ kind, bits: averageBitrate, sound: soundBits, width, bright }, clip, plan);
    let bits = plan.bits;
    let film: ArrayBuffer;
    for (let attempt = 1; ; attempt++) {
      signal?.throwIfAborted();
      film = await convert(bits, asIs);
      if (film.byteLength <= TOO_BIG) break;
      if (attempt === 3) throw new VideoProblem("this part is too big to store. choose a shorter one.");
      if (!asIs) bits = Math.round((bits * 0.85 * MAX_BYTES) / film.byteLength);
      asIs = false; // (only its beginning was measured)
    }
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
