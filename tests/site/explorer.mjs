// The explorer's globe, and what stands in for it when something is missing.

import sharp from "sharp";
import { byText } from "../support/browser.mjs";
import { ids } from "../support/content.mjs";
import { eventually, sleep } from "../support/patience.mjs";

const pictures = (p) => p.requests.map((r) => r.url).filter((u) => u.includes("/textures/")).map((u) => u.split("/").pop());

/** Average brightness of the middle of the globe's box (space is near 25). */
async function brightness(p) {
  const { x, y, width, height } = await p.evaluate("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height}})()");
  const clip = { x: x + width / 2 - 100, y: y + height / 2 - 100, width: 200, height: 200, scale: 1 };
  const { data } = await p.cdp("Page.captureScreenshot", { format: "png", clip });
  const { channels } = await sharp(Buffer.from(data, "base64")).stats();
  return Math.round((channels[0].mean + channels[1].mean + channels[2].mean) / 3);
}
const canvas = "(()=>{const c=document.querySelector('canvas');return !!c&&c.clientWidth>300&&c.clientHeight>200})()";

async function globe({ site, tab, check, shot }) {
  const p = await tab();
  await p.goto(`${site}/explore`);
  check("the globe appears", await p.until(canvas, 20000));
  check("the Earth's picture is fetched", await eventually(() => pictures(p).includes("earth.webp")), pictures(p));
  await sleep(700);
  check("the Moon's picture isn't, yet", !pictures(p).includes("moon.webp"), pictures(p));
  check("the Earth is drawn", (await brightness(p)) > 30, await brightness(p));
  await shot(p, "earth");
  await p.click(byText("🌙 moon", "button"));
  check("switching to the Moon fetches its picture", await eventually(() => pictures(p).includes("moon.webp")), pictures(p));
  await sleep(700);
  check("the Moon is drawn", (await brightness(p)) > 80, await brightness(p));
  await shot(p, "moon");
  await p.click(byText("🌍 earth", "button"));
  await sleep(300);
  check("back on Earth nothing is fetched again", pictures(p).filter((f) => f === "earth.webp").length === 1, pictures(p));
  check("no errors on /explore", !p.problems.length, p.problems.slice(0, 3));
}

async function pictureFails({ site, tab, check, shot }) {
  const p = await tab();
  await p.block("*/textures/*");
  await p.goto(`${site}/explore`);
  await p.until(canvas, 20000);
  await eventually(() => pictures(p).length > 0);
  await sleep(700);
  check("without its picture the globe is still drawn", (await brightness(p)) > 30, await brightness(p));
  check("and the page is still the explorer", await p.evaluate("document.querySelector('h1').textContent.includes('earth + moon')"));
  await shot(p, "without-picture");
  await p.block();
  check("the picture is tried again", await eventually(() => pictures(p).length > 1, 8000), pictures(p));
}

async function flat({ site, tab, check, shot }) {
  const p = await tab({ as: "admin" });
  await p.cdp("Page.addScriptToEvaluateOnNewDocument", {
    source: "const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return /webgl/.test(k)?null:get.call(this,k,...a)}",
  });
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

export default (ctx) => ctx.together(globe, pictureFails, flat);
