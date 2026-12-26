// What goes into a backup (/admin/backup) and under which names. This only
// sorts and names things; the browser fetches and packs them
// (app/admin/backup/BackupButton.tsx).

import { BIO_KEY, readBio } from "./bio";
import { MUSIC_KEY, readMusic } from "./music";
import { filmsIn, picturesIn, stillOf } from "./blog";
import { dateInputValue } from "./photo-date";
import { wishes } from "./wishes";

/** Every table and the column that identifies its rows. A test fails when
 *  a migration adds a table that is missing here. */
export const BACKUP_TABLES = {
  albums: "id",
  app_settings: "key",
  astrophotos: "id",
  blog_comments: "id",
  blog_likes: "id",
  blog_posts: "id",
  edit_versions: "id",
  external_meal_snapshots: "meal_id",
  meal_status: "meal_id",
  meals: "id",
  pets: "id",
  photos: "id",
  pins: "id",
  wishes: "id",
} as const;

export type BackupTable = keyof typeof BACKUP_TABLES;
export type BackupRow = Record<string, unknown>;
export type BackupData = Partial<Record<BackupTable, BackupRow[]>>;

export type BackupFile = {
  url: string;
  /** Folder and name in the backup, without the extension. */
  name: string;
  /** When it was taken or added; the file in the backup gets this date. */
  date: string | null;
  /** Nobody misses it when it's gone: a cover an album had before. */
  optional?: true;
};

const text = (v: unknown) => (typeof v === "string" ? v : "");

/** A name every computer accepts for a file or folder. */
export function safeName(name: string, max = 60): string {
  const clean = Array.from(
    name
      .normalize("NFC")
      .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  )
    .slice(0, max)
    .join("")
    .replace(/^[. ]+|[. ]+$/g, "");
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(clean) ? `_${clean}` : clean;
}

