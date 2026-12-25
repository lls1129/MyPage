// Pins on the globe: what their spot is called, what the clocks there say,
// moving and deleting them, the pictures on them, and putting photos there.

import SunCalc from "suncalc";
import { byText } from "../support/browser.mjs";
import { ids } from "../support/content.mjs";
import { spotOf as spotOnScreen } from "../support/globe.mjs";
import { eventually, sleep } from "../support/patience.mjs";

const OSM = "https://nominatim.openstreetmap.org/search";
const NEXT_DOOR = { name: "Kyoto Tower", display_name: "Kyoto Tower, Japan", lat: "35.0155", lon: "135.7690", importance: 0.3, address: { city: "Kyoto", country: "Japan" } };
const KYOTO = { name: "Kyoto", display_name: "Kyoto, Japan", lat: "35.0115754", lon: "135.7681441", importance: 0.7, address: { city: "Kyoto", country: "Japan" } };
const page = (text) => `document.body.innerText.includes(${JSON.stringify(text)})`;
const FIELD = "document.querySelector('[data-testid=place-search] input')";
const TOOL = "document.querySelector('[data-testid=selection-globe]')";
const found = (text) => byText(text, "[data-testid=place-search] li button");
const MOVE = "document.querySelector('[aria-label=\"move pin\"]')";
const MOVING = byText("tap the new spot", "p");

/** Pins are stored as a point on a ball of radius 1. */
function pointAt(lat, lon) {
  const [a, o] = [lat, lon].map((degrees) => (degrees * Math.PI) / 180);
  return [Math.cos(a) * Math.cos(o), Math.sin(a), -Math.cos(a) * Math.sin(o)];
}
/** Latitude and longitude, to a hundredth of a degree. */
const spotOf = (pin) =>
  [Math.asin(pin.position_y), Math.atan2(-pin.position_z, pin.position_x)].map((x) => Math.round((x * 18000) / Math.PI) / 100);

function helpers({ db, site, tab }) {
  const one = async (sql, values) => (await db.query(sql, values)).rows[0];
  return {
    add: async (body, type, lat, lon, note, photos = []) =>
      (await one("insert into pins (body, type, position_x, position_y, position_z, note, photo_ids) values ($1, $2, $3, $4, $5, $6, $7) returning id", [body, type, ...pointAt(lat, lon), note, photos])).id,
    pin: (id) => one("select * from pins where id = $1", [id]),
    where: async (id) => spotOf(await one("select * from pins where id = $1", [id])),
    open: async (path, { places = () => [], ...options } = {}) => {
      const p = await tab({ as: "admin", flat: true, ...options });
      await p.pretend(OSM, places);
      await p.goto(site + path);
      return p;
    },
  };
}

async function names({ site, check }) {
  const ask = async (q) => {
    const r = await fetch(`${site}/explore/place?${q}`);
    return [r.status, await r.text(), r.headers.get("cache-control")];
  };
  const said = await Promise.all(["body=earth&lat=64.9&lon=-18.6", "body=earth&lat=19.8&lon=-155.5", "body=earth&lat=30&lon=-150", "body=moon&lat=-43.3&lon=-11.4"].map(ask));
  check("places have their real names", said.map((s) => s[1]).join() === "Iceland,United States,Pacific Ocean,Tycho", said);
  check("which browsers and Vercel may keep", said.every((s) => /public.*s-maxage/.test(s[2])), said);
  const nowhere = await ask("body=earth&lat=0.2&lon=0.2");
  check("when nobody knows, it says nothing, and isn't kept", nowhere[1] === "" && nowhere[2] === "no-store", nowhere);
  const nonsense = await Promise.all(["", "body=earth", "body=mars&lat=1&lon=1", "body=earth&lat=91&lon=0", "body=moon&lat=x&lon=0"].map(ask));
  check("nonsense is refused", nonsense.every((s) => s[0] === 400), nonsense);
}

