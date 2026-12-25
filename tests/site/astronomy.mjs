// Tonight's sky for different places: forecast hours, sky brightness.

import { eventually, sleep } from "../support/patience.mjs";

const PLACES = {
  "Santa Clara": { lat: 37.3541, lon: -121.9552, tz: "America/Los_Angeles" },
  Tokyo: { lat: 35.6895, lon: 139.6917, tz: "Asia/Tokyo" },
  "New York": { lat: 40.7128, lon: -74.006, tz: "America/New_York" },
};
const link = (site, name, more = "") => {
  const { lat, lon, tz } = PLACES[name];
  return `${site}/astronomy?lat=${lat}&lon=${lon}&tz=${encodeURIComponent(tz)}&name=${encodeURIComponent(name)}${more}`;
};
/** "9pm" */
const clock = (ms, zone) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", hour12: true, timeZone: zone }).replace(/\s/g, "").toLowerCase();
const hour24 = (label) => (parseInt(label) % 12) + (/pm/i.test(label) ? 12 : 0);
const SKY = "document.querySelector('[data-testid=sky-map]')";
const text = (html) => html.replace(/<!-- -->/g, "").replace(/&#x27;/g, "'");

export default async function (ctx) {
  await ctx.together(forecast, brightness, picker, map, mapByDay, moving, months);
}

/** The stand-in forecast's humidity is 40 + the hour on the clock there. */
async function forecast({ site, check }) {
  for (const name of Object.keys(PLACES)) {
    const before = Date.now();
    const html = text(await (await fetch(link(site, name))).text());
    const heads = [...html.matchAll(/<th scope="col"[^>]*>(?:<[^>]+>)*(\d+[ap]m)/g)].map((m) => m[1]);
    const row = html.match(/<tr data-row="humid"[^>]*>(.*?)<\/tr>/s)?.[1] ?? "";
    const cells = [...row.matchAll(/<td[^>]*>(?:<[^>]+>)*(\d+)/g)].map((m, i) => ({ label: heads[i], value: +m[1] }));
    const wrong = cells.filter((c) => c.value !== 40 + hour24(c.label));
    check(`${name}: the forecast covers two days`, cells.length === 49, cells.length);
    check(`${name}: every hour shows its own forecast`, cells.length && !wrong.length, wrong.slice(0, 3));
    const now = [before, Date.now()].map((ms) => clock(ms, PLACES[name].tz));
    check(`${name}: it starts with the running hour`, now.includes(cells[0]?.label), [cells[0]?.label, now]);
  }
}

/** The stand-in atlas stores the same value everywhere in a file: 100 + 20 × the last digit of its column. */
const expected = (lon) => {
  const column = Math.floor((((lon + 180) % 360) + 360) % 360 / 5) + 1;
  const times = 1 + (5 / 195) * (Math.exp(0.0195 * (100 + 20 * (column % 10))) - 1);
  return { mag: (22 - 2.5 * Math.log10(times)).toFixed(1), times: times.toFixed(1) };
};

async function brightness({ site, check }) {
  for (const name of ["Santa Clara", "Tokyo"]) {
    const html = text(await (await fetch(link(site, name))).text());
    const want = expected(PLACES[name].lon);
    check(`${name}: the sky brightness is looked up`, html.includes(`here · ${want.mag} mag/arcsec²`), want);
    check(`${name}: and explained`, html.includes(`city lights make the sky here ${want.times}× as bright as a natural night`), want);
  }
  const own = text(await (await fetch(link(site, "Tokyo", "&sky=4"))).text());
  check("a visitor's own estimate comes first", own.includes("bortle 4 · rural / suburban transition — naked eye") && !own.includes("city lights make the sky"));
  // New York's file is missing in the stand-in.
  const none = text(await (await fetch(link(site, "New York"))).text());
  check("without an answer the page still works", none.includes("not known here") && none.includes("deep sky"));
  const arctic = await (await fetch(`${site}/astronomy?lat=78.2&lon=15.6&tz=Arctic%2FLongyearbyen&name=Svalbard`)).text();
  check("places outside the atlas work too", arctic.includes("not known here"));
  check("the atlas is credited", none.includes("djlorenz.github.io") && none.includes("David Lorenz"));
}

/** A place at 35° north where the Sun is highest, or lowest, just now. */
function placeWhere(what) {
  const now = new Date();
  const lon = ((((what === "noon" ? 12 : 24) - now.getUTCHours() - now.getUTCMinutes() / 60) * 15 + 540) % 360) - 180;
  const hours = Math.round(lon / 15);
  return { lat: 35, lon, tz: hours ? `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}` : "Etc/GMT" };
}
const slider = "document.querySelector('[aria-label=\"time of night\"]')";
const shown = `${SKY}.getAttribute('aria-label')`;
const button = (name) => `[...document.querySelectorAll('button')].find(b=>b.textContent.includes(${JSON.stringify(name)}))`;
/** Goes straight up from the middle, to the north, until something has this name. */
async function findTo(p, name) {
  const r = await p.evaluate(`(()=>{const r=${SKY}.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,r:r.width/2}})()`);
  for (let far = 0; far < r.r; far += 5) {
    await p.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x, y: r.y - far });
    if (await p.evaluate(`!!document.querySelector('p[role=status]')?.textContent.includes(${JSON.stringify(name)})`)) return { x: r.x, y: r.y - far, far: far / r.r };
  }
  return null;
}

