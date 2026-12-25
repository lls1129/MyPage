// Every public page opens without errors, and fits a phone's screen.

import sharp from "sharp";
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

/** On a tablet the menu's tabs need all the room there is. */
async function tablet({ site, tab, check }) {
  const row = "[...document.querySelectorAll('nav ul')].find(e=>e.getClientRects().length)";
  const sideways = await tab({ as: "admin", width: 1024, height: 768 });
  await sideways.goto(`${site}/pets`);
  check("tablet: all tabs fit, for the admin too", await sideways.until(`${row}.scrollWidth<=${row}.clientWidth`), await sideways.evaluate(`${row}.scrollWidth-${row}.clientWidth`));
  // Upright they don't, and the row scrolls.
  const upright = await tab({ width: 768, height: 1024 });
  await upright.goto(`${site}/pets`);
  const inView = `(u=>{const r=u.getBoundingClientRect(),t=u.querySelector('[aria-current]').getBoundingClientRect();return t.left>=r.left&&t.right<=r.right})(${row})`;
  check("tablet, upright: the tab of the open page is in view", await upright.until(inView));
  // The dot on "new" comes a moment later and makes the row wider.
  await upright.evaluate("localStorage.removeItem('mw_seen_new')");
  await upright.goto(`${site}/pets`);
  await sleep(600);
  check("and stays there when the dot on “new” appears", await upright.evaluate(inView), await upright.evaluate(`[${row}.scrollLeft,${row}.scrollWidth-${row}.clientWidth]`));
}

/** The flower in the tab, in bookmarks and on a phone's home screen. */
async function icons({ site, check }) {
  const get = async (address) => {
    const r = await fetch(new URL(address, site));
    return { ok: r.ok, type: r.headers.get("content-type") ?? "", body: Buffer.from(await r.arrayBuffer()) };
  };
  const page = await (await fetch(`${site}/blog`)).text();
  const link = (what) => (new RegExp(`<link rel="${what}"[^>]*href="([^"]+)"`).exec(page) ?? [])[1];
  check("pages name an icon", [...page.matchAll(/<link rel="icon"/g)].length === 2 && !!link("icon"));
  const [tabIcon, old, phoneIcon, manifest] = await Promise.all([get("/icon.svg"), get("/favicon.ico"), get(link("apple-touch-icon")), get(link("manifest"))]);
  check("the tab has it", tabIcon.ok && tabIcon.type.includes("svg") && old.ok && old.body.readUInt16LE(4) === 3, tabIcon.type);
  const size = async (png) => sharp(png).stats().then(async (s) => `${(await sharp(png).metadata()).width} ${s.isOpaque}`);
  check("a phone's home screen has it, without see-through parts", (await size(phoneIcon.body)) === "180 true");
  const { name, icons } = JSON.parse(manifest.body.toString());
  check("with the site's name", name === "my world" && icons.length === 3);
  for (const icon of icons) check(`${icon.purpose ?? "any"} ${icon.sizes}`, `${(await size((await get(icon.src)).body))}` === `${parseInt(icon.sizes)} true`);
}

export default async function (ctx) {
  await ctx.together(open, phone, tablet, icons);
  const { site, check } = ctx;
  const status = async (path) => (await fetch(site + path, { redirect: "manual" })).status;
  check("an unknown address says not found", (await status("/nowhere")) === 404);
  check("a hidden album says not found", (await status("/photos/album/secret")) === 404);
  check("a hidden astrophoto says not found", (await status(`/astronomy/photo/${ids.astro(4)}`)) === 404);
  check("a hidden pet says not found", (await status(`/pets/${ids.pets.shy}`)) === 404);
  check("pictures from other websites are refused", (await status(`/_next/image?url=${encodeURIComponent("https://example.com/a.jpg")}&w=640&q=75`)) === 400);
}