async function clocks(ctx) {
  const { check } = ctx;
  const { add, open } = helpers(ctx);
  const [kashgar, nowhere] = [await add("earth", "astronomy", 39.5, 76, "Bazaar"), await add("earth", "astronomy", 0.3, 0.3, "Null Island")];
  const p = await open(`/explore?pin=${kashgar}`, { as: null });
  check("the sky card appears", await p.until(page("times on the clocks there")), await p.evaluate("document.querySelector('main').innerText.slice(-500)"));
  const sunset = SunCalc.getTimes(new Date(), 39.5, 76).sunset.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Shanghai" }).replace(/\s/g, " ").toLowerCase();
  check(`sunset in Kashgar is shown in Beijing time (${sunset}), which they use there`, await p.evaluate(page(sunset)), await p.evaluate("document.body.innerText.match(/sunset.*/i)?.[0]"));
  check("the full sky tool opens with that time zone", await p.evaluate(`${byText("full sky tool", "a")}.href.includes('tz=Asia%2FShanghai')`));
  check("the panel says which country it is", await p.until(page("China")));
  await p.goto(`${ctx.site}/explore?pin=${nowhere}`);
  check("an unknown time zone is admitted", await p.until(page("isn’t known right now")), await p.evaluate("document.querySelector('main').innerText.slice(-500)"));
  check("no errors on the sky card", !p.problems.filter((x) => !x.includes("/explore/place")).length, p.problems.slice(0, 3));
}

/** With real taps on the real globe. */
async function moving(ctx) {
  const { check } = ctx;
  const { add, where, open } = helpers(ctx);
  const id = await add("earth", "travel", 20, 40, "Wanderer");
  const asked = [];
  const p = await open(`/explore?pin=${id}`, { flat: false, places: (url) => (asked.push(url.searchParams.get("q")), [KYOTO]) });
  await spotOnScreen(p, "Wanderer");
  await p.click(MOVE);
  check("moving a pin says what to do", await p.until(`!!${MOVING}`));
  await p.key("Escape");
  check("escape ends it", await p.until(`!${MOVING}&&!!${MOVE}`));

  await p.click(MOVE);
  await p.until(`!!${MOVING}`);
  // So close that the tap lands on the pin itself.
  const { x, y } = await spotOnScreen(p, "Wanderer");
  await p.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + 6, y });
  await p.mouse("mousePressed", x + 6, y);
  await p.mouse("mouseReleased", x + 6, y);
  check("a pin can be moved by a hair, though it is in the way itself", await eventually(async () => { const [lat, lon] = await where(id); return Math.abs(lat - 20) < 0.5 && lon > 40.2 && lon < 43; }), await where(id));
  check("it can be taken back", await p.until(`!!${byText("undo", "button")}`));
  await p.click(byText("undo", "button"));
  check("and is where it was", await eventually(async () => (await where(id)).join() === "20,40"), await where(id));

  await p.click(MOVE);
  await p.click(byText("type it", "button"));
  await p.fill(FIELD, "kyoto");
  await sleep(500);
  check("nothing is asked while somebody types", !asked.length, asked);
  await p.key("Enter");
  await p.click(found("Kyoto"));
  check("a pin can be moved by typing a place", await eventually(async () => (await where(id)).join() === "35.01,135.77"), await where(id));
  check("the panel shows the new spot and its name", await p.until(`${page("35.01°N")}&&${page("Japan")}`));
  check("asked once", asked.join() === "kyoto", asked);
  check("no errors while moving", !p.problems.length, p.problems.slice(0, 3));
}

async function movingOnTheMap(ctx) {
  const { check } = ctx;
  const { add, where, open } = helpers(ctx);
  const id = await add("moon", "diary", 10, 20, "Rover");
  await add("moon", "diary", -45, -90, "In the way");
  const p = await open(`/explore?pin=${id}`);
  const map = "document.querySelector('[aria-label=\"map of the moon\"]')";
  await p.click(MOVE);
  await p.until(`!!${MOVING}`);
  await p.evaluate(`${map}.scrollIntoView({block:'center',behavior:'instant'})`);
  const spot = await p.evaluate(`(()=>{const r=${map}.getBoundingClientRect();return {x:r.x+r.width/4,y:r.y+r.height*0.75}})()`);
  await p.mouse("mousePressed", spot.x, spot.y);
  await p.mouse("mouseReleased", spot.x, spot.y);
  check("on the flat map too, also to where another pin is", await eventually(async () => { const [lat, lon] = await where(id); return Math.abs(lat + 45) < 1 && Math.abs(lon + 90) < 1; }), await where(id));
  await p.click(MOVE);
  await p.click(byText("type it", "button"));
  await p.fill(FIELD, "sea of tranquility");
  await p.click(found("Mare Tranquillitatis"));
  check("on the Moon, places are found by their English names", await eventually(async () => (await where(id)).join() === "8.4,30.8"), await where(id));
  check("no errors on the flat Moon", !p.problems.length, p.problems.slice(0, 3));
}

