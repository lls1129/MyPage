// What a visitor can do, on a computer, and in the photos with a finger.

import { byText } from "../support/browser.mjs";
import { sleep } from "../support/patience.mjs";

const TILE = "[...document.querySelectorAll('button[aria-label]')].filter(e=>e.querySelector('img')&&e.getClientRects().length)";
const BOX = "document.querySelector('[role=dialog][aria-modal=true]')";
const PICTURES = `[...${BOX}.querySelectorAll('img')].map(i=>i.src).join()`;

const onAComputer = async ({ site, tab, check }) => {
  const p = await tab();

  // photos
  check("photos page loads", await p.goto(`${site}/photos`));
  check("photos show", (await p.evaluate(`${TILE}.length`)) >= 8);
  check("hidden photos and albums stay out of sight", await p.evaluate("!/Only for me|Secret/.test(document.documentElement.outerHTML)"));
  // (In an album: on /photos other parts of the tests upload and delete things meanwhile.)
  await p.goto(`${site}/photos/album/cats`);
  check("pictures load", await p.until(`${TILE}.slice(0,3).every(e=>e.querySelector('img').naturalWidth>0)`));
  await p.click(`${TILE}[0]`);
  check("a photo opens large", await p.until(`!!${BOX}`));
  const first = await p.evaluate(PICTURES);
  await p.key("ArrowRight");
  check("arrow key shows the next photo", await p.until(`${PICTURES}!==${JSON.stringify(first)}`));
  await p.click(byText("favourite", "[role=dialog] button"));
  check("♡ keeps a favourite", await p.until("JSON.parse(localStorage.getItem('mw_favs')||'[]').length===1"));
  await p.evaluate("document.activeElement.blur()");
  await p.key(" ");
  check("space starts the slideshow", await p.until(`!!${byText("pause", "[role=dialog] button")}`, 4000));
  await p.key(" ");
  check("space pauses it", await p.until(`!!${byText("▶ slideshow", "[role=dialog] button")}`, 4000));
  await p.key("Escape");
  check("escape closes the photo", await p.until(`!${BOX}`));
  await p.goto(`${site}/photos/favorites`);
  check("the favourites page shows it", await p.until("document.querySelectorAll('[data-testid=favorites-grid] img').length===1"));

  // quick jump
  await p.key("k", 4);
  check("⌘K opens quick jump", await p.until("!!document.querySelector('[data-testid=command-palette]')"));
  await p.type("astronomy");
  await p.until("document.querySelector('[data-testid=command-palette]').textContent.toLowerCase().includes('astronomy')");
  await p.key("Enter");
  check("quick jump goes there", await p.until("location.pathname==='/astronomy'"));

  // style
  await p.click("[...document.querySelectorAll('button[aria-label=\"change the site’s style\"]')].filter(e=>e.getClientRects().length)[0]");
  check("style picker opens", await p.until("!!document.querySelector('[data-testid=style-panel]')"));
  await p.click(byText("midnight", "[data-testid=style-panel] button"));
  check("the theme changes", await p.until("document.documentElement.dataset.theme==='midnight'"));
  await p.click(byText("petals", "[data-testid=style-panel] button"));
  check("petals start falling", await p.until("!!document.querySelector('[data-testid=effects-layer]')"));
  await p.goto(`${site}/bio`);
  check("the theme is still there on the next page", (await p.evaluate("document.documentElement.dataset.theme")) === "midnight");

  // search
  await p.goto(`${site}/search`);
  await p.click("document.querySelector('main input[name=q], form[role=search] input[name=q]')");
  await p.type("moonrise");
  await p.key("Enter");
  check("search finds a photo by its caption", await p.until("location.search.includes('q=moonrise') && !!document.querySelector('main img[alt=\"Moonrise over the hills\"]')"));

  const words = "document.querySelector('main input[name=q]')";
  const album = (slug) => `document.querySelector('main a[href$="/album/${slug}"]')`;
  await p.fill(words, "moon");
  await p.key("Enter");
  check("an album of astrophotos by its name", await p.until(`${album("moon")}?.textContent.includes('1 astrophoto')`), await p.evaluate(`${album("moon")}?.textContent`));
  await p.fill(words, "CATS");
  await p.key("Enter");
  check("and an album of photos", await p.until(`/Cats.*4 photos/.test(${album("cats")}?.textContent)&&${album("cats")}.querySelector('img')?.naturalWidth>0`), await p.evaluate(`${album("cats")}?.textContent`));
  await p.click(album("cats"));
  check("which opens from there", await p.until(`location.pathname==='/photos/album/cats'&&${TILE}.length===4`));

  // blog
  await p.click("[...document.querySelectorAll('nav a[href=\"/blog\"]')].filter(e=>e.getClientRects().length)[0]");
  check("the menu goes to the blog", await p.until("location.pathname==='/blog'"));
  await p.click("[...document.querySelectorAll('a[href^=\"/blog/\"]')].filter(e=>e.getClientRects().length&&!e.href.includes('rss'))[0]");
  check("a post opens with its reading bar", await p.until("location.pathname.startsWith('/blog/')&&!!document.querySelector('[data-testid=reading-progress]')"));
  await p.evaluate("history.back()");
  check("back returns to the list", await p.until("location.pathname==='/blog'"));

  // (Another part of the tests gives an album a new cover meanwhile, and the old picture goes.)
  const problems = p.problems.filter((t) => !t.includes("/photos/rendered/album/"));
  check("no errors in the browser console", !problems.length, problems.slice(0, 4));
};

