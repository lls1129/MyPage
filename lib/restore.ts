// Bringing things back from a backup (/admin/backup): what is in the file
// that the site no longer has? The browser reads the file and uploads what is
// missing (app/admin/backup/Restore.tsx). What's on the site is never changed,
// with one exception: photos in no album go back into theirs along with it.

import { missedItsTime, stillOf } from "./blog";
import { BACKUP_TABLES, type BackupData, type BackupRow, type BackupTable } from "./backup";
import { MUSIC_KEY, readMusic } from "./music";
import { photoDateLabel } from "./photo-date";
import type { ZipFile } from "./unzip";

export type Backup = {
  data: BackupData;
  /** Picture files, by their address on the site. */
  files: Map<string, ZipFile>;
  /** "2026-12-24" */
  day: string | null;
};

/** Tables whose rows can be in an album. */
export const IN_ALBUMS = ["photos", "astrophotos", "pets"] as const;
export type InAlbums = (typeof IN_ALBUMS)[number];

/** Something that can be brought back as a whole. */
export type Thing = {
  key: string;
  name: string;
  /** Its picture, to recognise it by. */
  picture: string | null;
  seconds: number | null;
  rows: { table: BackupTable; row: BackupRow }[];
  /** The files it needs, as far as the backup has them. */
  files: string[];
  /** For an album: what was in it, is still on the site and in no album now. */
  joins: { table: InAlbums; ids: string[] }[];
  /** The album it was in, when that is missing as well. */
  album: { key: string; name: string } | null;
};

export type Group = {
  title: string;
  things: Thing[];
  /** They were deleted already when the backup was made. */
  late?: true;
};