async function deleting(ctx) {
  const { check, site } = ctx;
  const { add, pin, open } = helpers(ctx);
  const [noted, silent] = [await add("earth", "travel", 50, 10, "Goodbye bridge"), await add("earth", "diary", 64.9, -18.6, "")];
  const public_ = async () => (await fetch(`${site}/explore`)).text();
  const NOTICE = "document.querySelector('[data-testid=deleted-notice]')";
  const BIN = "document.querySelector('[aria-label=\"delete pin\"]')";
  const p = await open(`/explore?pin=${noted}`);
  await p.click(BIN);
  check("deleting a pin asks first, and says there is a way back", p.dialogs.at(-1)?.includes("bring it back"), p.dialogs);
  check("then a note offers to undo it", await p.until(`${NOTICE}?.innerText.includes('1 pin deleted')`));
  check("visitors don't get it any more", (await pin(noted)).removed_at && !(await public_()).includes("Goodbye bridge"));
  await p.click(byText("undo", "[data-testid=deleted-notice] button"));
  check("undo brings it back", await eventually(async () => !(await pin(noted)).removed_at && (await public_()).includes("Goodbye bridge")));

  await p.goto(`${site}/explore?pin=${silent}`);
  await p.click(BIN);
  await p.until(`!!${NOTICE}`);
  await p.goto(`${site}/admin/deleted`);
  const ITEM = `document.querySelector('[data-testid=deleted-pin] [data-deleted-id="${silent}"]')`;
  check("a pin without a note is listed by its place", await p.until(`${ITEM}?.innerText.includes('diary pin, Iceland')`), await p.evaluate(`document.querySelector('main').innerText.slice(0,600)`));
  await p.click(`${ITEM}.querySelector('[aria-label^="bring back"]')`);
  check("and can be brought back there", await eventually(async () => !(await pin(silent)).removed_at));
  await ctx.db.query("update pins set removed_at = '2026-03-02T05:30:00Z' where id = $1", [silent]); // the evening before, in California
  await p.goto(`${site}/admin/deleted`);
  check("with the day it was at home", await p.until(`${ITEM}?.innerText.includes('deleted Mar 1, 2026')`), await p.evaluate(`${ITEM}?.innerText`));
  await p.click(`${ITEM}.querySelector('[aria-label$="forever"]')`);
  check("or deleted for good", await eventually(async () => !(await pin(silent))));
  check("no errors while deleting pins", !p.problems.length, p.problems.slice(0, 3));
}

async function pictures(ctx) {
  const { check, db, shot } = ctx;
  const { add, pin, open } = helpers(ctx);
  // The first one is hidden, so visitors see the other two.
  const id = await add("moon", "diary", -43.3, -11.4, "First light", [ids.astro(4), ids.astro(2), ids.photo(9)]);
  const p = await open(`/explore?pin=${id}`, { as: null });
  const thumb = (name) => `document.querySelector('[aria-label="open ${name}"]')`;
  check("astrophotos and photos are on a pin together", await p.until(`${page("2 photos from this place")}&&!!${thumb("Andromeda")}`), await p.evaluate("document.querySelector('main').innerText.slice(-600)"));
  check("without the hidden one", !(await p.evaluate("document.documentElement.outerHTML.includes('Blurry')")));
  await shot(p, "pictures");
  await p.click(thumb("Cat in the sun"));
  check("a photo opens in the viewer", await p.until("!!document.querySelector('[role=dialog] img')"));
  await p.key("Escape");
  await p.click(thumb("Andromeda"));
  check("an astrophoto opens its own page", await p.until(`location.pathname==='/astronomy/photo/${ids.astro(2)}'`), await p.evaluate("location.pathname"));
  check("no errors with pictures on a pin", !p.problems.length, p.problems.slice(0, 3));

  // A photo that turns out to be an astrophoto gets a new row, on the same pin.
  const album = (await db.query("insert into albums (name, slug, kind) values ('Turning', 'turning', 'photos') returning id")).rows[0].id;
  const photo = (await db.query("insert into photos (image_url, width, height, caption, album_id, created_at) select image_url || '?turning', width, height, 'Turning', $2, '2020-01-01' from photos where id = $1 returning id", [ids.photo(5), album])).rows[0].id;
  const other = await add("moon", "travel", 0, 0, "Turning", [ids.photo(9), photo, ids.astro(2)]);
  const a = await open(`/photos/album/turning?photo=${photo}`);
  await a.click(byText("to astrophotos", "[role=dialog] button"));
  const now = () => db.query("select id from astrophotos where object_name = 'Turning'").then((r) => r.rows[0]?.id);
  check("a photo turned into an astrophoto stays on its pin", await eventually(async () => { const n = await now(); return n && (await pin(other)).photo_ids.join() === [ids.photo(9), n, ids.astro(2)].join(); }), await pin(other));
  await db.query("delete from astrophotos where object_name = 'Turning'");
}

