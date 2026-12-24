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
const clock = (ms, zone) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", hour12: true, timeZone: zone });
const hour24 = (label) => (parseInt(label) % 12) + (/pm/i.test(label) ? 12 : 0);
const text = (html) => html.replace(/<!-- -->/g, "").replace(/&#x27;/g, "'");

export default async function (ctx) {
  await ctx.together(forecast, brightness, picker);
}

/** The stand-in forecast's humidity is 40 + the hour on the clock there. */
async function forecast({ site, check }) {
  for (const name of Object.keys(PLACES)) {
    const before = Date.now();
    const html = text(await (await fetch(link(site, name))).text());
    const cells = [...html.matchAll(/title="humid · ([^:"]+): (\d+)/g)].map((m) => ({ label: m[1], value: +m[2] }));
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
    check(`${name}: the sky brightness is looked up`, html.includes(`looked up · ${want.mag} mag/arcsec²`), want);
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
  check("“use my location” looks up that place", await p.until(`location.search.includes('lat=35.6895')&&!location.search.includes('sky=')&&document.body.textContent.includes('looked up · ${expected(139.6917).mag}')`), await p.evaluate("location.search"));
}
