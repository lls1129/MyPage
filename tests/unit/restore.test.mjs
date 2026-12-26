// What a backup has and the site doesn't (lib/restore.ts).

import assert from "node:assert/strict";
import test from "node:test";
import { BACKUP_TABLES } from "../../lib/backup.ts";
import { NotABackup, ORDER, filesToLookFor, inParcels, missingFrom, readBackup, withType } from "../../lib/restore.ts";

const SITE = "https://abc.supabase.co";
const at = (place, site = SITE) => `${site}/storage/v1/object/public/${place}`;
const entry = (name, text) => ({ name, size: text.length, blob: async () => new Blob([text]), text: async () => text });

/** The files of a ZIP with these rows and pictures. */
function pack(data, pictures, { site = SITE, folder = "" } = {}) {
  const files = pictures.map((place, i) => ({ file: `photos/no album/picture ${i + 1}.jpg`, address: at(place, site) }));
  return [
    ...Object.entries(data).map(([table, rows]) => entry(`${folder}data/${table}.json`, JSON.stringify(rows))),
    ...files.map((f) => entry(folder + f.file, `file of ${f.address}`)),
    entry(`${folder}data/files.json`, JSON.stringify(files)),
    entry(`${folder}README.txt`, "my world - backup of 2026-12-24\n"),
  ];
}
const photo = (id, more = {}) => ({ id, caption: id, image_url: at(`photos/${id}.jpg`), rendered_url: null, album_id: null, removed_at: null, ...more });
const names = (groups) => Object.fromEntries(groups.map((g) => [g.title, g.things.map((t) => t.name)]));

test("every table is brought back, albums before what's in them", () => {
  assert.deepEqual([...ORDER].sort(), Object.keys(BACKUP_TABLES).sort(), "add new tables to ORDER in lib/restore.ts");
  assert.equal(ORDER[0], "albums");
});

test("nothing is missing from a site that has it all, in whatever state", async () => {
  const data = { photos: [photo("a"), photo("b")], app_settings: [{ key: "x", value: 1 }, { key: "last_backup", value: "2026" }] };
  const now = { photos: [photo("b", { removed_at: "2026-12-25" }), photo("a", { hidden: true, caption: "changed" })], app_settings: [{ key: "x", value: 2 }] };
  assert.deepEqual(missingFrom(await readBackup(pack(data, []), SITE), now), []);
});

test("things come with their files and edits", async () => {
  const done = at("photos/rendered/photo/a/1.jpg");
  const data = {
    photos: [photo("a", { rendered_url: done, video_url: at("videos/a.mp4") }), photo("b")],
    edit_versions: [
      { id: "v1", target_kind: "photo", target_id: "a", rendered_url: done, rendered_key: "k1" },
      { id: "v2", target_kind: "photo", target_id: "a", rendered_url: at("photos/rendered/photo/a/0.jpg"), rendered_key: "k0", rendered_w: 5 },
      { id: "v3", target_kind: "photo", target_id: "b" },
    ],
  };
  const backup = await readBackup(pack(data, ["photos/a.jpg", "photos/rendered/photo/a/1.jpg", "videos/a.mp4", "photos/b.jpg"]), SITE);
  const [{ title, things: [a, ...more] }] = missingFrom(backup, { photos: [photo("b")] });
  assert.deepEqual([title, a.name, more.length, a.picture], ["photos", "a", 0, done]);
  assert.deepEqual(a.files, [at("photos/a.jpg"), done, at("videos/a.mp4")]);
  assert.deepEqual(a.rows.map((r) => [r.table, r.row.id, r.row.rendered_key]), [["photos", "a", undefined], ["edit_versions", "v1", "k1"], ["edit_versions", "v2", null]]);
});

test("a finished picture the backup doesn't have is made again, not missed", async () => {
  const row = photo("a", { rendered_url: at("photos/rendered/photo/a/1.jpg"), rendered_key: "k", rendered_w: 5, rendered_h: 5 });
  const backup = await readBackup(pack({ photos: [row] }, ["photos/a.jpg"]), SITE);
  const [{ things: [a] }] = missingFrom(backup, { photos: [] });
  assert.deepEqual(a.rows[0].row, { ...row, rendered_url: null, rendered_key: null, rendered_w: null, rendered_h: null });
  assert.equal(a.picture, at("photos/a.jpg"));
});

