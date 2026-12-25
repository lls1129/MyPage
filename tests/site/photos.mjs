// Dates, "recently deleted" and versions of a photo.

import { ANON_KEY } from "../support/backend.mjs";
import { byText } from "../support/browser.mjs";
import { ids } from "../support/content.mjs";
import { eventually } from "../support/patience.mjs";
import { BACKEND } from "../support/site.mjs";

// Each part has photos and an album of its own: when one deletes a photo, the
// others would move away from under the clicks of another part.
const WORKSHOP = "/photos/album/workshop";
const ATTIC = "/photos/album/attic";
const DARKROOM = "/photos/album/darkroom";
const tile = (id) => `document.querySelector('[data-photo-id="${id}"]')`;
const tileButton = (id, label) => `document.querySelector('[data-photo-id="${id}"] button[aria-label="${label}"]')`;
const DATE = "document.querySelector('form input[type=date][name=taken_at]')";
const SAVE = byText("save", "form button[type=submit]");
const NOTICE = "document.querySelector('[data-testid=deleted-notice]')";
const SHOWN = `(()=>{const i=document.querySelector('[role=dialog] img'); return i&&i.complete&&i.naturalWidth>0})()`;

function helpers({ db, backend, site, tab }) {
  const table = (kind) => ({ photo: "photos", astro: "astrophotos", pet: "pets" })[kind];
  return {
    row: async (kind, id) => (await db.query(`select * from ${table(kind)} where id = $1`, [id])).rows[0],
    versions: async (kind, url) => (await db.query(`select * from ${table(kind)} where image_url = $1 order by created_at desc`, [url])).rows,
    fileExists: (url) => backend.files.has(url.split("/object/public/")[1]),
    /** What somebody without an account can read. */
    asVisitor: async (t, id) =>
      (await fetch(`${BACKEND}/rest/v1/${t}?id=eq.${id}&select=*`, { headers: { apikey: ANON_KEY } })).json(),
    open: async (path, options = { as: "admin" }) => {
      const p = await tab(options);
      await p.goto(site + path);
      return p;
    },
  };
}

async function dates(ctx) {
  const { check, tab, site } = ctx;
  const { row, open } = helpers(ctx);
  const camera = ids.photo(21);
  const p = await open(WORKSHOP);

  await p.click(tileButton(camera, "edit"));
  check("the edit form shows the day in the site's time zone", (await p.until(`${DATE}?.value`)) === "2025-11-01", await p.evaluate(`${DATE}?.value`));
  await p.fill("document.querySelector('form input[name=caption]')", "Camera time, renamed");
  await p.click(SAVE);
  await eventually(async () => (await row("photo", camera)).caption === "Camera time, renamed");
  check("saving something else keeps the camera's exact time", (await row("photo", camera)).taken_at.toISOString() === "2025-11-02T03:30:17.250Z", (await row("photo", camera)).taken_at);

  await p.until(`!${DATE}`);
  await p.click(tileButton(camera, "edit"));
  await p.until(DATE);
  await p.choose(DATE, "2024-07-04");
  await p.click(SAVE);
  check("a date can be changed", await eventually(async () => (await row("photo", camera)).taken_at?.toISOString() === "2024-07-04T12:00:00.000Z"), (await row("photo", camera)).taken_at);

  // The same day for everybody, wherever they are.
  for (const timezone of ["Asia/Shanghai", "America/New_York", "Pacific/Auckland"]) {
    const v = await tab({ timezone });
    await v.goto(`${site}${WORKSHOP}?photo=${camera}`);
    check(`a visitor in ${timezone} sees that day`, await v.until("document.querySelector('[role=dialog]')?.textContent.includes('July 4, 2024')"));
    await v.goto(`${site}/astronomy/album/nebulae`);
    check(`and the right day on astrophotos (${timezone})`, await v.evaluate("document.body.textContent.includes('February 10, 2026')"));
    check(`no errors for a visitor in ${timezone}`, !v.problems.length, v.problems.slice(0, 3));
  }

  await p.until(`!${DATE}`);
  await p.click(tileButton(camera, "edit"));
  await p.until(DATE);
  await p.click(byText("no date", "form button"));
  await p.click(SAVE);
  check("a date can be removed", await eventually(async () => (await row("photo", camera)).taken_at === null));

  // several at once
  const two = [ids.photo(22), ids.photo(23)];
  await p.until(`!${DATE}`);
  const pick = async () => {
    await p.click(byText("☐ select"));
    for (const id of two) await p.click(`${tile(id)}.querySelector('button')`);
  };
  await pick();
  await p.click(byText("date…"));
  await p.choose("document.querySelector('#selection-date')", "2023-02-28");
  await p.click(byText("set for all 2"));
  const both = async (want) => (await Promise.all(two.map((id) => row("photo", id)))).every((r) => (r.taken_at?.toISOString() ?? null) === want);
  check("several photos get a date at once", await eventually(() => both("2023-02-28T12:00:00.000Z")));
  await p.until(`!!${byText("☐ select")}`);
  await pick();
  await p.click(byText("date…"));
  await p.click(byText("no date"));
  check("and lose it again", await eventually(() => both(null)));

  // astrophotos
  await p.goto(`${site}/astronomy/photo/${ids.astro(5)}`);
  await p.click(byText("✎ edit"));
  check("an astrophoto's date is filled in", (await p.until(`${DATE}?.value`)) === "2026-02-10");
  await p.click(byText("no date", "form button"));
  await p.click(SAVE);
  check("an astrophoto's date can be removed", await eventually(async () => (await row("astro", ids.astro(5))).taken_at === null));
  check("no errors while changing dates", !p.problems.length, p.problems.slice(0, 3));
}