/** Fingers go from here to there: [[x, y], [x, y]] each. */
async function drag(p, ...fingers) {
  await move(p, fingers);
  await sleep(700); // until the pictures have come to rest
}
async function move(p, fingers) {
  const at = (share) => fingers.map(([a, b]) => ({ x: a[0] + (b[0] - a[0]) * share, y: a[1] + (b[1] - a[1]) * share }));
  const touch = (type, touchPoints) => p.cdp("Input.dispatchTouchEvent", { type, touchPoints });
  await touch("touchStart", at(0));
  for (let i = 1; i <= 8; i++) {
    await touch("touchMove", at(i / 8));
    await sleep(25);
  }
  await touch("touchEnd", []);
}

const withAFinger = async ({ site, tab, check, shot }) => {
  const p = await tab({ phone: true, width: 390, height: 844 });
  await p.goto(`${site}/photos/album/cats`);
  await p.click(`${TILE}[0]`);
  await p.until(`!!${BOX}`);
  const number = () => p.evaluate(`${BOX}?.innerText.match(/(\\d+) of 4 · swipe to browse/)?.[1]`);
  check("on a phone it says that one can swipe", (await number()) === "1", await p.evaluate(`${BOX}?.innerText.slice(-60)`));
  const seen = [];
  const drags = [
    [[300, 300], [80, 310]], // to the left: the next one
    [[300, 300], [80, 310]],
    [[80, 300], [300, 310]], // back
    [[230, 300], [195, 302]], // too little
    [[200, 300], [215, 480]], // down
  ];
  for (const way of drags) {
    await drag(p, way);
    seen.push(await number());
  }
  check("a swipe brings the next photo or the one before, a small move or one downwards doesn't", seen.join() === "2,3,2,2,2", seen);
  for (const left of [1, 0]) {
    await move(p, [[[300, 300], [80, 310]]]);
    await sleep(left ? 220 : 700);
  }
  check("somebody in a hurry can swipe again at once", (await number()) === "4", await number());
  await drag(p, [[150, 300], [60, 300]], [[240, 300], [330, 300]]);
  const zoom = await p.evaluate("visualViewport.scale");
  await drag(p, [[300, 300], [80, 310]]);
  check("two fingers zoom, and then one moves the picture around", zoom > 1.2 && (await number()) === "4", [zoom, await number()]);
  await shot(p, "swiped");
  check("nothing is out of place afterwards", await p.evaluate(`!${BOX}.querySelector('[style*=translate]')&&!${BOX}.getAnimations({subtree:true}).length`));
  await p.goto(`${site}/photos/album/cats`); // (zoomed in, ✕ is out of sight)
  const bars = () => p.evaluate("document.querySelector('meta[name=theme-color]').content");
  const page = await bars();
  await p.click(`${TILE}[0]`);
  await p.until(`!!${BOX}`);
  const open = await bars();
  await p.click(`${BOX}.querySelector('[aria-label=close]')`);
  await p.until(`!${BOX}`);
  check("the phone's own bars go dark with the viewer", open === "#0F0D2E" && page !== open && (await bars()) === page, [page, open, await bars()]);
  check("no errors with a finger", !p.problems.length, p.problems.slice(0, 4));
};

export default async (ctx) => {
  await Promise.all([onAComputer(ctx), withAFinger(ctx)]);
};
