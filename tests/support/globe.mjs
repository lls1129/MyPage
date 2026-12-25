// For looking at the globe on /explore from the outside.

import sharp from "sharp";
import { eventually, sleep } from "./patience.mjs";

/** The globe shows daylight everywhere, whatever time it is. Before `goto`. */
export const inDaylight = (p) =>
  p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "try{localStorage.getItem('explore:daylight')??localStorage.setItem('explore:daylight','1')}catch{}" });

/** A pin (or a group of them) by what it is called, as JavaScript. */
export const pinCalled = (name) => `[...document.querySelectorAll('[data-pins] button')].find(b=>b.title===${JSON.stringify(name)})`;

/** Where the spot of a pin is in the window, now; undefined if it's on the far side. */
export const spotNow = (p, name) =>
  p.evaluate(`(()=>{const m=${pinCalled(name)}?.closest('[data-pins]');if(!m||m.style.visibility==='hidden')return;const r=m.getBoundingClientRect();return {x:r.x,y:r.y}})()`);

/** The same, once the globe has come to rest. */
export async function spotOf(p, name) {
  await p.evaluate("document.querySelector('[data-globe]')?.scrollIntoView({block:'center',behavior:'instant'})");
  let before = null;
  const still = await eventually(async () => {
    const now = await spotNow(p, name);
    const same = now && before && Math.hypot(now.x - before.x, now.y - before.y) < 0.3;
    before = now;
    if (!same) await sleep(150);
    return same && now;
  }, 20000);
  if (!still) throw new Error(`the globe doesn't show “${name}”, or it doesn't come to rest`);
  return still;
}

/** Average brightness (0 to 255) of the middle of the globe. Space is near 25. */
export async function brightness(p) {
  const { x, y, width, height } = await p.evaluate("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height}})()");
  const clip = { x: x + width / 2 - 100, y: y + height / 2 - 100, width: 200, height: 200, scale: 1 };
  const { data } = await p.cdp("Page.captureScreenshot", { format: "png", clip });
  const { channels } = await sharp(Buffer.from(data, "base64")).stats();
  return Math.round((channels[0].mean + channels[1].mean + channels[2].mean) / 3);
}
