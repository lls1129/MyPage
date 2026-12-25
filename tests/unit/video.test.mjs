// How a video is cut to size, and what is read from it (lib/video.ts).

import assert from "node:assert/strict";
import test from "node:test";
import { clipTime } from "../../lib/clock.ts";
import { filesIn } from "../../lib/backup.ts";
import { MAX_SECONDS, goodAsIs, placeOf, planFor, takenAtOf } from "../../lib/video.ts";

const bytes = (plan, seconds) => ((plan.bits + 128_000) * seconds) / 8;

test("a converted video always fits into 50 MB", () => {
  for (const seconds of [0.5, 5, 60, 119, 121, 200, MAX_SECONDS]) {
    for (const [w, h] of [[3840, 2160], [1080, 1920], [640, 480], [4000, 500]]) {
      const plan = planFor(seconds, w, h);
      assert.ok(bytes(plan, seconds) < 47_500_000, `${seconds} s of ${w}×${h}: ${bytes(plan, seconds)}`);
      assert.ok(Math.max(plan.width, plan.height) <= 1920 && plan.width % 2 === 0 && plan.height % 2 === 0);
      assert.ok(plan.width <= w && plan.height <= h, "never larger than it was");
      assert.ok(Math.abs(plan.width / plan.height - w / h) / (w / h) < 0.01, "the same shape");
    }
  }
});

test("long ones get smaller rather than blurry", () => {
  assert.deepEqual([30, 180, 290].map((s) => planFor(s, 3840, 2160).width), [1920, 1280, 960]);
  assert.ok(planFor(290, 3840, 2160).bits > 1_000_000);
});

test("a film is only kept as it is when it plays everywhere and fits", () => {
  const film = { kind: "avc1.640028", bits: 3_000_000, sound: 128_000, width: 1280, bright: false };
  const keeps = (more = {}, clip = { start: 0, end: 60, still: 1 }, [w, h] = [1280, 720]) => goodAsIs({ ...film, ...more }, clip, planFor(clip.end - clip.start, w, h));
  assert.equal(keeps(), true);
  assert.equal(keeps({ kind: "hvc1.1.6.L93.B0" }), false, "an iPhone's own format");
  assert.equal(keeps({ kind: "avc1.7a0028" }), false, "H.264 as only big cameras write it");
  assert.equal(keeps({ bright: true }), false);
  assert.equal(keeps({ bits: 9_000_000 }), false, "much bigger than it needs to be");
  assert.equal(keeps({}, { start: 5, end: 60, still: 6 }), false, "cut at the beginning");
  assert.equal(keeps({ width: 3840 }, undefined, [3840, 2160]), false, "too large");
  // Five minutes at 1.4 Mbit/s are more than 50 MB together with the sound.
  const long = { start: 0, end: 300, still: 1 };
  assert.equal(keeps({ bits: 1_400_000, width: 960 }, long, [960, 540]), false);
  assert.equal(keeps({ bits: 1_000_000, width: 960 }, long, [960, 540]), true);
});

test("the place a phone writes into a video", () => {
  assert.deepEqual(placeOf({ "com.apple.quicktime.location.ISO6709": "+12.3456-065.4321+010.000/" }), { lat: 12.3456, lon: -65.4321 });
  assert.deepEqual(placeOf({ "©xyz": new Uint8Array([0, 17, 21, 199, ...new TextEncoder().encode("-12.5000+001.2500/")]) }), { lat: -12.5, lon: 1.25 });
  assert.equal(placeOf({ "com.apple.quicktime.make": "Apple" }), null);
});

test("its day is the one on the camera's clock", () => {
  const taken = new Date(takenAtOf({ "com.apple.quicktime.creationdate": "2026-05-04T23:22:33+0900" }, null));
  assert.deepEqual([taken.getFullYear(), taken.getMonth(), taken.getDate(), taken.getHours()], [2026, 4, 4, 23]);
  assert.equal(takenAtOf({}, new Date("2026-05-04T18:00:00Z")), "2026-05-04T18:00:00.000Z");
  assert.equal(takenAtOf({}, new Date("2026-05-04T18:00:00Z"), Date.parse("2026-12-25T09:00:00Z")), "2026-05-04T18:00:00.000Z", "copied to this computer later");
  assert.equal(takenAtOf({}, new Date("2026-12-25T09:00:00Z"), Date.parse("2026-05-04T18:00:00Z")), "2026-05-04T18:00:00.000Z", "made anew by the iPhone it was chosen on");
  assert.equal(takenAtOf({}, new Date("1904-01-01T00:00:00Z")), null, "a camera that doesn't know");
  assert.equal(takenAtOf({}, null), null);
});

test("how long it is, in words", () => {
  assert.deepEqual([0, 5.04, 59.98, 83.4, 300].map(clipTime), ["0:00", "0:05", "1:00", "1:23", "5:00"]);
});

test("a backup holds the video, its still and how it's shown", () => {
  const at = (f) => `https://abc.supabase.co/storage/v1/object/public/${f}`;
  const files = filesIn({
    photos: [{ id: "1", caption: "Waves", taken_at: "2026-05-04T19:00:00Z", image_url: at("photos/a.jpg"), rendered_url: at("photos/rendered/photo/1/x.jpg"), video_url: at("videos/b.mp4") }],
  });
  assert.deepEqual(files.map((f) => [f.name, f.url.split("public/")[1]]), [
    ["photos/no album/2026-05-04 Waves", "videos/b.mp4"],
    ["photos/no album/2026-05-04 Waves - still", "photos/a.jpg"],
    ["photos/no album/2026-05-04 Waves - as shown", "photos/rendered/photo/1/x.jpg"],
  ]);
});