async function viewer(ctx) {
  const { check, db, site } = ctx;
  const { open } = helpers(ctx);
  // In albums of its own: here photos come in and move the others, which would
  // pull them away under the clicks of the parts that run at the same time.
  const album = async (name) =>
    (await db.query("insert into albums (name, slug, kind) values ($1, lower($1), 'photos') returning id", [name])).rows[0].id;
  const add = async (to, caption, day) =>
    (await db.query("insert into photos (image_url, width, height, caption, album_id, created_at) select image_url || '?' || length($2), width, height, $2, $3, $4 from photos where id = $1 returning id", [ids.photo(5), caption, to, day])).rows[0].id;
  const arrivals = await album("Arrivals");
  await add(arrivals, "Here before", "2020-01-02");
  const caption = "Stay with me";
  const id = await add(arrivals, caption, "2020-01-01");
  const p = await open(`/photos/album/arrivals?photo=${id}`);
  const title = "document.querySelector('[role=dialog] p.font-script')?.textContent";
  check("a link opens the viewer on its photo", await p.until(`${title}===${JSON.stringify(caption)}`), await p.evaluate(title));
  // Meanwhile a photo is added on another device, which moves all the others.
  await add(arrivals, "The latecomer", new Date().toISOString());
  await p.click(byText("rotate", "[role=dialog] button"));
  check("a new photo comes in behind it", await p.until("[...document.querySelectorAll('[data-photo-id]')].some(t=>t.textContent.includes('The latecomer'))", 25000));
  check("and the viewer stays on the same photo", (await p.evaluate(title)) === caption && (await p.evaluate("location.search")).includes(id), await p.evaluate(title));

  // An album's only photo, hidden while it is open.
  const only = await add(await album("Alone"), "All alone", "2020-01-02");
  await p.goto(`${site}/photos/album/alone?photo=${only}`);
  await p.click(byText("hide", "[role=dialog] button"));
  check("hiding the only photo closes the viewer", await p.until("!document.querySelector('[role=dialog]')"));
  await p.click(byText("show hidden"));
  check("which stays closed when the photo is shown again", (await p.until(`!!${tile(only)}`)) && !(await p.evaluate("!!document.querySelector('[role=dialog]')")));
}