test("an album knows what was in it, and a photo which album it's from", async () => {
  const data = {
    albums: [{ id: "cats", name: "Cats" }, { id: "old", name: "Old" }],
    photos: ["1", "2", "3", "4"].map((id) => photo(id, { album_id: "cats" })),
    pets: [{ id: "miso", name: "Miso", album_id: "cats" }],
  };
  const now = { albums: [{ id: "old" }], photos: [photo("1"), photo("2"), photo("3", { album_id: "old" })], pets: [{ id: "miso", album_id: null }] };
  const groups = missingFrom(await readBackup(pack(data, []), SITE), now);
  assert.deepEqual(names(groups), { albums: ["Cats"], photos: ["4"] });
  assert.deepEqual(groups[0].things[0].joins, [{ table: "photos", ids: ["1", "2"] }, { table: "pets", ids: ["miso"] }], "not the one that's in another album now");
  assert.deepEqual(groups[1].things[0].album, { key: "albums/cats", name: "Cats" });
});

test("what was deleted already back then is listed apart, and comes back visible", async () => {
  const data = { photos: [photo("a", { removed_at: "2026-12-01" })], pins: [{ id: "p", note: "\n Lisbon \nin May", removed_at: null }, { id: "q", note: "", body: "moon", removed_at: "2026-12-01" }] };
  const groups = missingFrom(await readBackup(pack(data, []), SITE), {});
  assert.deepEqual(names(groups), { pins: ["Lisbon "].map((n) => n.trim()), "already deleted when the backup was made": ["photo: a", "pin: a pin on the moon"] });
  assert.deepEqual(groups[1].things.map((t) => t.rows[0].row.removed_at), [null, null]);
  assert.equal(groups[1].late, true);
});

test("small things are brought back together", async () => {
  const data = { meal_status: [{ meal_id: "1" }], external_meal_snapshots: [{ meal_id: "1", removed_at: "2026-12-01" }], app_settings: [{ key: "bio", value: { picture: at("photos/me.jpg") } }, { key: "last_backup", value: "" }] };
  const [{ things }] = missingFrom(await readBackup(pack(data, ["photos/me.jpg"]), SITE), {});
  assert.deepEqual(things.map((t) => [t.key, t.rows.length, t.files.length]), [["marks", 2, 0], ["settings", 1, 1]]);
  assert.equal(things[0].rows[0].row.removed_at, "2026-12-01", "a recipe that was put away stays put away");
});

test("only files the site needs are looked for", async () => {
  const backup = await readBackup(pack({}, ["photos/a.jpg", "photos/b.jpg", "photos/in-a-post.jpg", "photos/earlier-cover.jpg"]), SITE);
  const now = {
    photos: [photo("a"), photo("not-in-the-backup")],
    albums: [{ id: "x", cover_history: [{ url: at("photos/earlier-cover.jpg") }] }],
    blog_posts: [{ id: "y", body: `![tea](${at("photos/in-a-post.jpg")}#wide)` }],
    edit_versions: [{ id: "z", rendered_url: at("photos/b.jpg") }],
  };
  assert.deepEqual(filesToLookFor(backup, now), [at("photos/a.jpg"), at("photos/in-a-post.jpg")]);
});

test("a backup that was unpacked and packed again, or is from another Supabase project", async () => {
  const other = "https://old.supabase.co";
  const data = { photos: [{ ...photo("a"), image_url: at("photos/a.jpg", other), caption: `see ${other}/about` }] };
  const backup = await readBackup([entry("__MACOSX/my-world/data/files.json", "?"), ...pack(data, ["photos/a.jpg"], { site: other, folder: "my-world/" })], SITE);
  assert.equal(backup.day, "2026-12-24");
  assert.deepEqual([...backup.files.keys()], [at("photos/a.jpg")]);
  assert.equal(await backup.files.get(at("photos/a.jpg")).text(), `file of ${at("photos/a.jpg", other)}`);
  assert.deepEqual(backup.data.photos.map((r) => [r.image_url, r.caption]), [[at("photos/a.jpg"), `see ${other}/about`]]);
});

test("other files are refused", async () => {
  await assert.rejects(readBackup([entry("holiday/1.jpg", "x")], SITE), NotABackup);
  await assert.rejects(readBackup([entry("data/files.json", "[]"), entry("data/photos.json", '{"no":"list"}')], SITE), NotABackup);
  const odd = await readBackup([entry("data/files.json", "[]"), entry("data/photos.json", '[null, 5, {"caption":"no id"}, {"id":"a"}]')], SITE);
  assert.deepEqual(odd.data.photos, [{ id: "a" }]);
});

test("parcels stay small enough to send", () => {
  const list = [10, 10, 300, 10, 90, 90].map((n) => "x".repeat(n));
  const parcels = inParcels(list, 200);
  assert.deepEqual(parcels.flat(), list);
  assert.deepEqual(parcels.map((p) => p.length), [2, 1, 2, 1], "what is too big travels alone");
  assert.deepEqual(inParcels([]), []);
});