async function placing(ctx) {
  const { check, db, shot } = ctx;
  const { add, pin, open } = helpers(ctx);
  const album = (await db.query("insert into albums (name, slug, kind) values ('Placing', 'placing', 'photos') returning id")).rows[0].id;
  const photo = async (caption) =>
    (await db.query("insert into photos (image_url, width, height, caption, album_id, created_at) select image_url || '?' || $2, width, height, $2, $3, '2020-01-01' from photos where id = $1 returning id", [ids.photo(5), caption, album])).rows[0].id;
  const [one, two, three] = [await photo("one"), await photo("two"), await photo("three")];
  const pier = await add("earth", "travel", 50, 1, "Old pier", [three]);
  const at = async (note) => (await db.query("select * from pins where note = $1", [note])).rows;
  let answers = true;
  const p = await open("/photos/album/placing", { places: (url) => (!answers ? null : url.searchParams.get("q") === "kyoto" ? [KYOTO, NEXT_DOOR] : []) });
  const tap = (id) => p.click(`document.querySelector('[data-photo-id="${id}"] button')`);
  const NOW = "(document.querySelector('[data-testid=on-the-globe]')?.innerText??'')";

  await p.click(byText("☐ select"));
  await tap(one);
  await tap(two);
  await p.evaluate(`(window.tops=new Set(),(function look(){const f=${FIELD};if(f)tops.add(Math.round(f.getBoundingClientRect().top));requestAnimationFrame(look)})(),0)`);
  await p.click(byText("globe…", ".fixed button"));
  check("the admin's pins are offered", await p.until(`!!${found("Old pier")}`));
  await p.fill(FIELD, "nowhere at all");
  await p.key("Enter");
  check("a place that isn't found is said", await p.until(`${TOOL}.innerText.includes('no place called')`));
  answers = false;
  await p.fill(FIELD, "somewhere");
  await p.key("Enter");
  check("so is a search that doesn't answer", await p.until(`${TOOL}.innerText.includes('didn’t answer')`));
  answers = true;
  p.problems.length = 0; // the browser notes the failed request

  await p.fill(FIELD, "kyoto");
  await p.click(byText("find", "[data-testid=place-search] button"));
  await p.until(`!!${found("Kyoto Tower")}`);
  const signs = "[...document.querySelectorAll('[data-testid=place-search] li button')].map(b=>(b.querySelector('svg')?'':'no sign: ')+b.textContent.trim())";
  check("what is found starts with its name, behind a little sign", await p.evaluate(`${signs}.every(t=>!/^(no sign|earth|moon|place)/.test(t))`), await p.evaluate(signs));
  await shot(p, "place-found");
  await p.click(found("Kyoto Japan"));
  check("photos get a pin at the place that was typed", await eventually(async () => (await at("Kyoto"))[0]?.photo_ids.join() === [one, two].join()), await at("Kyoto"));
  const [made] = await at("Kyoto");
  check("a diary pin on the right spot", made.body === "earth" && made.type === "diary" && spotOf(made).join() === "35.01,135.77", made);
  check("the window says where they are now", await p.until(`${NOW}.includes('Kyoto')`), await p.evaluate(NOW));
  check("and the photos stay chosen, for more", await p.evaluate(`!!${byText("2 selected", ".fixed span")}`));
  const tops = await p.evaluate("[...tops]");
  check("the field never moves, whatever arrives below it", tops.length === 1, tops);

  // The same place again, with another photo. By now the pin has another note.
  await db.query("update pins set note = 'Where we met' where id = $1", [made.id]);
  await p.click(byText("globe…", ".fixed button"));
  await tap(one);
  await tap(two);
  await tap(three);
  await p.click(byText("globe…", ".fixed button"));
  check("where a photo is already is shown at once", await p.until(`${NOW}.includes('Old pier')`), await p.evaluate(NOW));
  await p.fill(FIELD, "kyoto");
  await p.key("Enter");
  await p.click(found("Where we met your pin at Kyoto"));
  check("a spot that has a pin doesn't get a second one", await eventually(async () => (await pin(made.id)).photo_ids.join() === [one, two, three].join()) && !(await p.evaluate(`!!${found("Japan")}`)), await pin(made.id));
  await p.until(`${NOW}.includes('Where we met')&&${FIELD}.value===''`); // the page has heard of it, too

  await p.fill(FIELD, "kyoto");
  await p.key("Enter");
  check("nor when all of the photos are there already", await p.until(`${found("Where we met")}?.innerText.includes('already there')&&${found("Where we met")}.disabled`) && !(await p.evaluate(`!!${found("Japan")}`)), await p.evaluate(`${TOOL}.innerText`));
  await p.fill(FIELD, "");
  check("and it isn't offered for nothing", await p.until(`${TOOL}.innerText.includes('or one of your pins')&&!${found("Where we met")}`), await p.evaluate(`${TOOL}.innerText`));

  await p.click(`${TOOL}.querySelector('[aria-label="take off Old pier"]')`);
  check("photos can be taken off, and the pin stays", await eventually(async () => (await pin(pier))?.photo_ids.length === 0), await pin(pier));
  await p.click(byText("globe…", ".fixed button"));
  await tap(one);
  await tap(two);
  await p.click(byText("globe…", ".fixed button"));
  await p.click(`${TOOL}.querySelector('[aria-label="take off Where we met"]')`);
  check("a pin with a note of its own stays, even without photos", await eventually(async () => (await pin(made.id))?.photo_ids.length === 0), await pin(made.id));

  await p.fill(FIELD, "copernicus");
  await p.click(found("on the moon"));
  check("photos can go to the Moon, too", await eventually(async () => (await at("Copernicus"))[0]?.body === "moon"), await at("Copernicus"));
  await p.click(`${TOOL}.querySelector('[aria-label="take off Copernicus"]')`);
  check("a pin nobody has written on goes away with its last photo", await eventually(async () => !(await at("Copernicus")).length), await at("Copernicus"));

  // Meanwhile, in another window…
  await db.query("update pins set removed_at = now() where id = $1", [pier]);
  await p.click(found("Old pier"));
  check("photos don't vanish with a pin that was deleted meanwhile", await p.until(`${TOOL}.innerText.includes('that pin is gone')`) && (await pin(pier)).photo_ids.length === 0, await pin(pier));
  check("no errors while putting photos on the globe", !p.problems.length, p.problems.slice(0, 3));
}