async function tagging(ctx) {
  const { check, db, shot } = ctx;
  const { row, open } = helpers(ctx);
  const album = (await db.query("insert into albums (name, slug, kind) values ('Tagging', 'tagging', 'photos') returning id")).rows[0].id;
  const add = async (caption, tags) =>
    (await db.query("insert into photos (image_url, width, height, caption, tags, album_id, created_at) select image_url || '?' || $2, width, height, $2, $3, $4, '2020-01-01' from photos where id = $1 returning id", [ids.photo(5), caption, tags, album])).rows[0].id;
  const all = [await add("shore", ["harbour"]), await add("dusk", ["harbour", "evening"]), await add("plain", []), await add("left-alone", ["harbour"])];
  const tags = async () => (await Promise.all(all.map((id) => row("photo", id)))).map((r) => r.tags.join()).join(" | ");
  const p = await open("/photos/album/tagging");
  const BOX = "document.querySelector('[data-testid=selection-tags]')";
  const have = `[...${BOX}.querySelectorAll('button[aria-label^="take off"]')].map(b=>b.textContent).join(' ')`;

  const places = "[...document.querySelectorAll('[data-photo-id]')].map(e=>e.dataset.photoId).join()";
  const before = await p.evaluate(places);

  await p.click(byText("harbour")); // only those with this tag
  await p.click(byText("☐ select"));
  await p.click(`${tile(all[0])}.querySelector('button')`);
  await p.click(`${tile(all[1])}.querySelector('button')`);
  await p.click(byText("all", "main button"));
  await p.click(`${tile(all[2])}.querySelector('button')`);
  await p.click(byText("# tags", ".fixed button"));
  await p.click(`${BOX}.querySelector('input')`);
  await p.key("Escape");
  check("escape closes the small window, and the photos stay chosen", await p.until(`!${BOX}&&!!${byText("3 selected", ".fixed span")}`));
  await p.click(byText("# tags", ".fixed button"));
  check("the tags of the chosen photos are listed, with how many have them", await p.until(`${have}==='evening · 1 × harbour · 2 ×'`), await p.evaluate(have));
  await p.fill(`${BOX}.querySelector('input')`, "Old Town,");
  await p.type("blue");
  await p.click(byText("cat", "[data-testid=selection-tags] button"));
  await shot(p, "tags");
  // Still in the field, never confirmed: it counts all the same.
  await p.key("End");
  await p.type("hour");
  await p.click(byText("add to all 3"));
  const want = "harbour,old town,bluehour,cat | harbour,evening,old town,bluehour,cat | old town,bluehour,cat | harbour";
  const sorted = (s) => s.split(" | ").map((t) => t.split(",").sort().join()).join(" | ");
  check("several photos get tags at once, and keep their own", await eventually(async () => sorted(await tags()) === sorted(want)), await tags());
  check("the page shows them", await p.until(`!!${byText("bluehour")}&&!${BOX}`));

  check("and leaves every photo in its place, although they were added in the same instant", (await p.evaluate(places)) === before);

  await p.click(byText("evening"));
  await p.click(byText("☐ select"));
  await p.click(`${tile(all[1])}.querySelector('button')`);
  await p.click(byText("# tags", ".fixed button"));
  await p.click(`${BOX}.querySelector('[aria-label="take off evening"]')`);
  check("a tag can be taken off", await eventually(async () => !(await tags()).includes("evening")), await tags());
  check("and with the last photo that had it, all are shown again", await p.until(`!!${tile(all[3])}&&!${byText("evening")}`));
  check("the window stays open, for more", await p.until(`${have}.startsWith('bluehour ×')`), await p.evaluate(have));
  check("no errors while tagging", !p.problems.length, p.problems.slice(0, 3));
}

async function onAPhone(ctx) {
  const { check, tab, site } = ctx;
  const p = await tab({ as: "admin", phone: true, width: 390, height: 844 });
  await p.goto(`${site}/photos/album/cats`);
  await p.click(byText("☐ select"));
  await p.click(`${tile(ids.photo(9))}.querySelector('button')`);
  for (const [name, inside] of [["date…", "#selection-date"], ["move to…", ".fixed button.block"], ["tags…", "[data-testid=selection-tags] input"]]) {
    await p.click(byText(name, ".fixed button"));
    const box = await p.until(`(()=>{const e=document.querySelector('${inside}')?.closest('.absolute');if(!e)return;const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)})()`);
    check(`phone: the “${name}” window fits the screen`, box && box[0] >= 0 && box[1] >= 0 && box[2] <= 390 && box[3] <= 844, box);
  }
  // Other small things at the bottom edge get out of the bar's way. (No
  // picture can be loaded here, so the note about them stays.)
  await p.block("*/storage/v1/object/public/*");
  await p.evaluate("(window.__rerenderAll(),scrollTo(0,document.body.scrollHeight))");
  const spots = `(()=>{const [bar,note,up]=['selection-bar','render-note','back-to-top'].map(id=>document.querySelector('[data-testid='+id+']')?.getBoundingClientRect());return note&&up&&[bar.top,note.bottom,up.bottom,up.left-note.right].map(Math.round)})()`;
  const free = `(s=>s&&s[1]<=s[0]&&s[2]<=s[0]&&s[3]>=0)(${spots})`;
  check("phone: the note about pictures and “back to top” stay clear of the bar", await p.until(free), await p.evaluate(spots));
}

