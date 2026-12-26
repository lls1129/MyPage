// Bringing things back from a backup: only what is missing, exactly as it was,
// and nothing that is on the site changes.

import fs from "node:fs";
import path from "node:path";
import { downloadZip } from "client-zip";
import { byText } from "../support/browser.mjs";
import { ids } from "../support/content.mjs";
import { createDatabase } from "../support/database.mjs";
import { eventually } from "../support/patience.mjs";
import { OUTPUT } from "../support/site.mjs";

/** It takes the whole site apart. */
export const alone = true;

const FOLDER = path.join(OUTPUT, "restore");
const CLIP = fs.readFileSync(path.resolve(import.meta.dirname, "../support/files/clip.mp4"));
const BOX = "document.querySelector('[data-testid=restore]')";
const INPUT = "[data-testid=restore] input[accept*=zip]";
const says = (text) => `${BOX}.textContent.includes(${JSON.stringify(text)})`;
const button = (text) => byText(text, "[data-testid=restore] button");
const tick = (group, name) => `[...document.querySelectorAll('[data-group="${group}"] label')].find(l=>l.textContent.includes(${JSON.stringify(name)}))?.querySelector('input')`;
const LATE = "already deleted when the backup was made";

export default async function ({ site, check, tab, db, backend, headers, shot }) {
  const tables = (await db.query("select tablename from pg_tables where schemaname = 'public' order by 1")).rows.map((r) => r.tablename);
  /** The whole database as text, by table. (Finished album covers are made
   *  again whenever a photo in the album comes or goes.) */
  const everything = async () => {
    const all = {};
    for (const t of tables) {
      const rows = JSON.parse((await db.query(`select coalesce(json_agg(t), '[]')::text as j from ${t} t`)).rows[0].j);
      if (t === "albums") for (const r of rows) for (const k of ["url", "key", "w", "h"]) delete r[`rendered_${k}`];
      all[t] = rows.filter((r) => r.key !== "last_backup").map((r) => JSON.stringify(r)).sort();
    }
    return all;
  };
  const same = (a, b) => tables.filter((t) => a[t].join("\n") !== b[t].join("\n"));
  /** The first difference between two states, for the report. */
  const differ = (a, b) =>
    same(a, b).map((t) => {
      const [x, y] = [a[t].find((r) => !b[t].includes(r)), b[t].find((r) => !a[t].includes(r))].map((r) => JSON.parse(r ?? "{}"));
      return [t, a[t].length, b[t].length, x.id === y.id ? Object.fromEntries(Object.keys(x).filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])).map((k) => [k, [x[k], y[k]]])) : [x, y]];
    });
  const one = async (table, id) => (await db.query(`select * from ${table} where id = $1`, [id])).rows[0];
  const place = (url) => url.split("/object/public/")[1];
  const groups = (p) => p.evaluate("Object.fromEntries([...document.querySelectorAll('[data-group]')].map(g=>[g.dataset.group,[...g.querySelectorAll('li label > span:last-child > span:first-child')].map(s=>s.textContent)]))");

  // Something of everything, all pictures finished, and a backup of it.
  await db.query("update photos set removed_at = '2026-12-01' where id = $1", [ids.photo(6)]);
  await db.query("insert into app_settings (key, value) values ('photos_album_order', $1) on conflict (key) do update set value = excluded.value", [JSON.stringify([ids.albums.travels, ids.albums.cats])]);
  await db.query("update blog_posts set body = body || ' (and something added later)', updated_at = now() where slug = 'staying-soft'");
  const home = (await one("photos", ids.photo(10))).image_url.split("/photos/")[0];
  // (Two songs of one's own, of which the second gets lost.)
  const [kept, gone] = ["a", "b"].map((x) => `music/00000000-0000-4000-8000-00000000000${x}.mp4`);
  const songs = [kept, gone].map((path, i) => ({ id: path.slice(6, -4), title: ["Paper boats", "Tin rain"][i], by: "me", url: `${home}/videos/${path}`, seconds: 3 }));
  for (const path of [kept, gone]) backend.files.set(`videos/${path}`, { body: Buffer.concat([CLIP, Buffer.from(path)]), type: "video/mp4" });
  const music = (list) => db.query("insert into app_settings (key, value) values ('music', $1) on conflict (key) do update set value = excluded.value", [JSON.stringify({ shown: true, tunes: true, songs: list })]);
  await music(songs);
  const p = await tab({ as: "admin", width: 1000, height: 1100 });
  await p.goto(`${site}/admin/deleted`);
  await p.until("!document.body.textContent.includes('updating pictures')&&document.readyState==='complete'");
  await eventually(async () => (await db.query("select 1 from photos where rendered_url is null and removed_at is null")).rows.length === 0, 60000);
  await p.until("!document.body.textContent.includes('updating pictures')", 60000);
  fs.rmSync(FOLDER, { recursive: true, force: true });
  await p.downloadTo(FOLDER);
  await p.goto(`${site}/admin/backup`);
  const before = await everything();
  const files = new Map(backend.files);
  await p.click(byText("download everything", "button"));
  const zip = await eventually(() => fs.existsSync(FOLDER) && fs.readdirSync(FOLDER).find((f) => f.endsWith(".zip")), 40000);
  check("there is a backup to begin with", !!zip);
  const backup = path.join(FOLDER, zip);

  // files that aren't one
  const [picture, other] = [path.join(FOLDER, "photo.zip"), path.join(FOLDER, "holiday.zip")];
  fs.writeFileSync(picture, files.get("photos/photo-1.png").body);
  fs.writeFileSync(other, Buffer.from(await downloadZip([{ name: "holiday/1.txt", input: "sun" }]).arrayBuffer()));
  await p.goto(`${site}/admin/backup`);
  await p.attach(INPUT, [picture]);
  check("a file that isn't a ZIP is refused", await p.until(says("not a zip file")), await p.evaluate(`${BOX}.textContent`));
  await p.attach(INPUT, [other]);
  check("and a ZIP that isn't a backup", await p.until(says("isn’t a backup of this site")), await p.evaluate(`${BOX}.textContent`));
  await p.attach(INPUT, [backup]);
  check("a site that has it all is told so", await p.until(says("nothing is missing ✿"), 20000), await p.evaluate(`${BOX}.textContent`));

  // Now things get lost.
  const cat = await one("photos", ids.photo(10));
  const harbour = await one("photos", ids.photo(13));
  for (const url of [cat.image_url, cat.rendered_url, harbour.image_url, harbour.rendered_url]) backend.files.delete(place(url));
  backend.files.delete("photos/photo-5.png"); // only the file
  await db.query("delete from photos where id = any($1)", [[cat.id, harbour.id, ids.photo(6)]]);
  await db.query("delete from albums where id = $1", [ids.albums.cats]);
  await db.query("delete from pets where id = $1", [ids.pets.miso]);
  await db.query("delete from pins where id = $1", [ids.pin(2)]);
  await db.query("delete from app_settings where key = 'photos_album_order'");
  await music(songs.slice(0, 1));
  backend.files.delete(`videos/${gone}`);
  const [post] = (await db.query("delete from blog_posts where id = (select id from blog_posts where published and removed_at is null order by posted_on desc limit 1) returning *")).rows;
  // Meanwhile life goes on: another album of that name, another caption.
  const newer = (await db.query("insert into albums (name, slug, kind) values ('Cats', 'cats', 'photos') returning id")).rows[0].id;
  await db.query("update photos set caption = 'written since' where id = $1", [ids.photo(2)]);

  await p.goto(`${site}/admin/backup`);
  await p.attach(INPUT, [backup]);
  await p.until(button("bring back"), 20000);
  const list = await groups(p);
  check("it lists what is missing, and nothing else", JSON.stringify(Object.keys(list)) === JSON.stringify(["lost files", "albums", "photos", "posts", "pins", "pets", "songs", "everything else", LATE])
    && list.albums.join() === "Cats" && list.photos.length === 2 && list.photos.includes("Harbour") && list.posts.join() === post.title && list.pins.join() === "Home" && list.pets.join() === "Miso" && list.songs.join() === "me - Tin rain" && list[LATE].length === 1, list);
  check("only the lost file is ticked", await p.evaluate(`${BOX}.querySelectorAll('input:checked').length===1&&${tick("lost files", "file")}.checked`));
  check("an album says what goes back into it", await p.evaluate(`document.querySelector('[data-group=albums]').textContent.includes('3 photos go back into it')`), await p.evaluate("document.querySelector('[data-group=albums]').textContent"));
  check("photos can be recognised by their picture", await p.until("[...document.querySelectorAll('[data-group=photos] img')].filter(i=>i.naturalWidth>1).length===2"));
  await p.evaluate("document.querySelector('[data-group=photos]').scrollIntoView()");
  await shot(p, "list");

  // One photo. The album it was in is brought back later.
  await p.click(tick("photos", "from “Cats”"));
  await p.click(button("bring the album back, too"));
  check("it offers the album a photo was in", await p.evaluate(`${tick("albums", "Cats")}.checked`));
  await p.click(tick("albums", "Cats"));
  await p.click(button("bring back"));
  check("chosen things come back", await p.until(says("2 things are back on your site"), 20000), await p.evaluate(`${BOX}.textContent`));
  await shot(p, "done");
  check("a photo without its album is in none", (await one("photos", cat.id))?.album_id === null);
  await p.click(button("what else is missing"));
  await p.until("document.querySelector('[data-group=albums]')", 20000);
  check("a second look knows what has come back", await p.evaluate("document.querySelector('[data-group=albums]').textContent.includes('4 photos go back into it')") && !(await groups(p)).photos.some((n) => n !== "Harbour"), await groups(p));
  await p.click(tick("albums", "Cats"));
  await p.click(button("bring back"));
  await p.until(says("it’s back on your site"), 20000);
  const album = await one("albums", ids.albums.cats);
  check("the album gets another address, as its own is taken now", album?.name === "Cats" && album.slug === "cats-2" && (await one("albums", newer)).slug === "cats", album?.slug);
  check("the photo is what it was", JSON.stringify(await one("photos", cat.id)) === JSON.stringify(cat), await one("photos", cat.id));
  const inside = (await db.query("select id from photos where album_id = $1 order by id", [ids.albums.cats])).rows.map((r) => r.id);
  check("and the others are in the album again", inside.join() === [9, 10, 11, 12].map(ids.photo).join(), inside);
  check("nothing else came back", !(await one("photos", harbour.id)) && !(await one("pets", ids.pets.miso)));

  // Without a connection.
  await p.click(button("what else is missing"));
  await p.until("document.querySelector('[data-group=photos]')", 20000);
  await p.click(tick("photos", "Harbour"));
  await p.block("*/storage/v1/object/upload/*");
  await p.click(button("bring back"));
  check("a broken connection is told in plain words", await p.until(says("the connection broke off"), 20000), await p.evaluate(`${BOX}.textContent`));
  check("and leaves no photo without its picture", !(await one("photos", harbour.id)));
  await p.block();

  // The rest at once.
  await p.attach(INPUT, [backup]);
  await p.until(button("choose everything"), 20000);
  await p.click(button("choose everything"));
  check("“everything” leaves out what had been deleted before", !(await p.evaluate(`${tick(LATE, "photo:")}.checked`)));
  await p.click(button("bring back"));
  await p.until(says("done ✿"), 30000);
  const after = await everything();
  const wanted = structuredClone(before);
  const swap = (table, id, change) => (wanted[table] = wanted[table].flatMap((r) => (JSON.parse(r).id === id ? (change ? [JSON.stringify({ ...JSON.parse(r), ...change })] : []) : [r])));
  swap("photos", ids.photo(2), { caption: "written since" });
  swap("photos", ids.photo(6), null);
  swap("albums", ids.albums.cats, { slug: "cats-2" });
  after.albums = after.albums.filter((r) => JSON.parse(r).id !== newer);
  // (The list of songs was saved again when one was put back.)
  for (const all of [wanted, after]) all.app_settings = all.app_settings.map((r) => JSON.stringify(((s) => (s.key === "music" ? { ...s, updated_at: 0 } : s))(JSON.parse(r))));
  for (const t of tables) (wanted[t].sort(), after[t].sort());
  check("the site is what it was, and what was changed since is still there", !same(wanted, after).length, differ(wanted, after));
  const different = () => [...files].filter(([name, f]) => !backend.files.get(name)?.body.equals(f.body) || backend.files.get(name).type !== f.type).map(([name]) => name).filter((name) => !name.includes(ids.photo(6)) && !name.includes("rendered/album/"));
  check("so are its files", !different().length, different().slice(0, 5));

  await p.click(button("what else is missing"));
  await p.until(tick(LATE, "photo:"), 20000);
  await p.click(tick(LATE, "photo:"));
  await p.click(button("bring back"));
  await p.until(says("it’s back on your site"), 20000);
  check("something that had been deleted before comes back visible", (await one("photos", ids.photo(6)))?.removed_at === null);

  // The worst case: a new project, with the first post its SQL puts there.
  await db.query(`truncate ${tables.join(", ")}`);
  backend.files.clear();
  const [first] = (await (await createDatabase({ upTo: 33 })).query("select row_to_json(p)::text as j from blog_posts p")).rows;
  const its = Object.keys(JSON.parse(first.j)).join(", "); // (it doesn't know the newer columns)
  await db.query(`insert into blog_posts (${its}) select ${its} from json_populate_record(null::blog_posts, $1::json)`, [first.j]);
  await p.goto(`${site}/admin/backup`);
  await p.attach(INPUT, [backup]);
  await p.until(button("choose everything"), 20000);
  await p.click(button("choose everything"));
  await p.click(button("bring back"));
  check("an empty site gets everything back", await p.until(says("done ✿"), 60000), await p.evaluate(`${BOX}.textContent`));
  const again = await everything();
  // Except for what had been deleted, and finished pictures of earlier edits.
  const all = { ...before };
  const dead = new Set();
  for (const t of tables.filter((t) => t !== "external_meal_snapshots")) {
    all[t] = before[t].filter((r) => !JSON.parse(r).removed_at || !dead.add(JSON.parse(r).id));
  }
  const old = (rows) => rows.map((r) => ({ ...JSON.parse(r), rendered_url: 0, rendered_key: 0, rendered_w: 0, rendered_h: 0 })).filter((r) => !dead.has(r.target_id)).map((r) => JSON.stringify(r)).sort();
  [all.edit_versions, again.edit_versions] = [old(before.edit_versions), old(again.edit_versions)];
  check("every row of it", !same(all, again).length, differ(all, again));
  const named = Object.entries(all).flatMap(([t, rows]) => (t === "edit_versions" ? [] : rows)).join("\n");
  const lost = [...files.keys()].filter((name) => named.includes(`/public/${name}`) && !backend.files.has(name));
  check("and every picture", !lost.length, lost.slice(0, 5));

  // The same requests, sent by others.
  await db.query("delete from pets where id = $1", [ids.pets.miso]);
  const pets = [JSON.parse(before.pets.find((r) => r.includes(ids.pets.miso)))];
  const sent = p.requests.filter((r) => r.method === "POST" && r.url.endsWith("/admin/backup") && r.body?.startsWith("["));
  const action = (r) => Object.entries(r?.headers ?? {}).find(([h]) => h.toLowerCase() === "next-action")?.[1];
  const [put, sign] = [action(sent.find((r) => r.body.startsWith('["'))), action(sent.find((r) => r.body.startsWith('[["')))];
  const ask = (who, id, args) =>
    fetch(`${site}/admin/backup`, {
      method: "POST",
      redirect: "manual",
      headers: { "next-action": id, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: site, ...headers(who) },
      body: JSON.stringify(args),
    }).then((r) => r.text());
  await Promise.all(["visitor", null].map((who) => ask(who, put, ["pets", pets])));
  check("nobody else can put anything back", !!put && !(await one("pets", ids.pets.miso)));
  const slots = await Promise.all(["visitor", null, "admin"].map((who) => ask(who, sign, [[`${harbour.image_url}x`]])));
  check("or gets a place to upload to", !!sign && slots.map((t) => /"token"/.test(t)).join() === "false,false,true", slots.map((t) => t.slice(-200)));
  const outside = await ask("admin", sign, [["https://example.com/storage/v1/object/public/photos/a.jpg", harbour.image_url.replace("photo-13", "../secrets/a")]]);
  check("and files only go to this site's storage", !/"token"/.test(outside) && outside.includes("isn’t a file of this site"), outside.slice(-300));
  await ask("admin", put, ["pets", pets]);
  check("the admin can", !!(await one("pets", ids.pets.miso)));
  check("made-up tables lead nowhere", (await ask("admin", put, ["users", pets])).includes("unknown table"));

  const phone = await tab({ as: "admin", phone: true, width: 390, height: 844 });
  await db.query("delete from pins where id = $1", [ids.pin(2)]);
  await phone.goto(`${site}/admin/backup`);
  await phone.attach(INPUT, [backup]);
  await phone.until(button("bring back"), 20000);
  check("the list fits a phone", await phone.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  await shot(phone, "phone");
  await phone.click(tick("pins", "Home"));
  await phone.click(button("bring back"));
  await phone.until(says("it’s back on your site"), 20000);

  // (The browser reports what was missing or cut off on purpose.)
  const real = [...p.problems, ...phone.problems].filter((t) => !t.includes("/storage/v1/"));
  check("no errors on the page", !real.length, real.slice(0, 3));
}
