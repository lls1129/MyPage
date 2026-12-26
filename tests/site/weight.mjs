// What a visitor's phone has to download for each page. The limits sit a
// little above today's sizes: if one is passed, something that only the
// admin or another page needs has probably slipped in. (They need a few KB of
// room: GitHub's computer packs the same files a little less tightly.)

import { gzipSync } from "node:zlib";

// KB, compressed: scripts, and styles that hold up the first picture.
const LIMITS = {
  "/": [180, 25],
  "/photos": [195, 25],
  "/astronomy": [216, 25],
  "/explore": [440, 25],
  "/blog": [170, 25],
  "/bio": [170, 25],
  "/meals": [185, 25],
  "/pets": [175, 25],
  "/divination": [190, 25],
  "/games": [165, 25],
  "/games/pairs": [171, 25],
  "/games/puzzle": [168, 25],
  "/games/moons": [170, 25],
  "/games/stars": [176, 25],
  "/games/sweets": [172, 25],
  "/games/starfall": [170, 25],
  "/games/yarn": [172, 25],
  "/games/tea": [172, 25],
  "/games/longcat": [172, 25],
  "/games/quilt": [172, 25],
  "/games/naps": [172, 25],
  "/games/melody": [172, 25],
};

export default async function ({ site, tab, check }) {
  const sizes = new Map();
  const kb = async (urls) => {
    const parts = await Promise.all(
      [...new Set(urls)].map((u) => {
        if (!sizes.has(u)) sizes.set(u, fetch(u).then(async (r) => gzipSync(Buffer.from(await r.arrayBuffer())).length));
        return sizes.get(u);
      })
    );
    return Math.round(parts.reduce((a, b) => a + b, 0) / 1024);
  };
  await Promise.all(
    Object.entries(LIMITS).map(async ([page, [scripts, styles]]) => {
      const p = await tab({ phone: true, width: 390, height: 844 });
      await p.goto(site + page);
      const js = await kb(p.requests.map((r) => r.url).filter((u) => /\/_next\/static\/.*\.js/.test(u)));
      const css = await kb(await p.evaluate("[...document.querySelectorAll('link[rel=stylesheet]')].map(l=>l.href)"));
      check(`${page}: ${js} KB of scripts (at most ${scripts})`, js <= scripts, js);
      check(`${page}: ${css} KB of styles (at most ${styles})`, css <= styles, css);
    })
  );
}