async function onAPhone(ctx) {
  const { check, shot } = ctx;
  const { add, open, where } = helpers(ctx);
  const phone = { phone: true, width: 390, height: 844 };
  const inside = async (p, el) => {
    const r = await p.until(`(()=>{const e=${el};if(!e)return;const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)})()`);
    return [r && r[0] >= 0 && r[1] >= 0 && r[2] <= 390 && r[3] <= 844, r];
  };
  const p = await open("/astronomy", phone);
  await p.click(byText("☐ select"));
  await p.click(`document.querySelector('[data-astro-id="${ids.astro(1)}"] a')`);
  await p.click(byText("globe…", ".fixed button"));
  await p.until(`${TOOL}?.querySelectorAll('li').length>3`);
  check("phone: the window for the globe fits the screen", ...(await inside(p, TOOL)));
  const rows = await p.evaluate("new Set([...document.querySelectorAll('.fixed button')].filter(b=>b.textContent.trim()&&!b.closest('[data-testid=selection-globe]')&&b.getClientRects().length).map(b=>Math.round(b.getBoundingClientRect().top/12))).size");
  check("phone: the bar has two rows, not three", rows === 2, rows);
  await shot(p, "phone-tool");
  const id = await add("earth", "travel", 20, 40, "On the phone");
  const g = await open(`/explore?pin=${id}`, { ...phone, flat: false, places: () => [KYOTO] });
  await spotOnScreen(g, "On the phone");
  await g.click(MOVE);
  await g.until(`!!${MOVING}`);
  const { x, y } = await spotOnScreen(g, "On the phone");
  await g.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x + 30, y }] });
  await g.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  check("phone: a pin can be moved with a finger", await eventually(async () => { const [lat, lon] = await where(id); return Math.abs(lat - 20) < 2 && lon > 42 && lon < 70; }), await where(id));
  await g.click(MOVE);
  await g.click(byText("type it", "button"));
  await g.fill(FIELD, "kyoto");
  await g.key("Enter");
  await g.until(`!!${found("Japan")}`);
  check("phone: the keyboard makes room for what was found", await g.evaluate("document.activeElement?.tagName!=='INPUT'"));
  check("phone: the search for moving a pin fits the screen", ...(await inside(g, "document.querySelector('[data-testid=place-search]')")));
  check("phone: nothing sticks out sideways", await g.evaluate("document.documentElement.scrollWidth<=390"));
  await shot(g, "phone-move");
}

export default (ctx) => ctx.together(names, clocks, moving, movingOnTheMap, deleting, pictures, placing, onAPhone);
