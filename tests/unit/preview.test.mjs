// Titles, texts and pictures of link previews (lib/preview.ts). How whole
// pages look when shared is tested in tests/site/previews.mjs.

import assert from "node:assert/strict";
import test from "node:test";

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc.supabase.co";
const { albumPreview, linkPreview, photoPreview } = await import("../../lib/preview.ts");

const FILES = "https://abc.supabase.co/storage/v1/object/public/photos";
const small = (url) => `/_next/image?url=${encodeURIComponent(url)}&w=1200&q=75`;
const photo = (extra) => ({ image_url: `${FILES}/1.jpg`, caption: "", taken_at: null, width: null, height: null, ...extra });

test("an edited photo is shown the way it looks on the site, in a small size", () => {
  const p = photoPreview(photo({ caption: "Tea", taken_at: "2025-12-20T12:00:00Z", width: 4000, height: 3000, rendered_url: `${FILES}/rendered/x.jpg`, rendered_w: 2400, rendered_h: 1800 }), { name: "Home" });
  assert.equal(p.title, "Tea · my world");
  assert.equal(p.description, "December 20, 2025 · from “Home”");
  assert.deepEqual(p.openGraph.images, [{ url: small(`${FILES}/rendered/x.jpg`), alt: "Tea", width: 1200, height: 900 }]);
  assert.equal(p.openGraph.siteName, "my world");
});

test("photos without a caption still have a title", () => {
  assert.equal(photoPreview(photo(), { name: "Cats" }).title, "a photo from “Cats” · my world");
  assert.equal(photoPreview(photo(), null).title, "a photo · my world");
  assert.equal(photoPreview(photo(), null).description, "little moments, kept here");
  assert.equal(photoPreview(photo({ taken_at: "2025-12-20T12:00:00Z" }), { name: "Cats" }).description, "December 20, 2025");
});

test("small pictures keep their size, unknown sizes are left out", () => {
  assert.deepEqual(photoPreview(photo({ width: 640, height: 480 }), null).openGraph.images[0], { url: small(`${FILES}/1.jpg`), alt: "a photo", width: 640, height: 480 });
  assert.deepEqual(photoPreview(photo(), null).openGraph.images[0], { url: small(`${FILES}/1.jpg`), alt: "a photo" });
});

test("pictures from other websites stay as they are", () => {
  const there = "https://picsum.photos/id/10/2400/1600";
  assert.deepEqual(photoPreview(photo({ image_url: there, width: 2400, height: 1600 }), null).openGraph.images[0], { url: there, alt: "a photo", width: 2400, height: 1600 });
});

test("albums show their cover and how much is in them", () => {
  const p = albumPreview({ name: "Cats", count: 1, cover_image_url: `${FILES}/1.jpg`, rendered_url: `${FILES}/rendered/cover.jpg` }, "photo");
  assert.equal(p.title, "Cats · my world");
  assert.equal(p.description, "1 photo, kept here");
  assert.equal(p.openGraph.images[0].url, small(`${FILES}/rendered/cover.jpg`));
  const plain = albumPreview({ name: "Moon", count: 3, cover_image_url: `${FILES}/2.jpg`, rendered_url: null }, "astrophoto");
  assert.equal(plain.description, "3 astrophotos, kept here");
  assert.equal(plain.openGraph.images[0].url, small(`${FILES}/2.jpg`));
});

test("without a picture the general one is used", () => {
  const p = albumPreview({ name: "Empty", count: 0, cover_image_url: null, rendered_url: null }, "photo");
  assert.ok(!("openGraph" in p), "setting openGraph without images would remove the general picture");
  assert.equal(p.description, "0 photos, kept here");
  assert.deepEqual(linkPreview("x", "y", null), { title: "x · my world", description: "y" });
});
