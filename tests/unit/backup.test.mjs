// What goes into a backup, and under which names (lib/backup.ts).

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { BACKUP_TABLES, extensionOf, filesIn, postsAsText, readmeText, safeName, sizeLabel } from "../../lib/backup.ts";

const SITE = "https://abc.supabase.co/storage/v1/object/public";
const names = (data) => filesIn(data).map((f) => f.name);

test("every table is in the backup", () => {
  const dir = path.resolve(import.meta.dirname, "../../supabase/migrations");
  const made = new Set();
  for (const f of fs.readdirSync(dir)) {
    const sql = fs.readFileSync(path.join(dir, f), "utf8").replace(/--.*$/gm, "");
    for (const m of sql.matchAll(/create table\s+(?:if not exists\s+)?(?:public\.)?(\w+)/gi)) made.add(m[1]);
  }
  assert.ok(made.size > 5);
  assert.deepEqual([...made].sort(), Object.keys(BACKUP_TABLES).sort(), "add new tables to BACKUP_TABLES in lib/backup.ts");
});

test("names work on every computer", () => {
  assert.equal(safeName('a/b\\c: "d" <e>|f?*'), "a b c d e f");
  assert.equal(safeName("  ...tea.. "), "tea");
  assert.equal(safeName("../../etc/passwd"), "etc passwd");
  assert.equal(safeName("CON"), "_CON");
  assert.equal(safeName("京都 ✿ été"), "京都 ✿ été");
  assert.equal(safeName("x".repeat(200)).length, 60);
  assert.equal(safeName("🌙".repeat(70)), "🌙".repeat(60), "never cuts an emoji in half");
  assert.equal(safeName("\n\t"), "");
});

test("photos are sorted by album and named by day and caption", () => {
  const files = filesIn({
    albums: [{ id: "a1", name: "Cats / dogs" }],
    photos: [
      { id: "11111111-1", image_url: `${SITE}/photos/1.jpg`, rendered_url: `${SITE}/photos/rendered/photo/1/x.jpg`, caption: "In the sun", album_id: "a1", taken_at: "2025-11-01T19:00:00Z", created_at: "2025-11-05T00:00:00Z" },
      { id: "22222222-2", image_url: `${SITE}/photos/2.jpg`, rendered_url: `${SITE}/photos/2.jpg`, caption: "", album_id: null, taken_at: null, created_at: "2025-11-06T00:00:00Z" },
      { id: "33333333-3", image_url: `${SITE}/photos/3.jpg`, rendered_url: null, caption: "Gone", album_id: "a1", taken_at: null, removed_at: "2025-12-01T00:00:00Z" },
    ],
  });
  assert.deepEqual(files, [
    { url: `${SITE}/photos/1.jpg`, name: "photos/Cats dogs/2025-11-01 In the sun", date: "2025-11-01T19:00:00Z" },
    { url: `${SITE}/photos/rendered/photo/1/x.jpg`, name: "photos/Cats dogs/2025-11-01 In the sun - as shown", date: "2025-11-01T19:00:00Z" },
    { url: `${SITE}/photos/2.jpg`, name: "photos/no album/added 2025-11-06", date: "2025-11-06T00:00:00Z" },
    { url: `${SITE}/photos/3.jpg`, name: "recently deleted/photos/Gone", date: null },
  ]);
});

test("a photo and its finished picture have the same name and number", () => {
  const photo = (id, file, caption) => ({ id, image_url: `${SITE}/photos/${file}.jpg`, rendered_url: `${SITE}/photos/rendered/photo/${id}/r.jpg`, caption });
  assert.deepEqual(names({ photos: [photo("1", "same", "Moon"), photo("2", "same", "Moon"), photo("3", "other", "MOON")] }), [
    "photos/no album/Moon",
    "photos/no album/Moon - as shown",
    "photos/no album/Moon (2) - as shown", // a copy of the first, so its original is there already
    "photos/no album/MOON (3)",
    "photos/no album/MOON (3) - as shown",
  ]);
  const plain = (id, caption) => ({ id, image_url: `${SITE}/photos/${id}.jpg`, rendered_url: null, caption });
  assert.deepEqual(names({ photos: [photo("1", "same", "Moon"), photo("2", "same", "Moon"), plain("3", "Moon"), plain("4", "Moon - as shown")] }).slice(2), [
    "photos/no album/Moon (2) - as shown",
    "photos/no album/Moon (3)",
    "photos/no album/Moon - as shown (2)",
  ]);
});