async function undo(ctx) {
  const { check, site, db, backend, headers } = ctx;
  const { row, open, fileExists, asVisitor } = helpers(ctx);
  const p = await open(ATTIC);
  const one = ids.photo(24);
  const file = (await row("photo", one)).image_url;

  await p.click(tileButton(one, "delete"));
  check("deleting says it can be undone", /bring it back/.test(p.dialogs.at(-1) ?? "") && !/can’t be undone/.test(p.dialogs.at(-1)), p.dialogs.at(-1));
  check("a deleted photo leaves the page", await p.until(`!${tile(one)}`));
  check("it is kept, with its file", (await row("photo", one))?.removed_at !== null && fileExists(file));
  check("visitors can't read it any more", (await asVisitor("photos", one)).length === 0);
  check("a note offers to undo", await p.until(`${NOTICE}?.textContent.includes('1 photo deleted')`));
  await p.click(byText("undo", "[data-testid=deleted-notice] button"));
  check("undo brings it back", await p.until(`!!${tile(one)}&&!${NOTICE}`));
  check("visitors can read it again", (await asVisitor("photos", one)).length === 1);

  p.answerDialogs(false);
  const asked = p.dialogs.length;
  await p.click(tileButton(one, "delete"));
  check("answering no deletes nothing", p.dialogs.length === asked + 1 && (await row("photo", one)).removed_at === null);
  p.answerDialogs(true);

  // two at once, then the page of deleted things
  const [keep, drop] = [ids.photo(25), ids.photo(26)];
  const dropFile = (await row("photo", drop)).image_url;
  await db.query("insert into edit_versions (target_kind, target_id, edits, edits_key, source) values ('photo', $1, '{}', 'x', 'edit')", [drop]);
  await p.click(byText("☐ select"));
  for (const id of [keep, drop]) await p.click(`${tile(id)}.querySelector('button')`);
  await p.click(byText("✕ delete", ".fixed button"));
  check("several can be deleted at once", await p.until(`!${tile(keep)}&&!${tile(drop)}&&${NOTICE}?.textContent.includes('2 photos deleted')`));
  await p.click(byText("recently deleted", "[data-testid=deleted-notice] a"));
  const item = (id) => `document.querySelector('[data-deleted-id="${id}"]')`;
  check("both are under “recently deleted”", await p.until(`location.pathname==='/admin/deleted'&&!!${item(keep)}&&!!${item(drop)}`));
  await p.click(`${item(keep)}.querySelector('button')`);
  check("one can be brought back there", await p.until(`!${item(keep)}`) && (await row("photo", keep)).removed_at === null);
  await p.click(`[...${item(drop)}.querySelectorAll('button')].find(b=>b.textContent.includes('forever'))`);
  check("the other can be deleted for good", await p.until(`!${item(drop)}`) && !(await row("photo", drop)));
  check("with its file", await eventually(() => !fileExists(dropFile)));
  check("and its history", (await db.query("select count(*)::int n from edit_versions where target_id = $1", [drop])).rows[0].n === 0);

  // the only thing "delete forever" may touch is what was deleted before
  check("nobody else gets to that page", (await fetch(`${site}/admin/deleted`, { headers: headers("visitor"), redirect: "manual" })).status === 307);
  const forever = p.requests.filter((r) => r.method === "POST" && Object.keys(r.headers).some((h) => h.toLowerCase() === "next-action")).at(-1);
  const action = Object.entries(forever.headers).find(([h]) => h.toLowerCase() === "next-action")[1];
  const send = async (who, id) => {
    const r = await fetch(`${site}/admin/deleted`, {
      method: "POST",
      redirect: "manual",
      headers: { "next-action": action, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: site, ...headers(who) },
      body: JSON.stringify(["photo", [id]]),
    });
    await r.text();
  };
  await send("admin", one);
  check("“forever” doesn't touch a photo that isn't deleted", !!(await row("photo", one)));
  await db.query("update photos set removed_at = now() where id = $1", [keep]);
  await send("visitor", keep);
  await send(null, keep);
  check("only the admin can delete forever", !!(await row("photo", keep)));
  await db.query("update photos set removed_at = null where id = $1", [keep]);

  // an astrophoto, from its own page
  const astro = ids.astro(6);
  await p.goto(`${site}/astronomy/photo/${astro}`);
  await p.click(byText("✕ delete"));
  check("deleting an astrophoto goes to the astronomy page, with a note", await p.until(`location.pathname==='/astronomy'&&${NOTICE}?.textContent.includes('1 astrophoto deleted')`, 20000));
  check("its address says not found", (await fetch(`${site}/astronomy/photo/${astro}`)).status === 404);
  await p.click(byText("undo", "[data-testid=deleted-notice] button"));
  check("undo brings the astrophoto back", await eventually(async () => (await row("astro", astro)).removed_at === null) && (await fetch(`${site}/astronomy/photo/${astro}`)).status === 200);

  // a pet
  const pet = ids.pets.mochi;
  const petFile = (await row("pet", pet)).image_url;
  await p.goto(`${site}/pets`);
  const card = `[...document.querySelectorAll('li')].find(l=>l.textContent.includes('Mochi'))`;
  await p.click(`[...${card}.querySelectorAll('button')].find(b=>b.textContent.includes('✕ delete'))`);
  check("a pet can be deleted", await p.until(`!${card}&&${NOTICE}?.textContent.includes('Mochi deleted')`));
  await p.click(byText("undo", "[data-testid=deleted-notice] button"));
  check("and brought back", await p.until(`!!${card}`));
  await db.query("update pets set removed_at = now() where id = $1", [pet]);
  await p.goto(`${site}/admin/deleted`);
  await p.click(`[...${item(pet)}.querySelectorAll('button')].find(b=>b.textContent.includes('forever'))`);
  check("a pet can be deleted for good, with its picture", (await p.until(`!${item(pet)}`)) && !(await row("pet", pet)) && !fileExists(petFile));
  check("no errors while deleting", !p.problems.length, p.problems.slice(0, 3));
  void backend;
}

