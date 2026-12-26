// The list of songs, and the names that are found in files.

import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { isOwnSong, MAX_SONGS, playlist, readMusic, TUNES } from "@/lib/music";
import { isSongFile, titleOf } from "@/lib/song-file";

const URL_ = "https://x.test/storage/v1/object/public/videos/music/00000000-0000-4000-8000-00000000000a.mp4";
const song = (more) => ({ id: "a", title: "Paper boats", by: "Somebody", url: URL_, seconds: 61, ...more });

test("without a setting: visitors see the player, with the six tunes", () => {
  assert.deepEqual(readMusic(undefined), { shown: true, tunes: true, songs: [] });
  assert.deepEqual(readMusic("nonsense"), readMusic(null));
  assert.equal(TUNES.length, 6);
  assert.equal(playlist([], true).length, 6);
});

test("only files of this site are songs, and there is no end of them", () => {
  assert.ok(isOwnSong(URL_));
  for (const url of ["https://evil.test/a.mp3", "javascript:alert(1)", URL_.replace("music/", "blog/"), URL_.replace("/music/", "/music/../"), "", null, 5]) assert.ok(!isOwnSong(url), String(url));
  const read = readMusic({ shown: false, tunes: true, songs: [song(), song({ id: "b", url: "https://evil.test/a.mp4" }), null, 7] });
  assert.equal(read.shown, false);
  assert.deepEqual(read.songs.map((s) => s.id), ["00000000-0000-4000-8000-00000000000a"], "named after its file");
  assert.equal(readMusic({ songs: [song(), song()] }).songs.length, 1, "the same one only once");
  const many = Array.from({ length: MAX_SONGS + 20 }, (_, i) => song({ url: URL_.replace("000a.mp4", `${1000 + i}.mp4`) }));
  assert.equal(readMusic({ songs: many }).songs.length, MAX_SONGS);
});

test("own songs come first", () => {
  assert.deepEqual(playlist([song()], false).map((s) => s.title), ["Paper boats"]);
  assert.equal(playlist([song()], true)[0].title, "Paper boats");
  assert.equal(playlist([song()], true).length, 7);
});

test("every tune is there, and as long as it says", () => {
  for (const t of TUNES) {
    const file = new URL(`../../public${t.url}`, import.meta.url);
    const bytes = fs.readFileSync(file);
    assert.ok(bytes.length < 2_000_000, `${t.title}: ${bytes.length}`);
    assert.equal(bytes.toString("latin1", 4, 8), "ftyp");
    // (The length stands in the box "mvhd": how many units a second has, and how many units.)
    const at = bytes.indexOf("mvhd", 0, "latin1");
    const long = bytes.readUInt32BE(at + 20) / bytes.readUInt32BE(at + 16);
    assert.ok(Math.abs(long - t.seconds) <= 1, `${t.title}: ${long} s, not ${t.seconds}`);
  }
});

test("names from file names", () => {
  assert.equal(titleOf("03 - Rainy_day.mp3"), "Rainy day");
  assert.equal(titleOf("1979.flac"), "1979");
  assert.equal(titleOf("99 Luftballons.mp3"), "Luftballons");
  assert.equal(titleOf("a.b.c.wav"), "a.b.c");
  assert.ok(isSongFile({ type: "", name: "x.FLAC" }) && isSongFile({ type: "audio/ogg", name: "x" }) && !isSongFile({ type: "image/png", name: "x.png" }));
});
