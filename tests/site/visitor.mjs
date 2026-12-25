// What a visitor can do, on a computer.

import { byText } from "../support/browser.mjs";

const TILE = "[...document.querySelectorAll('button[aria-label]')].filter(e=>e.querySelector('img')&&e.getClientRects().length)";
const BOX = "document.querySelector('[role=dialog][aria-modal=true]')";
const PICTURES = `[...${BOX}.querySelectorAll('img')].map(i=>i.src).join()`;

export default async function ({ site, tab, check }) {
  const p = await tab();

  // photos
  check("photos page loads", await p.goto(`${site}/photos`));
  check("photos show", (await p.evaluate(`${TILE}.length`)) >= 8);
  check("pictures load", await p.until(`${TILE}.slice(0,3).every(e=>e.querySelector('img').naturalWidth>0)`));
  check("hidden photos and albums stay out of sight", await p.evaluate("!/Only for me|Secret/.test(document.documentElement.outerHTML)"));
  // (In an album: on /photos other parts of the tests upload videos meanwhile.)
  await p.goto(`${site}/photos/album/cats`);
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
  await p.click("[...document.querySelectorAll('button[aria-label=\"change the site\\'s style\"]')].filter(e=>e.getClientRects().length)[0]");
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

  check("no errors in the browser console", p.problems.length === 0, p.problems.slice(0, 4));
}
