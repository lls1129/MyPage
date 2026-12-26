// The music on the site: six tunes written for it (public/music, made by
// scripts/music) and the admin's own songs (/admin/music). Which ones play is
// kept in app_settings under "music".

export type Song = {
  id: string;
  title: string;
  /** Who made it; may be empty. */
  by: string;
  url: string;
  seconds: number;
};

export type Music = {
  /** Can visitors see the player? */
  shown: boolean;
  /** Are the six tunes in it, too? */
  tunes: boolean;
  songs: Song[];
};

export const MUSIC_KEY = "music";
export const MAX_SONGS = 60;
const MAX_NAME = 80;

const tune = (slug: string, title: string, by: string, seconds: number): Song => ({ id: slug, title, by, url: `/music/1/${slug}.m4a`, seconds });

/** `by` says what kind of tune it is: they are all by the same hand. */
export const TUNES: readonly Song[] = [
  tune("first-cup", "first cup", "slow, with a soft beat", 133),
  tune("moon-milk", "moon milk", "a lullaby on a music box", 111),
  tune("rain-on-the-window", "rain on the window", "a piano, and rain", 134),
  tune("cat-on-the-sill", "cat on the sill", "a ukulele in the sun", 95),
  tune("looking-up", "looking up", "for the night sky", 135),
  tune("one-more-round", "one more round", "for playing games", 84),
];

/** Where the admin's songs are stored. */
const PLACE = /^https?:\/\/[^\s"'<>]+\/storage\/v1\/object\/public\/videos\/music\/[\w-]+\.mp4$/;
export const isOwnSong = (url: string) => PLACE.test(url);

const line = (v: unknown) => Array.from(typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "").slice(0, MAX_NAME).join("");

/** Whatever is stored → what can be relied on. */
export function readMusic(value: unknown): Music {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const seen = new Set<string>();
  const songs = (Array.isArray(v.songs) ? v.songs : []).flatMap((s: Record<string, unknown> | null): Song[] => {
    const url = typeof s?.url === "string" ? s.url : "";
    if (!s || !isOwnSong(url) || seen.has(url)) return [];
    seen.add(url);
    const seconds = Number(s.seconds);
    return [{ id: url.split("/").pop()!.replace(".mp4", ""), title: line(s.title) || "a song", by: line(s.by), url, seconds: seconds > 0 && Number.isFinite(seconds) ? seconds : 0 }];
  });
  return { shown: v.shown !== false, tunes: v.tunes !== false, songs: songs.slice(0, MAX_SONGS) };
}

/** What the player plays, in this order. */
export const playlist = (songs: readonly Song[], tunes: boolean): readonly Song[] => (tunes ? [...songs, ...TUNES] : songs);

/** "ask the player": opens it, and plays this one if it's named. */
export const MUSIC_EVENT = "mw-music";
export const askForMusic = (id?: string) => window.dispatchEvent(new CustomEvent(MUSIC_EVENT, { detail: id ?? null }));

/** Makes the music wait until somebody presses play again. */
export const HUSH_EVENT = "mw-music-hush";
export const hushMusic = () => window.dispatchEvent(new Event(HUSH_EVENT));
