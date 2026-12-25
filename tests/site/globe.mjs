// The globe by hand: turning it, coming closer, pins that gather and part
// again, names, day and night. All of it far out in the Indian Ocean, where
// no other test has pins. It runs alone: it changes the settings for all pins,
// and drawing globes is a lot of work for a computer without a graphics chip.

import { byText, contrast } from "../support/browser.mjs";
import { brightness, inDaylight, pinCalled, spotNow, spotOf } from "../support/globe.mjs";
import { eventually, sleep } from "../support/patience.mjs";

export const alone = true;

const NOTES = ["Albatross", "Albatross, a year later", "Whales"];
const group = (n) => `document.querySelector('[data-pins="${n}"]')`;
const names = "document.querySelector('[data-names]').innerText";
const titles = (p) => p.evaluate("[...document.querySelectorAll('[data-pins] button')].map(b=>b.title)");
const label = (text) => `document.querySelector('[aria-label="${text}"]')`;
const apart = async (p, a, b) => {
  const [one, two] = [await spotNow(p, a), await spotNow(p, b)];
  return one && two ? Math.round(Math.hypot(one.x - two.x, one.y - two.y)) : 0;
};

/** Without flights and without turning by itself, so that things stay where they are. */
const calm = (p) => p.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });

const settings = ({ db }, mode, display) =>
  Promise.all(
    [["explore_pin_mode", mode], ["explore_pin_display", display], ["explore_card_photo", "always"]].map(([key, value]) =>
      db.query("insert into app_settings (key, value) values ($1, to_jsonb($2::text)) on conflict (key) do update set value = excluded.value", [key, value])
    )
  );

/** Three pins: two on the very same spot, one 180 km away. */
async function add({ db }, lat, lon, notes = NOTES) {
  const ids = [];
  for (const [i, note] of notes.entries()) {
    const [a, o] = [lat + (i === 2 ? 1 : 0), lon + (i === 2 ? 1.5 : 0)].map((d) => (d * Math.PI) / 180);
    const spot = [Math.cos(a) * Math.cos(o), Math.sin(a), -Math.cos(a) * Math.sin(o)];
    ids.push((await db.query("insert into pins (body, type, position_x, position_y, position_z, note) values ('earth', 'travel', $1, $2, $3, $4) returning id", [...spot, note])).rows[0].id);
  }
  return ids;
}