/** Every picture the data mentions, each one once. */
export function filesIn(data: BackupData): BackupFile[] {
  const files = new Map<string, BackupFile>();
  const taken = new Set<string>();

  /** The pictures of one thing. They share a name (and its number, when
   *  something else has that name already), so that they can be matched. */
  function add(folder: string[], wanted: string, pictures: [address: unknown, ending: string][], date: unknown = null, optional = false) {
    const urls = pictures.map(([address, ending]) => ({ url: text(address).split("#")[0], ending }));
    const fresh = urls.filter(({ url }, i) => /^https?:\/\//.test(url) && !files.has(url) && urls.findIndex((u) => u.url === url) === i);
    if (!fresh.length) return;
    const base = [...folder.map((f) => safeName(f) || "untitled"), safeName(wanted, 90) || "picture"].join("/");
    // Upper and lower case are the same name on most computers.
    const names = (name: string) => ["", ...fresh.map((f) => f.ending)].map((ending) => (name + ending).toLowerCase());
    let name = base;
    for (let n = 2; names(name).some((x) => taken.has(x)); n++) name = `${base} (${n})`;
    names(name).forEach((x) => taken.add(x));
    for (const { url, ending } of fresh) {
      files.set(url, { url, name: name + ending, date: text(date) || null, ...(optional ? { optional } : {}) });
    }
  }

  const albums = new Map((data.albums ?? []).map((a) => [a.id, text(a.name)]));
  for (const [table, title, fallback] of [
    ["photos", "caption", "photo"],
    ["astrophotos", "object_name", "astrophoto"],
  ] as const) {
    for (const row of data[table] ?? []) {
      const folder = row.removed_at
        ? ["recently deleted", table]
        : [table, albums.get(row.album_id) || "no album"];
      const day = dateInputValue(text(row.taken_at));
      const added = dateInputValue(text(row.created_at));
      const name = `${day} ${safeName(text(row[title]))}`.trim() || (added ? `added ${added}` : fallback);
      const own: [unknown, string][] = row.video_url ? [[row.video_url, ""], [row.image_url, " - still"]] : [[row.image_url, ""]];
      add(folder, name, [...own, [row.rendered_url, " - as shown"]], row.taken_at || row.created_at);
    }
  }
  for (const album of data.albums ?? []) {
    add(["covers"], text(album.name) || "album", [[album.cover_image_url, ""], [album.rendered_url, " - as shown"]]);
  }
  for (const table of ["pets", "meals"] as const) {
    for (const row of data[table] ?? []) {
      add(row.removed_at ? ["recently deleted", table] : [table], text(row.name), [[row.image_url, ""]], row.created_at);
    }
  }
  for (const post of data.blog_posts ?? []) {
    const slug = text(post.slug);
    filmsIn(text(post.body)).forEach((url, i) => add(["blog"], `${slug} - video ${i + 1}`, [[url, ""], [stillOf(url), " - still"]], post.created_at));
    picturesIn(text(post.body)).forEach((url, i) => add(["blog"], `${slug} - picture ${i + 1}`, [[url, ""]], post.created_at));
  }
  const bio = (data.app_settings ?? []).find((s) => s.key === BIO_KEY);
  if (bio) {
    const { picture, text: about } = readBio(bio.value);
    add(["bio"], "portrait", [[picture, ""]]);
    picturesIn(about).forEach((url, i) => add(["bio"], `picture ${i + 1}`, [[url, ""]]));
  }

  const music = (data.app_settings ?? []).find((s) => s.key === MUSIC_KEY);
  for (const song of readMusic(music?.value).songs) add(["music"], [song.by, song.title].filter(Boolean).join(" - "), [[song.url, ""]]);

  // Whatever else mentions a file of this site, so that something added later
  // isn't forgotten. Old finished pictures are left out: there can be dozens
  // per photo, and the site can make them again from the original.
  for (const [table, rows] of Object.entries(data)) {
    const all = (rows ?? []).map((r) => ({ ...r, cover_history: null, ...(table === "edit_versions" ? { rendered_url: null } : {}) }));
    const found = JSON.stringify(all).matchAll(
      /https?:\/\/[^\s"'\\()<>]+?\/storage\/v1\/object\/public\/([^\s"'\\()<>#?]*[^\s"'\\()<>#?.,;:!])/g
    );
    for (const [url, key] of found) {
      const parts = key.split("/");
      const file = parts.pop()!;
      add(["other", ...parts], file.replace(/\.\w+$/, ""), [[url, ""]]);
    }
  }
  // Last, because a file that is also used elsewhere isn't optional.
  for (const album of data.albums ?? []) {
    for (const old of Array.isArray(album.cover_history) ? album.cover_history : []) {
      add(["covers"], `${text(album.name) || "album"} - earlier`, [[(old as { url?: unknown } | null)?.url, ""]], null, true);
    }
  }
  return Array.from(files.values());
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/heic": "heic",
  "image/tiff": "tif",
  "image/svg+xml": "svg",
};

/** ".jpg" for a picture, from its address or else from what it turned out to be. */
export function extensionOf(url: string, type: string): string {
  const m = /\.([a-z0-9]{2,5})$/i.exec(url.split(/[?#]/)[0]);
  const ext = m?.[1].toLowerCase() ?? EXTENSIONS[type.split(";")[0].trim()];
  return ext ? `.${ext}` : "";
}

/** Posts as text files, for reading without the site. */
export function postsAsText(data: BackupData): { name: string; text: string; date: string | null }[] {
  const taken = new Set<string>();
  return (data.blog_posts ?? []).map((post) => {
    const base = `${post.removed_at ? "recently deleted/blog" : "blog"}/${safeName(text(post.slug)) || "post"}`;
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} (${n})`;
    taken.add(name);
    const facts = [text(post.posted_on), post.published ? "" : "draft", (post.tags as string[] | null)?.join(", ")];
    return {
      name: `${name}.md`,
      text: `# ${text(post.title) || "untitled"}\n\n${facts.filter(Boolean).join(" · ")}\n\n${text(post.body)}\n`,
      date: text(post.updated_at) || null,
    };
  });
}

export function sizeLabel(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

/** The note at the front of the backup. */
export function readmeText(data: BackupData, day: string, pictures: number, missing: string[]): string {
  const many = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const live = (t: BackupTable, word: string) => many((data[t] ?? []).filter((r) => !r.removed_at).length, word);
  const deleted = Object.values(data).reduce((n, rows) => n + (rows ?? []).filter((r) => r.removed_at).length, 0);
  return `my world - backup of ${day}

WHAT IS IN IT
photos, astrophotos   your pictures as you uploaded them, by album.
                      "... - as shown" is how an edited one looks on the site,
                      "... - still" the picture shown for a video.
covers, pets, meals,
blog, bio             the pictures used there, and your posts as text (.md)
music                 the songs you added
recently deleted      what you deleted and could still bring back
data                  everything else: captions, dates, tags, albums, pins,
                      meals, edits and settings, one file per kind
data/files.json       which picture has which address on the site

${live("photos", "photo")}, ${live("astrophotos", "astrophoto")}, ${live("albums", "album")}, ${live("blog_posts", "post")}, ${live("blog_comments", "comment")}, ${live("pins", "pin")}, ${wishes((data.wishes ?? []).length)}, ${live("pets", "pet")}, ${live("meals", "meal")},
${many(deleted, "deleted thing")}. ${many(pictures, "picture file")}.

Hidden and deleted things are in it too, so keep this file to yourself.

HOW TO BRING SOMETHING BACK
Open the backup page of your site (admin, then backup), press "choose a
backup" and choose this file. You’ll see what it has that the site no longer
does, and pick what comes back. What’s on the site stays as it is.
Should everything be gone, even the Supabase project: make a new one, run all
the SQL files from the folder supabase/migrations, connect the site to it and
do the same.

WHAT IS NOT IN IT
The website itself (its code is on GitHub), the finished pictures of older
edits (the site can make those again), and pictures of recipes that came
from TheMealDB (only their addresses are in here).
${missing.length ? `\nThese pictures couldn’t be copied:\n${missing.map((m) => `- ${m}`).join("\n")}\n` : ""}`;
}