test("covers, pets, meals, posts and the bio bring their pictures", () => {
  assert.deepEqual(
    names({
      albums: [{ id: "a", name: "Cats", cover_image_url: `${SITE}/photos/c1.jpg`, cover_history: [{ url: `${SITE}/photos/c0.jpg` }, null], rendered_url: `${SITE}/photos/rendered/album/a/r.jpg` }],
      pets: [{ name: "Miso", image_url: `${SITE}/photos/pets/m.jpg` }],
      meals: [{ name: "Soup", image_url: null }, { name: "Pie", image_url: `${SITE}/photos/meals/p.jpg` }],
      blog_posts: [{ slug: "a-walk", body: `![one](${SITE}/photos/blog/1.jpg#800x600)\n![](${SITE}/photos/blog/2.jpg)` }],
      app_settings: [{ key: "bio", value: { picture: `${SITE}/photos/bio/me.jpg`, text: "" } }],
    }),
    ["covers/Cats", "covers/Cats - as shown", "pets/Miso", "meals/Pie", "blog/a-walk - picture 1", "blog/a-walk - picture 2", "bio/portrait", "covers/Cats - earlier"]
  );
});

test("only covers of the past may be gone without a word", () => {
  const cover = (n) => ({ url: `${SITE}/photos/c${n}.jpg`, crops: [] });
  const files = filesIn({
    albums: [{ id: "a", name: "Cats", cover_image_url: cover(1).url, cover_history: [cover(1), cover(2), cover(3)] }],
    photos: [{ id: "p", image_url: cover(2).url, caption: "Still here", created_at: null }],
  });
  assert.deepEqual(files.map((f) => [f.name, !!f.optional]), [["photos/no album/Still here", false], ["covers/Cats", false], ["covers/Cats - earlier", true]]);
});

test("a file that anything else mentions isn't forgotten", () => {
  const files = filesIn({
    pins: [{ id: "p", body_text: `see ${SITE}/photos/extra/map.png. and https://example.com/not-ours.png` }],
    edit_versions: [{ edits: { source: `${SITE}/photos/old.jpg` }, rendered_url: `${SITE}/photos/rendered/photo/1/old.jpg` }],
  });
  assert.deepEqual(files.map((f) => f.url), [`${SITE}/photos/extra/map.png`, `${SITE}/photos/old.jpg`], "but not the finished pictures of old edits");
  assert.equal(files[0].name, "other/photos/extra/map");
});

test("extensions come from the address, or from what the picture is", () => {
  assert.equal(extensionOf(`${SITE}/photos/1.JPG?x=1`, "image/png"), ".jpg");
  assert.equal(extensionOf("https://picsum.photos/id/10/800", "image/jpeg; charset=x"), ".jpg");
  assert.equal(extensionOf("https://example.com/x", "text/plain"), "");
});

test("posts can be read without the site", () => {
  const [a, b] = postsAsText({ blog_posts: [
    { slug: "hi", title: "Hi there", posted_on: "2026-05-04", tags: ["a", "b"], published: true, body: "Text", updated_at: "2026-05-05T00:00:00Z" },
    { slug: "hi", title: "", posted_on: null, tags: [], published: false, body: "", removed_at: "2026-05-06T00:00:00Z" },
  ] });
  assert.deepEqual(a, { name: "blog/hi.md", text: "# Hi there\n\n2026-05-04 · a, b\n\nText\n", date: "2026-05-05T00:00:00Z" });
  assert.equal(b.name, "recently deleted/blog/hi.md");
  assert.match(b.text, /^# untitled\n\ndraft\n/);
});

test("the note at the front counts and names what is missing", () => {
  const data = { photos: [{}, { removed_at: "x" }], pins: [{}] };
  const text = readmeText(data, "2026-12-24", 3, ["photos/no album/Moon (https://x)"]);
  assert.match(text, /backup of 2026-12-24/);
  assert.match(text, /\n1 photo, 0 astrophotos, .* 1 pin,/);
  assert.match(text, /\n1 deleted thing\. 3 picture files\./);
  assert.match(text, /couldn’t be copied:\n- photos\/no album\/Moon/);
  assert.doesNotMatch(readmeText(data, "2026-12-24", 3, []), /couldn’t be copied/);
  assert.equal(sizeLabel(1_500_000), "1.4 MB");
  assert.equal(sizeLabel(37 * 1024 * 1024), "37 MB");
  assert.equal(sizeLabel(3.2 * 1024 ** 3), "3.2 GB");
});

test("a video in a post is kept together with its still", () => {
  const post = { slug: "sea", body: `![](${SITE}/photos/blog/a.jpg#1x1) ![waves](${SITE}/videos/blog/7.mp4#320x180x3)`, created_at: "2026-12-25" };
  assert.deepEqual(names({ blog_posts: [post] }), ["blog/sea - video 1", "blog/sea - video 1 - still", "blog/sea - picture 1"]);
});

test("songs are named after who made them", () => {
  const song = (id, title, by) => ({ id, title, by, url: `https://x.test/storage/v1/object/public/videos/music/${id}.mp4`, seconds: 60 });
  const app_settings = [{ key: "music", value: { shown: true, tunes: true, songs: [song("00000000-0000-4000-8000-00000000000a", "Paper boats", "Somebody"), song("00000000-0000-4000-8000-00000000000b", "Hum", "")] } }];
  assert.deepEqual(names({ app_settings }), ["music/Somebody - Paper boats", "music/Hum"]);
});