async function copies(ctx) {
  const { check, site, tab, db } = ctx;
  const { row, versions, open, fileExists, asVisitor } = helpers(ctx);
  const p = await open(DARKROOM);
  const id = ids.photo(27);
  const original = await row("photo", id);
  const picture = () => versions("photo", original.image_url);

  await p.click(tileButton(id, "make a copy to edit"));
  const copy = await eventually(async () => (await picture()).find((r) => r.id !== id));
  check("a copy is a photo of its own with the same file", copy?.image_url === original.image_url && copy.caption === "Two looks" && copy.album_id === original.album_id, copy);
  check("it sits right after the original", copy && copy.created_at < original.created_at && original.created_at - copy.created_at < 10, copy?.created_at);
  check("the editor opens on the copy", await p.until("!!document.querySelector('form [data-testid=composer] canvas')", 20000) && (await p.evaluate("document.querySelector('form input[name=id]').value")) === copy.id);
  await p.click(byText("↻ right", "form button"));
  await p.fill("document.querySelector('form input[name=caption]')", "Two looks, turned");
  await p.click(SAVE);
  const turned = await eventually(async () => {
    const r = await row("photo", copy.id);
    return r.rotation === 90 && r.caption === "Two looks, turned" && r.rendered_url?.includes(`/rendered/photo/${copy.id}/`) && r;
  }, 25000);
  check("changing the copy works", !!turned, await row("photo", copy.id));
  const after = await row("photo", id);
  check("and leaves the original alone", after.rotation === 0 && after.caption === "Two looks");
  check("both are in the album", await p.until(`!!${tile(id)}&&!!${tile(copy.id)}`));

  // the viewer lists them
  await p.until(`!${DATE}`);
  await p.click(`${tile(id)}.querySelector('button')`);
  const strip = "document.querySelectorAll('[role=dialog] [data-testid=versions] a')";
  check("the viewer shows both versions", await p.until(`${strip}.length===2`));
  await p.click(`${strip}[1]`);
  check("and switches between them", await p.until(`location.search.includes('${copy.id}')&&document.querySelector('[role=dialog]').textContent.includes('Two looks, turned')&&${SHOWN}`));
  const v = await tab();
  await v.goto(`${site}${DARKROOM}?photo=${id}`);
  check("visitors see the versions too", await v.until(`${strip}.length===2`));
  await db.query("update photos set hidden = true where id = $1", [copy.id]);
  await v.goto(`${site}${DARKROOM}?photo=${id}`);
  await v.until(SHOWN);
  check("but not a hidden one", (await v.evaluate(`${strip}.length`)) === 0 && (await asVisitor("photos", copy.id)).length === 0);
  await db.query("update photos set hidden = false, album_id = null where id = $1", [copy.id]);
  await v.goto(`${site}${DARKROOM}?photo=${id}`);
  await v.until(`${strip}.length===2`);
  await v.click(`${strip}[1]`);
  check("a version in another album opens there", await v.until(`location.pathname==='/photos'&&location.search.includes('${copy.id}')&&document.querySelector('[role=dialog]')?.textContent.includes('Two looks, turned')`));
  check("no errors for visitors", !v.problems.length, v.problems.slice(0, 3));
  await db.query("update photos set album_id = $2 where id = $1", [copy.id, original.album_id]);

  // save the draft as a copy; copy from an old save
  const second = ids.photo(28);
  const url = (await row("photo", second)).image_url;
  await p.goto(site + DARKROOM);
  await p.click(tileButton(second, "edit"));
  await p.until("!!document.querySelector('form [data-testid=composer] canvas')", 20000);
  await p.click(byText("⇄ flip", "form button"));
  await p.click("document.querySelector('[data-testid=composer-save]')");
  check("an edit is saved", await eventually(async () => (await row("photo", second)).flipped, 20000));
  await p.until("document.querySelector('[data-testid=composer]').textContent.includes('✓ saved')", 20000);
  await p.click(byText("↻ right", "form button"));
  await p.click(byText("save as a copy", "form button"));
  const saved = await eventually(async () => (await versions("photo", url)).find((r) => r.id !== second && r.rendered_url), 25000);
  check("“save as a copy” puts the changes in a new photo", saved?.rotation === 90 && saved.flipped, saved);
  check("and not in this one", (await row("photo", second)).rotation === 0);
  check("the editor says so", await p.until("document.querySelector('[data-testid=composer]').textContent.includes('saved as a new photo')", 20000));
  await p.click(byText("history", "form button"));
  await p.until("document.querySelectorAll('[data-testid=composer-history] img').length>=1");
  await p.click("[...document.querySelectorAll('[data-testid=composer-history] button')].filter(b=>b.textContent.includes('⧉ copy')).at(-1)");
  const old = await eventually(async () => (await versions("photo", url)).find((r) => r.id !== second && r.id !== saved.id), 20000);
  check("an old save can become a copy", old && !old.flipped && old.rotation === 0, old);

  // files are shared, so deleting one version for good must not break another
  const shared = await row("photo", ids.photo(29));
  await p.goto(site + DARKROOM);
  await p.click(tileButton(shared.id, "make a copy to edit"));
  const twin = await eventually(async () => (await versions("photo", shared.image_url)).find((r) => r.id !== shared.id));
  await db.query("update photos set removed_at = now() where id = $1", [shared.id]);
  await p.goto(`${site}/admin/deleted`);
  // (The list is loaded again when pictures have been finished in the background.)
  await p.until("!document.body.textContent.includes('updating pictures')", 20000);
  await p.click(`[...document.querySelector('[data-deleted-id="${shared.id}"]').querySelectorAll('button')].find(b=>b.textContent.includes('forever'))`);
  check("deleting one version for good keeps the file for the other", (await eventually(async () => !(await row("photo", shared.id)))) && fileExists(twin.image_url));
  await db.query("update photos set removed_at = now() where id = $1", [twin.id]);
  await p.goto(`${site}/admin/deleted`);
  await p.click(`[...document.querySelector('[data-deleted-id="${twin.id}"]').querySelectorAll('button')].find(b=>b.textContent.includes('forever'))`);
  check("deleting the last version removes the file", (await eventually(async () => !(await row("photo", twin.id)))) && (await eventually(() => !fileExists(twin.image_url))));

  // astrophotos
  const astro = ids.astro(5);
  await p.goto(`${site}/astronomy/photo/${astro}`);
  await p.click(byText("⧉ make a copy"));
  await p.until("!!document.querySelector('form [data-testid=composer] canvas')", 20000);
  const astroCopy = await p.evaluate("document.querySelector('form input[name=id]').value");
  check("an astrophoto can be copied, details included", astroCopy !== astro && (await row("astro", astroCopy))?.telescope === "askar 71f");
  await p.click(byText("cancel", "form button"));
  check("closing the editor shows the copy, with both versions listed", await p.until(`location.pathname.endsWith('${astroCopy}')&&document.querySelectorAll('[data-testid=versions] a').length===2`));
  await db.query("delete from astrophotos where id = $1", [astroCopy]);
  check("no errors while copying", !p.problems.length, p.problems.slice(0, 3));
}

export default async function (ctx) {
  await ctx.together(dates, undo, copies, viewer, tagging, onAPhone);
}