const text = (v: unknown) => (typeof v === "string" ? v : "");
/** (What follows a "#" is only a note on how to show the picture.) */
const address = (v: unknown) => text(v).split("#")[0];
const HOME = /https?:\/\/[^\s"'\\()<>/]+(?=\/storage\/v1\/object\/public\/)/g;

/** Rows go in in this order: photos point to albums. */
export const ORDER: BackupTable[] = [
  "albums", "photos", "astrophotos", "pets", "blog_posts", "blog_comments", "blog_likes", "wishes", "pins", "meals", "external_meal_snapshots", "meal_status", "app_settings", "edit_versions",
];

export class NotABackup extends Error {}

/** `site`: where this site's storage is, "https://abc.supabase.co". */
export async function readBackup(entries: ZipFile[], site: string): Promise<Backup> {
  // One that was unpacked and packed again has everything in a folder.
  const list = entries.find((f) => /(^|\/)data\/files\.json$/.test(f.name) && !f.name.startsWith("__MACOSX/"));
  if (!list) throw new NotABackup("this isn’t a backup of this site.");
  const folder = list.name.slice(0, -"data/files.json".length);
  const byName = new Map(entries.map((f) => [f.name, f]));

  // From another Supabase project (because the old one is gone)? Then its
  // files get the same places in this one.
  let where = await list.text();
  const homes = new Set(where.match(HOME) ?? []);
  const old = homes.size && !homes.has(site) ? [...homes][0] : null;
  const moved = (json: string) => (old ? json.replaceAll(`${old}/storage/v1/object/public/`, `${site}/storage/v1/object/public/`) : json);
  where = moved(where);

  const data: BackupData = {};
  for (const [table, key] of Object.entries(BACKUP_TABLES) as [BackupTable, string][]) {
    const file = byName.get(`${folder}data/${table}.json`);
    if (!file) continue; // (from before the site had this)
    const rows: unknown = JSON.parse(moved(await file.text()));
    if (!Array.isArray(rows)) throw new NotABackup(`data/${table}.json isn’t what it should be.`);
    data[table] = rows.filter((r): r is BackupRow => !!r && typeof r === "object" && typeof r[key] === "string");
  }
  const files = new Map<string, ZipFile>();
  for (const { file, address } of JSON.parse(where) as { file: string; address: string }[]) {
    const entry = byName.get(folder + file);
    if (entry) files.set(address, entry);
  }
  const readme = await byName.get(`${folder}README.txt`)?.text();
  return { data, files, day: /backup of (\d{4}-\d\d-\d\d)/.exec(readme ?? "")?.[1] ?? null };
}

/** The backup's files that these rows mention. */
function filesOf(rows: Thing["rows"], files: Backup["files"]): string[] {
  const said = JSON.stringify(rows.map((r) => r.row));
  const found = [...said.matchAll(/https?:\/\/[^\s"'\\()<>]+\/storage\/v1\/object\/public\/[^\s"'\\()<>#?]+/g)].map((m) => m[0]);
  // (A film in a post brings its still, which the post doesn't mention.)
  return [...new Set(found.flatMap((a) => [a, stillOf(a) ?? a]))].filter((a) => files.has(a));
}

const day = (r: BackupRow) => photoDateLabel(text(r.taken_at) || text(r.created_at) || null) ?? "";
/** What it's called, and its pictures: the first one the backup has is shown. */
type About = (r: BackupRow) => { name: string; pictures?: unknown[] };

/** `only`: which of them are worth offering on their own. */
const KINDS: { table: BackupTable; title: string; one: string; versions?: string; about: About; only?: (r: BackupRow, now: BackupData) => boolean }[] = [
  { table: "albums", title: "albums", one: "album", versions: "album", about: (r) => ({ name: text(r.name), pictures: [r.rendered_url, r.cover_image_url] }) },
  { table: "photos", title: "photos", one: "photo", versions: "photo", about: (r) => ({ name: text(r.caption) || day(r), pictures: [r.rendered_url, r.image_url] }) },
  { table: "astrophotos", title: "astrophotos", one: "astrophoto", versions: "astrophoto", about: (r) => ({ name: text(r.object_name) || day(r), pictures: [r.rendered_url, r.image_url] }) },
  { table: "blog_posts", title: "posts", one: "post", about: (r) => ({ name: text(r.title) }) },
  {
    table: "blog_comments", title: "comments", one: "comment", about: (r) => ({ name: `${text(r.name)}: ${text(r.body).replace(/\s+/g, " ").slice(0, 60)}` }),
    // Those of a missing post come with it, and what nobody was shown isn't missed.
    only: (r, now) => r.shown === true && (now.blog_posts ?? []).some((p) => p.id === r.post_id),
  },
  {
    table: "wishes",
    title: "wishes",
    one: "wish",
    about: (r) => ({ name: [text(r.name), text(r.body)].filter(Boolean).join(": ").slice(0, 70) }),
    // One that waited was most likely deleted on purpose, unless all are gone.
    only: (r, now) => r.shown === true || !now.wishes?.length,
  },
  { table: "pins", title: "pins", one: "pin", about: (r) => ({ name: text(r.note).trim().split("\n")[0].slice(0, 80) || `a pin on the ${text(r.body) || "earth"}` }) },
  { table: "pets", title: "pets", one: "pet", about: (r) => ({ name: text(r.name), pictures: [r.image_url] }) },
  { table: "meals", title: "meals", one: "meal", about: (r) => ({ name: text(r.name), pictures: [r.image_url] }) },
];

/** What the backup has and the site doesn't: neither shown, nor hidden, nor
 *  in "recently deleted". */
export function missingFrom({ data, files }: Backup, now: BackupData): Group[] {
  const gone = (table: BackupTable) => {
    const key = BACKUP_TABLES[table];
    const here = new Set((now[table] ?? []).map((r) => r[key]));
    return (data[table] ?? []).filter((r) => !here.has(r[key]));
  };
  const versions = gone("edit_versions");
  const lostAlbums = new Map(gone("albums").map((a) => [a.id, text(a.name)]));
  const loose = Object.fromEntries(
    IN_ALBUMS.map((table) => [table, new Set((now[table] ?? []).filter((r) => r.album_id === null).map((r) => r.id))])
  );

  // A finished picture the backup doesn't have: the site makes it again, as
  // long as the row doesn't claim to have one.
  const fresh = (r: BackupRow): BackupRow =>
    !r.rendered_url || files.has(address(r.rendered_url)) ? r : { ...r, rendered_url: null, rendered_key: null, rendered_w: null, rendered_h: null };

  const things = ({ table, versions: kind, about, only }: (typeof KINDS)[number], late: boolean): Thing[] =>
    gone(table)
      .filter((r) => !!r.removed_at === late && (!only || only(r, now)))
      .map((row) => {
        const id = String(row[BACKUP_TABLES[table]]);
        // (Whoever brings back a deleted thing wants to see it.)
        const back = { ...row, removed_at: null, ...(table === "blog_posts" && missedItsTime(row) ? { published: false } : {}) };
        const rows: Thing["rows"] = [{ table, row: fresh(late ? back : row) }];
        // Its earlier edits come along. (Their finished pictures are never in
        // the backup.)
        for (const v of versions) {
          if (kind && v.target_kind === kind && v.target_id === id) rows.push({ table: "edit_versions", row: fresh(v) });
        }
        if (table === "blog_posts") {
          for (const t of ["blog_comments", "blog_likes"] as const) {
            for (const r of data[t] ?? []) if (r.post_id === id) rows.push({ table: t, row: r });
          }
        }
        const { name, pictures = [] } = about(row);
        const joins = table !== "albums" ? [] : IN_ALBUMS.map((t) => ({
          table: t,
          ids: (data[t] ?? []).filter((r) => r.album_id === id && loose[t].has(r.id)).map((r) => String(r.id)),
        }));
        const album = lostAlbums.get(row.album_id);
        return {
          key: `${table}/${id}`,
          name: name.trim() || "untitled",
          picture: pictures.map(address).find((a) => files.has(a)) ?? null,
          seconds: typeof row.video_seconds === "number" ? row.video_seconds : null,
          rows,
          files: filesOf(rows, files),
          joins: joins.filter((j) => j.ids.length),
          album: album === undefined ? null : { key: `albums/${row.album_id}`, name: album },
        };
      });
  const together = (key: string, name: string, tables: BackupTable[], keep: (r: BackupRow) => boolean = () => true): Thing[] => {
    const rows = tables.flatMap((table) => gone(table).filter(keep).map((row) => ({ table, row })));
    return rows.length ? [{ key, name, picture: null, seconds: null, rows, files: filesOf(rows, files), joins: [], album: null }] : [];
  };

  // The songs are a list in one setting. When that's still there, each one it
  // no longer has is offered on its own (`putBack` adds it to the list).
  const songs = (): Thing[] => {
    const music = (d: BackupData) => (d.app_settings ?? []).find((r) => r[BACKUP_TABLES.app_settings] === MUSIC_KEY);
    const here = music(now);
    if (!here) return []; // (they come with "other settings")
    const known = new Set(readMusic(here.value).songs.map((s) => s.url));
    return readMusic(music(data)?.value)
      .songs.filter((s) => !known.has(s.url))
      .map((s) => {
        const rows: Thing["rows"] = [{ table: "app_settings", row: { key: MUSIC_KEY, value: { songs: [s] } } }];
        return { key: `songs/${s.id}`, name: [s.by, s.title].filter(Boolean).join(" - "), picture: null, seconds: null, rows, files: filesOf(rows, files), joins: [], album: null };
      })
      // (Without its file there's nothing to hear.)
      .filter((t) => t.files.length);
  };

  const groups: Group[] = KINDS.map((k) => ({ title: k.title, things: things(k, false) }));
  groups.push({ title: "songs", things: songs() });
  groups.push({
    title: "everything else",
    things: [
      ...together("marks", "your hearts, ratings and notes on recipes", ["external_meal_snapshots", "meal_status"]),
      ...together("settings", "the bio page, the look of the site, the music and other settings", ["app_settings"], (r) => r.key !== "last_backup"),
    ],
  });
  groups.push({
    title: "already deleted when the backup was made",
    late: true,
    things: KINDS.flatMap((k) => things(k, true).map((t) => ({ ...t, name: `${k.one}: ${t.name}` }))),
  });
  return groups.filter((g) => g.things.length);
}

/** Files the site needs and the backup has. Are they still there? */
export function filesToLookFor({ files }: Backup, now: BackupData): string[] {
  const rows = (Object.entries(now) as [BackupTable, BackupRow[]][])
    // (Finished pictures of earlier edits come and go.)
    .filter(([table]) => table !== "edit_versions")
    .flatMap(([table, list]) => list.map((row) => ({ table, row: { ...row, cover_history: null } })));
  return filesOf(rows, files);
}

/** Lists that are small enough to send: Vercel takes 4.5 MB at most. */
export function inParcels<T>(list: T[], most = 1_000_000): T[][] {
  const parcels: T[][] = [];
  let size = Infinity;
  for (const item of list) {
    const bytes = JSON.stringify(item).length * 1.2; // (some letters are longer)
    if (size + bytes > most) {
      parcels.push([]);
      size = 0;
    }
    parcels.at(-1)!.push(item);
    size += bytes;
  }
  return parcels;
}

/** What a file is, from its first bytes: a ZIP doesn't say. */
export async function withType(blob: Blob): Promise<Blob> {
  const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const says = (at: number, word: string) => [...word].every((c, i) => b[at + i] === c.charCodeAt(0));
  const type =
    b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg"
    : b[0] === 0x89 && says(1, "PNG") ? "image/png"
    : says(0, "GIF8") ? "image/gif"
    : says(0, "RIFF") && says(8, "WEBP") ? "image/webp"
    : says(4, "ftypavif") ? "image/avif"
    : says(4, "ftyphe") || says(4, "ftypmif1") ? "image/heic"
    : says(4, "ftyp") ? "video/mp4"
    : says(0, "II*") || says(0, "MM\0*") ? "image/tiff"
    : says(0, "<svg") || says(0, "<?xml") ? "image/svg+xml"
    : "application/octet-stream";
  return new Blob([blob], { type });
}
