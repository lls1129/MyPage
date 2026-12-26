// A song from the admin's computer, made ready for the site in the browser:
// AAC, which plays everywhere, without the notes in the file. (Bought songs
// carry the buyer's name and address in there.)

import { VideoProblem } from "./video";

const MAX_MINUTES = 20;
const BITS = 160_000;

export type ReadySong = { file: Blob; title: string; by: string; seconds: number };

export const isSongFile = (file: File) => file.type.startsWith("audio/") || /\.(mp3|m4a|aac|wav|flac|ogg|oga|opus|aiff?)$/i.test(file.name);

/** "03 - Rainy_day.mp3" → "Rainy day" */
export const titleOf = (file: string) =>
  file
    .replace(/\.\w{2,5}$/, "")
    .replace(/^\d{1,3}[\s._-]+(?=\D)/, "")
    .replace(/[_\s]+/g, " ")
    .trim();

export async function readySong(file: File, onProgress: (share: number) => void, signal?: AbortSignal): Promise<ReadySong> {
  const m = await import("mediabunny");
  const input = new m.Input({ source: new m.BlobSource(file), formats: m.ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack().catch(() => null);
    if (!track) throw new VideoProblem("this file can’t be read as a song.");
    const first = Math.max(0, await track.getFirstTimestamp());
    const seconds = (await track.computeDuration()) - first;
    if (seconds > MAX_MINUTES * 60) throw new VideoProblem(`that’s longer than ${MAX_MINUTES} minutes.`);
    const tags = await input.getMetadataTags().catch(() => null);

    // Good as it is? Then it's only packed anew.
    const channels = Math.min(2, await track.getNumberOfChannels());
    const { averageBitrate } = await track.computePacketStats(400);
    const asIs = (await track.getCodec()) === "aac" && averageBitrate < 330_000;
    if (!asIs && !(await track.canDecode())) throw new VideoProblem("this browser can’t read this kind of song. an .mp3 or .m4a works best.");
    if (!asIs && !(await m.canEncodeAudio("aac"))) throw new VideoProblem("this browser can’t convert songs. try Chrome or a newer Safari, or an .m4a file.");

    const output = new m.Output({ format: new m.Mp4OutputFormat({ fastStart: "in-memory" }), target: new m.BufferTarget() });
    const conversion = await m.Conversion.init({
      input,
      output,
      tracks: "all",
      video: { discard: true }, // (the picture of the album)
      audio: (t) => (t !== track ? { discard: true } : asIs ? { codec: "aac" } : { codec: "aac", quality: new m.Quality({ bitrate: BITS }), numberOfChannels: channels }),
      tags: {},
      showWarnings: false,
    });
    if (!conversion.isValid) throw new VideoProblem("this song can’t be converted in this browser. try Chrome or Safari.");
    conversion.onProgress = (share) => onProgress(Math.min(1, share));
    signal?.throwIfAborted();
    const stop = () => void conversion.cancel();
    signal?.addEventListener("abort", stop, { once: true });
    try {
      await conversion.execute();
    } finally {
      signal?.removeEventListener("abort", stop);
    }
    const named = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    return { file: new Blob([output.target.buffer!], { type: "video/mp4" }), title: named(tags?.title) || titleOf(file.name) || "a song", by: named(tags?.artist), seconds: Math.round(seconds) };
  } finally {
    input.dispose();
  }
}