async function gathering(ctx) {
  const { site, tab, check, shot } = ctx;
  const [, , whales] = await add(ctx, -21, 83);
  const p = await tab();
  await calm(p);
  await inDaylight(p);
  await p.goto(`${site}/explore?pin=${whales}`);
  check("a link to a pin opens it", await p.until("!!document.querySelector('article')?.innerText.includes('Whales')", 20000));
  check("visitors get a postcard, without any switches", !(await p.evaluate("document.querySelector('article').querySelectorAll('[disabled],textarea').length")));
  check("the chosen pin stands alone, the others gather", await p.until(`!!${pinCalled("Whales")}&&!!${group(2)}`), await titles(p));
  await shot(p, "postcard");
  const LIST = "document.querySelector('[data-testid=pin-group]')";
  await p.evaluate(`${group(2)}.querySelector('button').focus()`); // (the postcard covers it for a mouse)
  await p.key("Enter");
  check("choosing the others puts it away, and lists all that are there", await p.until(`!document.querySelector('article')&&${LIST}?.querySelectorAll('li').length===3`), await titles(p));
  await p.key("Tab");
  check("the next tab is in the list", await p.evaluate(`${LIST}.querySelector('li button')===document.activeElement`), await p.evaluate("document.activeElement.outerHTML.slice(0,120)"));
  await p.key("Escape");
  check("and escape closes it", await p.until(`!${LIST}`));
  check("without a chosen one, all that would cover each other do", await p.until(`!!${group(3)}&&!${pinCalled("Whales")}`), await titles(p));
  const all = await p.evaluate(`${group(3)}.querySelector('button').title`);
  check("a group says what is in it", NOTES.every((n) => all.includes(n)), all);
  const { x } = await spotOf(p, all);
  check("a chosen pin comes to the middle", Math.abs(x - 640) < 40, x);
  await p.click(`${group(3)}.querySelector('button')`);
  check("tapping them comes closer, and they part", await p.until(`!!${pinCalled("Whales")}&&!${group(3)}`));
  await spotOf(p, "Whales");
  check("the sea has its name now", await p.until(`/indian ocean/i.test(${names})`), await p.evaluate(names));
  check("borders and names come only when somebody is close enough", ["names.json", "borders.bin"].every((f) => p.requests.filter((r) => r.url.endsWith(f)).length === 1), p.requests.map((r) => r.url).filter((u) => u.includes("/globe/")));
  await shot(p, "close");
  await p.click(`${group(2)}.querySelector('button')`);
  check("what is on the very same spot gets a list", await p.until(`${LIST}?.querySelectorAll('li').length===2`));
  await shot(p, "list");
  const list = await p.evaluate(`(()=>{const r=${LIST}.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  const gapNow = async () => apart(p, "Whales", await p.evaluate(`${group(2)}.querySelector('button').title`));
  const gapBefore = await gapNow();
  await p.cdp("Input.dispatchMouseEvent", { type: "mouseWheel", ...list, deltaX: 0, deltaY: -300 });
  await sleep(300);
  check("the wheel is for the list then, not for the globe", (await gapNow()) === gapBefore, [gapBefore, await gapNow()]);
  const readable = [];
  for (const theme of ["", "midnight"]) {
    await p.evaluate(`document.documentElement.dataset.theme=${JSON.stringify(theme)}`);
    await sleep(300);
    readable.push(await contrast(p, `${LIST}.querySelector('li .line-clamp-2')`));
  }
  await shot(p, "list-midnight");
  check("it can be read in the midnight style, too", readable.every((c) => c > 6), readable);
  await p.evaluate("delete document.documentElement.dataset.theme");
  await p.key("Escape");
  check("escape closes the list", await p.until(`!${LIST}`));
  // (In Safari a clicked button doesn't take the keyboard, but the box around it.)
  check("and the keyboard is where it was", await p.evaluate(`document.activeElement!==document.body&&document.activeElement.contains(${group(2)}.querySelector('button'))`));
  await p.click(`${group(2)}.querySelector('button')`);
  await p.click(byText("a year later", "[data-testid=pin-group] button"));
  check("from which one can be chosen", await p.until(`document.querySelector('article')?.innerText.includes('a year later')&&!${LIST}`));
  await p.key("Escape");
  check("escape closes the pin", await p.until("!document.querySelector('article')"));

  const two = await p.evaluate(`${group(2)}.querySelector('button').title`);
  const before = await apart(p, "Whales", two);
  await p.click(label("closer"));
  check("the buttons come closer", await eventually(async () => (await apart(p, "Whales", two)) > before * 1.15), [before, await apart(p, "Whales", two)]);
  await p.click(label("the whole globe"));
  check("and back to the whole globe", await p.until(`!${pinCalled("Whales")}`));
  check("no errors on the globe", !p.problems.length, p.problems.slice(0, 3));
}

async function byHand(ctx) {
  const { site, tab, check, db } = ctx;
  const [gull] = await add(ctx, -35, 60, ["Gull"]);
  await add(ctx, -31, 66, ["Tern"]);
  const p = await tab({ as: "admin" });
  await calm(p);
  await p.goto(`${site}/explore?pin=${gull}`);
  await p.until(label("move pin"), 20000);
  await p.click(label("close"));
  await p.until(`!${label("move pin")}`);
  const start = await spotOf(p, "Gull");
  const count = async () => (await db.query("select count(*)::int as n from pins where note = '' and removed_at is null")).rows[0].n;
  const [pinsBefore] = [await count()];

  // On the pin itself, which is above its spot.
  const [x, y] = [start.x, start.y - 26];
  await p.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await p.mouse("mousePressed", x, y);
  for (let i = 1; i <= 10; i++) {
    await p.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + i * 12, y, button: "left", buttons: 1 });
    await sleep(25);
  }
  await p.mouse("mouseReleased", x + 120, y);
  const dragged = await spotOf(p, "Gull");
  check("a drag that begins on a pin turns the globe", dragged.x - start.x > 25, [start, dragged]);
  check("and neither opens it nor drops a new one", !(await p.evaluate(`!!${label("move pin")}||!!${byText("✓ save", "button")}`)) && (await count()) === pinsBefore);

  await p.evaluate("document.querySelector('[data-globe]').focus()");
  await p.key("ArrowRight");
  const turned = await spotOf(p, "Gull");
  check("so do the arrow keys", turned.x < dragged.x - 60, [dragged, turned]);
  await p.key("ArrowLeft");
  const back = await spotOf(p, "Gull");

  const wide = await apart(p, "Gull", "Tern");
  const scrolled = await p.evaluate("scrollY");
  await p.cdp("Input.dispatchMouseEvent", { type: "mouseWheel", x: back.x, y: back.y - 26, deltaX: 0, deltaY: -400 });
  check("the wheel comes closer, also above a pin", await eventually(async () => (await apart(p, "Gull", "Tern")) > wide * 1.1), [wide, await apart(p, "Gull", "Tern")]);

  check("and the page doesn't scroll along", scrolled > 0 && (await p.evaluate("scrollY")) === scrolled, [scrolled, await p.evaluate("scrollY")]);

  // Nobody has to use a mouse.
  await p.evaluate(`${pinCalled("Gull")}.focus()`);
  await p.key("Enter");
  check("pins can be opened with the keyboard", await p.until(`document.querySelector('textarea')?.value==='Gull'`));
  await p.fill("document.querySelector('textarea')", "Gull on a pole");
  await p.key("Escape");
  check("escape leaves the note, which saves it", await eventually(async () => (await db.query("select note from pins where id = $1", [gull])).rows[0].note === "Gull on a pole") && (await p.evaluate("!!document.querySelector('textarea')")));
  await p.key("Escape");
  check("and then closes the pin", await p.until("!document.querySelector('textarea')"));
  check("no errors by hand", !p.problems.length, p.problems.slice(0, 3));
}

/** Pins on the side one doesn't see. */
async function farSide(ctx) {
  const { site, tab, check, db } = ctx;
  const [lost] = await add(ctx, 42, -140, ["Lost"]); // opposite the one below
  await add(ctx, -42, 40, ["Found"]);
  const p = await tab({ as: "admin" });
  await calm(p);
  await p.goto(`${site}/explore?pin=${lost}`);
  await p.until(label("move pin"), 20000);
  const seen = (name) => `(m=>!!m&&!m.hasAttribute('data-behind')&&+getComputedStyle(m).opacity>0.5)(${pinCalled(name)}?.closest('[data-pins]'))`;
  check("the far side of the globe is out of sight", (await p.until(seen("Lost"))) && !(await p.evaluate(seen("Found"))));
  await p.click(label("move pin"));
  await p.evaluate("document.querySelector('[data-globe]').focus()");
  for (let i = 0; i < 13; i++) await p.key("ArrowRight"); // half around
  await p.until(`!${seen("Lost")}`);
  const middle = await p.evaluate("(()=>{const r=document.querySelector('[data-globe]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2+60}})()");
  await p.mouse("mousePressed", middle.x, middle.y);
  await p.mouse("mouseReleased", middle.x, middle.y);
  const moved = await eventually(async () => {
    const { position_x: x, position_z: z } = (await db.query("select position_x, position_z from pins where id = $1", [lost])).rows[0];
    const lon = (Math.atan2(-z, x) * 180) / Math.PI;
    return lon > 0 && lon < 90 && Math.round(lon);
  });
  check("a pin can be moved to the other side", moved);
  check("where one sees it at once", await p.until(seen("Lost")));
  await p.click(label("close"));

  // The keyboard goes through all of them.
  await p.evaluate("document.querySelector('[data-globe]').focus()");
  for (let i = 0; i < 13; i++) await p.key("ArrowRight");
  check("they are behind now", await p.until(`!${seen("Found")}`));
  const there = `document.activeElement===${pinCalled("Found")}`;
  for (let i = 0; i < 40 && !(await p.evaluate(there)); i++) await p.key("Tab");
  check("with the keyboard one gets there, and the globe turns", (await p.evaluate(there)) && (await p.until(seen("Found"))));
  check("no errors on the far side", !p.problems.length, p.problems.slice(0, 3));
}

/** Big and small screens, fast and slow computers. */
async function sizes({ site, tab, check }) {
  const maps = (p) => p.requests.map((r) => r.url.match(/earth-(night|clouds)-\dk/)?.[0]).filter(Boolean);
  const big = await tab({ width: 1900, height: 1750 });
  await calm(big);
  await big.goto(`${site}/explore`);
  await big.until("!!document.querySelector('[data-pins]')", 20000);
  check("a globe of this size does with the small maps", (await eventually(() => maps(big).length === 2)) && maps(big).every((m) => m.endsWith("2k")), maps(big));
  await big.click(label("fullscreen"));
  check("a bigger one gets sharper city lights and clouds", await eventually(() => ["earth-night-4k", "earth-clouds-4k"].every((m) => maps(big).includes(m)), 20000), maps(big));

  const slow = await tab();
  await calm(slow);
  // As in a browser without a graphics chip.
  await slow.cdp("Page.addScriptToEvaluateOnNewDocument", {
    source: "{const o=WebGL2RenderingContext.prototype.getParameter;WebGL2RenderingContext.prototype.getParameter=function(n){return n===37446?'SwiftShader':o.call(this,n)}}",
  });
  await slow.goto(`${site}/explore`);
  const dots = "(c=>c&&Math.round(c.width/c.clientWidth*100)/100)(document.querySelector('[data-globe] canvas'))";
  check("a slow computer draws fewer points", await slow.until(`${dots}===0.6`, 20000), await slow.evaluate(dots));
  for (const step of ["closer", "closer", "the whole globe"]) {
    await slow.click(label(step));
    await sleep(200);
  }
  check("and it stays at that", (await slow.evaluate(dots)) === 0.6, await slow.evaluate(dots));
}

async function dayAndNight({ site, tab, check, shot }) {
  const p = await tab();
  // Writes down where the pins are, each time they move.
  await p.cdp("Page.addScriptToEvaluateOnNewDocument", {
    source: "window.places=new Set();window.frames_=0;(function look(){frames_++;const m=[...document.querySelectorAll('[data-pins]')].map(m=>m.style.transform).join();if(m)places.add(m);requestAnimationFrame(look)})()",
  });
  await p.goto(`${site}/explore`);
  check("the globe turns slowly by itself", await p.until("places.size>8", 20000), await p.evaluate("places.size"));
  await calm(p);
  // (A slow computer may draw only one picture in that time, which says nothing.)
  const rests = () => eventually(async () => { await p.evaluate("(places.clear(),frames_=0)"); await p.until("frames_>5"); return (await p.evaluate("places.size")) === 1; });
  check("but not for somebody who prefers less motion", await rests());
  await p.evaluate("document.querySelector('[data-globe]').focus()");
  await p.key("ArrowRight");
  await p.until("places.size>1");
  await sleep(400);
  const steps = await p.evaluate("places.size");
  check("and then it doesn't fly either", steps === 2, steps);

  const SWITCH = label("daylight everywhere");
  check("day and night are as they are now", (await p.evaluate(`${SWITCH}.getAttribute('aria-pressed')`)) === "false");
  await p.click(SWITCH);
  check("or it is day everywhere", await eventually(async () => (await brightness(p)) > 55), await brightness(p));
  await shot(p, "daylight");
  await p.goto(`${site}/explore`);
  check("the browser remembers that", await p.until(`${SWITCH}?.getAttribute('aria-pressed')==='true'`, 20000));
  check("no errors by day or night", !p.problems.length, p.problems.slice(0, 3));
}

async function withFingers(ctx) {
  const { site, tab, check, shot } = ctx;
  const [ship] = await add(ctx, -50, 75, ["Ship"]);
  await add(ctx, -38, 92, ["Island"]);
  const p = await tab({ phone: true, width: 390, height: 844 });
  await calm(p);
  await inDaylight(p);
  await p.goto(`${site}/explore?pin=${ship}`);
  check("phone: the postcard fits the picture", await p.until("(()=>{const a=document.querySelector('article')?.getBoundingClientRect(),g=document.querySelector('[data-globe]')?.getBoundingClientRect();return !!a&&a.left>=g.left&&a.right<=g.right&&a.top>=g.top&&a.bottom<=g.bottom})()", 20000));
  await shot(p, "phone");
  await p.click(label("close"));
  const { x, y } = await spotOf(p, "Ship");
  const before = await apart(p, "Ship", "Island");
  const fingers = (type, gap) => p.cdp("Input.dispatchTouchEvent", { type, touchPoints: gap ? [{ x: x - gap, y: y + 60, id: 0 }, { x: x + gap, y: y + 60, id: 1 }] : [] });
  await fingers("touchStart", 30);
  for (let gap = 34; gap <= 70; gap += 4) {
    await fingers("touchMove", gap);
    await sleep(25);
  }
  await fingers("touchEnd", 0);
  check("phone: two fingers come closer", await eventually(async () => (await apart(p, "Ship", "Island")) > before * 1.2), [before, await apart(p, "Ship", "Island")]);
  check("phone: the page itself stayed as it was", await p.evaluate("visualViewport.scale===1&&document.documentElement.scrollWidth<=390"));
  check("phone: no errors", !p.problems.length, p.problems.slice(0, 3));
}

/** The other way to show pins, which is how the site starts out. */
async function asDots(ctx) {
  const { site, tab, check, shot } = ctx;
  const [lamp] = await add(ctx, 10, 60, ["Lamp", "Lamp again"]);
  const p = await tab();
  await calm(p);
  await p.goto(`${site}/explore?pin=${lamp}`);
  const PANEL = "document.querySelector('article')";
  check("as dots: the note is below the globe", await p.until(`${PANEL}?.innerText.includes('Lamp')&&${PANEL}.getBoundingClientRect().top>=document.querySelector('[data-testid=globe]').getBoundingClientRect().bottom`, 20000));
  await p.click(label("close"));
  check("as dots: a group shows how many there are", await p.until(`${group(2)}?.innerText.trim().startsWith('2')`), await titles(p));
  await shot(p, "dots");
  check("no errors with dots", !p.problems.length, p.problems.slice(0, 3));
}

export default async function (ctx) {
  await settings(ctx, "popup", "card");
  await ctx.together(gathering, withFingers);
  await ctx.together(byHand, dayAndNight);
  await ctx.together(farSide, sizes);
  await settings(ctx, "panel", "dot");
  await ctx.together(asDots);
}