async function map({ site, check, tab, shot }) {
  const { lat, lon, tz } = placeWhere("midnight");
  const url = `${site}/astronomy?lat=${lat}&lon=${lon.toFixed(3)}&tz=${encodeURIComponent(tz)}&name=Somewhere`;
  const p = await tab({ width: 1280, height: 900 });
  await p.goto(url);
  await p.evaluate(`${SKY}.scrollIntoView({block:'center'})`);
  check("at night the map shows the sky as it is now", (await p.evaluate("document.body.innerText")).includes("right now") && (await p.evaluate(`!!${button("↺ now")}?.disabled`)));
  // The pole star stands as high as the latitude, exactly in the north.
  await p.until("performance.getEntriesByType('resource').some(e=>/stars/.test(e.name)&&e.responseEnd)");
  const polaris = await eventually(() => findTo(p, "polaris"));
  const said = await p.evaluate("document.querySelector('p[role=status]')?.textContent ?? ''");
  check("the pole star is where it should be", !!polaris && /polaris, in ursa minor3[456]° up, north/.test(said), [polaris, said]);
  const light = polaris && (await p.evaluate(`(()=>{const c=${SKY},r=c.getBoundingClientRect(),k=c.width/r.width,g=c.getContext('2d');const max=(x,y,s)=>{const d=g.getImageData((x-r.x-s)*k,(y-r.y-s)*k,2*s*k,2*s*k).data;let m=0;for(let i=0;i<d.length;i+=4)m=Math.max(m,d[i]+d[i+1]+d[i+2]);return m};return max(${polaris?.x},${polaris?.y},12)})()`));
  check("and it's drawn there", light > 450, light);
  await p.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 });
  await shot(p, "map");

  const start = await p.evaluate(shown);
  const last = await p.evaluate(`+${slider}.max`);
  // What is listed beside the map changes through the night. The buttons stay.
  const places = [];
  for (const at of [0, 0.25, 0.5, 0.75, 1]) {
    await p.choose(slider, String(Math.round(at * last)));
    places.push(await p.evaluate(`Math.round(${button("play the night")}.getBoundingClientRect().top-${SKY}.getBoundingClientRect().top)`));
  }
  check("the play button keeps its place all night", new Set(places).size === 1, places);
  await p.choose(slider, last);
  check("the slider goes to the end of the night", await p.until(`${shown}!==${JSON.stringify(start)}`), await p.evaluate(shown));
  // At the end, it plays from the beginning.
  await p.click(button("play the night"));
  await p.until(`+${slider}.value<${last}`);
  const evening = await p.evaluate(shown);
  check("the night can be played", await p.until(`+${slider}.value>30`), await p.evaluate(`${slider}.value`));
  await p.click(button("pause"));
  const paused = await p.evaluate(shown);
  await sleep(400);
  check("and stopped", paused !== evening && (await p.evaluate(shown)) === paused, [evening, paused]);
  await p.click(button("↺ now"));
  check("and brought back to now", await p.until("document.body.innerText.includes('right now')"));
  check("no errors with the map", !p.problems.length, p.problems.slice(0, 3));

  const phone = await tab({ width: 360, height: 760, phone: true });
  await phone.goto(url);
  await phone.evaluate(`${SKY}.scrollIntoView({block:'center'})`);
  const r = await phone.evaluate(`(()=>{const r=${SKY}.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,r:r.width/2}})()`);
  const tapped = await eventually(async () => {
    const point = { x: r.x, y: r.y - (polaris?.far ?? 0.6) * r.r };
    await phone.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await phone.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    return phone.evaluate("document.querySelector('p[role=status]')?.textContent.includes('polaris')");
  });
  check("tapping a star names it on a phone", tapped, await phone.evaluate("document.querySelector('p[role=status]')?.textContent"));
  check("the astronomy page fits on a phone", (await phone.evaluate("document.documentElement.scrollWidth")) <= 360, await phone.evaluate("document.documentElement.scrollWidth"));
  await shot(phone, "phone");
}

