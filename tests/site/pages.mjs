// Every public page opens without errors, and fits a phone's screen.

import { ids } from "../support/content.mjs";
import { sleep } from "../support/patience.mjs";

export const PAGES = [
  "/", "/photos", "/photos/album/cats", "/photos/favorites", "/astronomy", "/astronomy/album/moon",
  `/astronomy/photo/${ids.astro(1)}`, "/meals", "/pets", `/pets/${ids.pets.miso}`, "/divination", "/bio",
  "/blog", "/blog/staying-soft", "/whats-new", "/login", "/search?q=cat",
];

async function open({ site, tab, check }) {
  const p = await tab();
  for (const page of PAGES) {
    p.problems.length = 0;
    const ready = await p.goto(site + page);
    await sleep(250);
    check(`no errors on ${page}`, ready && !p.problems.length, ready ? p.problems.slice(0, 3) : "never became usable");
  }
}

async function phone({ site, tab, check }) {
  const p = await tab({ width: 390, height: 844, phone: true });
  await p.goto(`${site}/`);
  await p.click("document.querySelector('button[aria-label=\"open menu\"]')");
  check("phone: the menu opens", await p.until("!!document.querySelector('aside button[aria-label=\"close menu\"]')"));
  await p.click("document.querySelector('aside a[href=\"/photos\"]')");
  check("phone: a menu link goes there and closes the menu", await p.until("location.pathname==='/photos'&&!document.querySelector('aside button[aria-label=\"close menu\"]')"));
  check("phone: the page scrolls again after that", await p.until("getComputedStyle(document.body).overflow!=='hidden'"));
  for (const page of [...PAGES, "/explore"]) {
    await p.goto(site + page);
    await sleep(100);
    const w = await p.evaluate("document.documentElement.scrollWidth");
    check(`phone: ${page} fits the screen`, w <= 390, `it is ${w} px wide`);
  }
  check("phone: no errors", p.problems.length === 0, p.problems.slice(0, 4));
}

export default async function (ctx) {
  await ctx.together(open, phone);
  const { site, check } = ctx;
  const status = async (path) => (await fetch(site + path, { redirect: "manual" })).status;
  check("an unknown address says not found", (await status("/nowhere")) === 404);
  check("a hidden album says not found", (await status("/photos/album/secret")) === 404);
  check("a hidden astrophoto says not found", (await status(`/astronomy/photo/${ids.astro(4)}`)) === 404);
  check("a hidden pet says not found", (await status(`/pets/${ids.pets.shy}`)) === 404);
  check("pictures from other websites are refused", (await status(`/_next/image?url=${encodeURIComponent("https://example.com/a.jpg")}&w=640&q=75`)) === 400);
}