test("what a file is, from its first bytes", async () => {
  const type = async (...bytes) => (await withType(new Blob([Buffer.concat(bytes.map((b) => (typeof b === "string" ? Buffer.from(b) : Buffer.from(b))))]))).type;
  assert.equal(await type([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg");
  assert.equal(await type([0x89], "PNG\r\n"), "image/png");
  assert.equal(await type("RIFF", [1, 2, 3, 4], "WEBPVP8 "), "image/webp");
  assert.equal(await type([0, 0, 0, 24], "ftypheic"), "image/heic");
  assert.equal(await type([0, 0, 0, 24], "ftypavif"), "image/avif");
  assert.equal(await type([0, 0, 0, 24], "ftypisom"), "video/mp4");
  assert.equal(await type("II*", [0]), "image/tiff");
  assert.equal(await type("GIF89a"), "image/gif");
  assert.equal(await type("hello"), "application/octet-stream");
});

test("a post brings back its comments and hearts, and a lone comment only what people could read", async () => {
  const film = at("videos/blog/7.mp4");
  const data = {
    blog_posts: [{ id: "p1", title: "Lost", slug: "lost", body: `![](${film}#5x5x3)`, removed_at: null }, { id: "p2", title: "Here", slug: "here", body: "", removed_at: null }],
    blog_comments: [
      { id: "c1", post_id: "p1", name: "Ann", body: "one", shown: true },
      { id: "c2", post_id: "p1", name: "Bot", body: "two", shown: false },
      { id: "c3", post_id: "p2", name: "Cleo", body: "three\nlines", shown: true },
      { id: "c4", post_id: "p2", name: "Bot", body: "four", shown: false },
    ],
    blog_likes: [{ id: "l1", post_id: "p1", reader: "r" }, { id: "l2", post_id: "p2", reader: "r" }],
  };
  const groups = missingFrom(await readBackup(pack(data, ["videos/blog/7.mp4", "photos/blog/7.jpg"]), SITE), { blog_posts: [data.blog_posts[1]] });
  assert.deepEqual(names(groups), { posts: ["Lost"], comments: ["Cleo: three lines"] });
  const [post] = groups[0].things;
  assert.deepEqual(post.rows.map((r) => r.row.id), ["p1", "c1", "c2", "l1"]);
  assert.deepEqual(post.files, [film, at("photos/blog/7.jpg")], "with the still that the text doesn't mention");
});

test("songs the list no longer has are offered one by one", async () => {
  const song = (n) => ({ id: `0000000${n}`, title: `Song ${n}`, by: n === 2 ? "me" : "", url: at(`videos/music/0000000${n}.mp4`), seconds: 9 });
  const music = (...songs) => ({ key: "music", value: { shown: false, tunes: true, songs } });
  const backup = await readBackup(pack({ app_settings: [music(song(1), song(2), song(3))] }, ["videos/music/00000001.mp4", "videos/music/00000002.mp4"]), SITE);
  const groups = missingFrom(backup, { app_settings: [music(song(1))] });
  assert.deepEqual(names(groups), { songs: ["me - Song 2"] }, "not the one whose file the backup doesn't have");
  assert.deepEqual(groups[0].things[0].rows, [{ table: "app_settings", row: { key: "music", value: { songs: [song(2)] } } }]);
  assert.deepEqual(groups[0].things[0].files, [song(2).url]);
  assert.deepEqual(missingFrom(backup, { app_settings: [music(song(1), song(2), song(3))] }), []);
  assert.deepEqual(names(missingFrom(backup, {})), { "everything else": ["the bio page, the look of the site, the music and other settings"] }, "an empty site gets the whole list");
});

test("a post that was deleted before its time doesn't appear out of nowhere", async () => {
  const post = (id, publish_at) => ({ id, title: id, body: "", published: true, publish_at, removed_at: "2026-03-01T09:00:00Z" });
  const data = { blog_posts: [post("missed", "2026-03-02T09:00:00Z"), post("had been online", "2026-02-02T09:00:00Z"), post("still to come", "2999-01-01T00:00:00Z"), post("no set time", null)] };
  const [{ things }] = missingFrom(await readBackup(pack(data, []), SITE), {});
  assert.deepEqual(things.map((t) => t.rows[0].row.published), [false, true, true, true]);
});

test("wishes come back, but not those nobody was shown", async () => {
  const data = { wishes: [{ id: "w1", name: "Ann", body: "snow", shown: true }, { id: "w2", name: "", body: "tea", shown: true }, { id: "w3", name: "Bot", body: "buy", shown: false }, { id: "w4", name: "", body: "here", shown: true }] };
  assert.deepEqual(names(missingFrom(await readBackup(pack(data, []), SITE), { wishes: [data.wishes[3]] })), { wishes: ["Ann: snow", "tea"] });
  assert.equal(missingFrom(await readBackup(pack(data, []), SITE), {})[0].things.length, 4, "unless there are none at all any more");
});