/** Another place without loading the page anew: everything is about that place then. */
async function moving({ site, check, tab }) {
  const DEEP = "document.querySelector('[aria-label=\"time of night for deep sky\"]')";
  const state = `JSON.stringify([${slider}.value,${slider}.max,${DEEP}?.value,${DEEP}?.max].map(v=>v===undefined?null:+v))`;
  const near = (a, b) => a.every((v, i) => v === b[i] || Math.abs(v - b[i]) <= 1); // (a minute may have passed)
  const p = await tab();
  await p.goto(link(site, "Santa Clara"));
  for (const el of [slider, DEEP]) await p.choose(el, "3");
  await p.until(`${slider}.value==='3'`);
  await p.standAt(35.6895, 139.6917);
  await p.click("[...document.querySelectorAll('button')].find(b=>b.textContent==='use my location')");
  await p.until("location.search.includes('lat=35.6895')&&document.querySelector('#deep-sky').innerText.toLowerCase().includes('my location')");
  const [here, url] = [JSON.parse(await p.evaluate(state)), await p.evaluate("location.href")];
  const fresh = await tab();
  await fresh.goto(url);
  const there = JSON.parse(await fresh.evaluate(state));
  check("after going to another place, the sliders are about its night", near(here, there), [here, there]);

  // Whoever comes for one part of the page stays there.
  const top = "Math.round(document.querySelector('#moon').getBoundingClientRect().top)";
  await p.goto(`${site}/astronomy#moon`);
  check("a link to the moon stays with the moon", (await p.until("location.search.includes('lat=35.6895')")) && (await p.until(`location.hash==='#moon'&&Math.abs(${top})<60`)), [await p.evaluate("location.href"), await p.evaluate(top)]);
}

/** The Moon's panel: a month, and what comes later. */
async function months({ site, check, tab }) {
  const p = await tab();
  await p.goto(link(site, "Santa Clara"));
  const events = await p.evaluate("[...document.querySelectorAll('#moon li button')].map(b=>b.innerText)");
  const eclipses = events.filter((e) => /eclipse/.test(e));
  check("the next eclipses are listed", eclipses.length === 2, events);
  const wrong = [];
  for (const [i, text] of events.entries()) {
    await p.click(`document.querySelectorAll('#moon li button')[${i}]`);
    const [, when] = text.match(/ · (\w+ \d+, [\d:]+ [ap]m)/) ?? [];
    const phase = /lunar eclipse|full/.test(text) ? /full/ : /solar eclipse|new/.test(text) ? /new/ : /quarter/;
    const said = await p.evaluate("document.querySelector('#moon header').innerText");
    if (!when || !said.includes(when) || !phase.test(said) || (await p.evaluate("document.querySelectorAll('#moon [aria-pressed=true]').length")) !== 1) wrong.push([text, said]);
  }
  check("each shows the Moon of its own day", !wrong.length, wrong);
  await p.click("[...document.querySelectorAll('#moon button')].find(b=>b.textContent==='↺ now')");
  check("and back to now", await p.until("document.querySelector('#moon header').innerText.includes('right now')"));
}

async function mapByDay({ site, check, tab }) {
  const { lat, lon, tz } = placeWhere("noon");
  const p = await tab();
  await p.goto(`${site}/astronomy?lat=${lat}&lon=${lon.toFixed(3)}&tz=${encodeURIComponent(tz)}&name=Somewhere`);
  const heading = await p.evaluate(`${slider}.closest('.grid').innerText`);
  check("by day it opens with the coming evening", /in\s\d+(\.5)?\sh/.test(heading) && !heading.includes("↺ now"), heading.slice(0, 120));
  check("when it's dark", /stars|night|dark/.test(heading), heading.slice(0, 120));
}

async function picker({ site, check, tab, shot }) {
  const p = await tab();
  const sky = "[...document.querySelectorAll('select')].find(s=>s.textContent.includes('bortle'))";
  await p.goto(`${site}/astronomy`);
  check("nothing chosen: looked up", (await p.evaluate(`${sky}.value`)) === "");
  await shot(p, "sky");
  await p.choose(sky, "3");
  check("an own estimate can be picked", await p.until("location.search.includes('sky=3')&&document.body.textContent.includes('bortle 3 · rural sky —')"));
  await p.goto(`${site}/astronomy`);
  check("it's remembered next time", await p.until("location.search.includes('sky=3')"));
  await p.choose(sky, "");
  check("and can be dropped again", await p.until("!location.search.includes('sky=')&&document.body.textContent.includes('city lights make the sky here')"));
  await p.goto(`${site}/astronomy`);
  await sleep(600);
  check("for good", !(await p.evaluate("location.search")).includes("sky="));
  check("no errors on the astronomy page", !p.problems.length, p.problems.slice(0, 3));

  // choosing another place looks that place up, even with an own estimate saved
  await p.choose(sky, "3");
  await p.until("location.search.includes('sky=3')");
  await p.standAt(35.6895, 139.6917);
  await p.click("[...document.querySelectorAll('button')].find(b=>b.textContent==='use my location')");
  check("“use my location” looks up that place", await p.until(`location.search.includes('lat=35.6895')&&!location.search.includes('sky=')&&document.body.textContent.includes('here · ${expected(139.6917).mag}')`), await p.evaluate("location.search"));
}
