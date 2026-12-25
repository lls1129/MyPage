// The explorer's globe, and what stands in for it when something is missing.

import { byText } from "../support/browser.mjs";
import { ids } from "../support/content.mjs";
import { brightness, inDaylight } from "../support/globe.mjs";
import { eventually, sleep } from "../support/patience.mjs";

const pictures = (p) => p.requests.map((r) => r.url).filter((u) => u.includes("/globe/")).map((u) => u.split("/").pop());

const canvas = "(()=>{const c=document.querySelector('canvas');return !!c&&c.clientWidth>300&&c.clientHeight>200})()";

async function globe({ site, tab, check, shot }) {
  const p = await tab();
  await inDaylight(p);
  await p.goto(`${site}/explore`);
  check("the globe appears", await p.until(canvas, 20000));
  check("the Earth's map is fetched, with the lights of its cities and its clouds", await eventually(() => ["earth-day-2k.webp", "earth-night-2k.webp", "earth-clouds-2k.webp"].every((f) => pictures(p).includes(f))), pictures(p));
  await sleep(700);
  check("the Moon's map isn't, yet, and nothing that is only for looking closely", !pictures(p).some((f) => /moon|4k|8k|borders/.test(f)), pictures(p));
  check("the Earth is drawn", await eventually(async () => (await brightness(p)) > 55), await brightness(p));
  await shot(p, "earth");
  await p.click("[...document.querySelectorAll('button')].find(b=>/^ ?moon/.test(b.textContent))");
  check("switching to the Moon fetches its map", await eventually(() => pictures(p).includes("moon-2k.webp")), pictures(p));
  check("the Moon is drawn", await eventually(async () => (await brightness(p)) > 80), await brightness(p));
  await shot(p, "moon");
  await p.click("[...document.querySelectorAll('button')].find(b=>/^ ?earth/.test(b.textContent))");
  await sleep(300);
  check("back on Earth nothing is fetched again", pictures(p).length === new Set(pictures(p)).size, pictures(p));
  check("browsers keep the maps for a year", /max-age=31536000, immutable/.test((await fetch(`${site}/globe/1/earth-day-2k.webp`)).headers.get("cache-control")));
  check("no errors on /explore", !p.problems.length, p.problems.slice(0, 3));
}

async function pictureFails({ site, tab, check, shot }) {
  const p = await tab();
  await inDaylight(p);
  await p.block("*/globe/*");
  await p.goto(`${site}/explore`);
  await p.until(canvas, 20000);
  await eventually(() => pictures(p).length > 0);
  check("without its maps the globe is still drawn", await eventually(async () => (await brightness(p)) > 55), await brightness(p));
  check("and the page is still the explorer", await p.evaluate("document.querySelector('h1').textContent.includes('earth + moon')"));
  await shot(p, "without-picture");
  await p.block();
  const tries = () => pictures(p).filter((f) => f === "earth-day-2k.webp").length;
  check("the map is tried again", await eventually(() => tries() > 1, 8000), pictures(p));
}

async function flat({ site, tab, check, shot }) {
  const p = await tab({ as: "admin", flat: true });
  await p.goto(`${site}/explore`);
  const map = "document.querySelector('[aria-label=\"map of the earth\"]')";
  check("without 3D there is a flat map", await p.until(`!!${map}`));
  check("3D code isn't fetched for nothing", !(await p.evaluate("!!document.querySelector('canvas')")));
  const pins = await p.evaluate(`${map}.querySelectorAll('button').length`);
  check("it has the pins", pins > 0, pins);
  await shot(p, "flat");
  await p.click(`${map}.querySelector('button')`);
  check("a pin opens its note", await p.until("/°[NS] · /.test(document.body.innerText)"));
  await shot(p, "flat-pin");
  await p.key("Escape");
  const spot = await p.evaluate(`(()=>{const r=${map}.getBoundingClientRect();return {x:r.x+r.width/4,y:r.y+r.height*0.75}})()`);
  await p.mouse("mousePressed", spot.x, spot.y);
  await p.mouse("mouseReleased", spot.x, spot.y);
  check("the admin can drop a pin on it, right where they tap", await p.until("/4[45]\\.\\d+°S · (89|90)\\.\\d+°W/.test(document.body.innerText)"), await p.evaluate("document.body.innerText.match(/\\d+\\.\\d+°[NS][^\\n]*/)?.[0]"));
  check("no errors on the flat map", !p.problems.length, p.problems.slice(0, 3));
}

/** The admin links photos to a pin. */
async function linking({ site, tab, check, db }) {
  const pin = (await db.query("insert into pins (body, type, position_x, position_y, position_z, note, photo_ids) values ('earth', 'travel', 0.1, 0.99, 0.1, 'Pier', $1) returning id", [[ids.photo(10)]])).rows[0].id;
  const p = await tab({ as: "admin", flat: true });
  await p.goto(`${site}/explore?pin=${pin}`);
  await p.click(byText("edit (1)"));
  const BOX = "document.querySelector('[data-testid=photo-picker]')";
  const chosen = `[...${BOX}.querySelectorAll('[aria-pressed=true]')].map(b=>b.dataset.pick).join()`;
  check("the photos already on a pin are marked", await p.until(`${chosen}==='${ids.photo(10)}'`), await p.evaluate(`${BOX}?.textContent`));
  check("hidden ones can be chosen for pins", await p.evaluate(`!!${BOX}.querySelector('[data-pick="${ids.photo(15)}"]')`));
  await p.click(`${BOX}.querySelector('[data-pick="${ids.photo(10)}"]')`);
  await p.fill(`${BOX}.querySelector('input')`, "tea window");
  await p.click(`${BOX}.querySelector('[data-pick="${ids.photo(1)}"]')`);
  await p.fill(`${BOX}.querySelector('input')`, "andromeda astrophoto");
  await p.click(`${BOX}.querySelector('[data-pick="${ids.astro(2)}"]')`);
  await p.click(byText("save 2", "[data-testid=photo-picker] button"));
  check("photos and astrophotos are saved", await eventually(async () => (await db.query("select photo_ids from pins where id = $1", [pin])).rows[0].photo_ids.join() === [ids.photo(1), ids.astro(2)].join()));
  check("the window closes", await p.until(`!${BOX}`));
  check("no errors while linking photos", !p.problems.length, p.problems.slice(0, 3));
}

export default (ctx) => ctx.together(globe, pictureFails, flat, linking);
