// The backup: is really everything in the file, and does nobody else get it?

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { byText } from "../support/browser.mjs";
import { ids } from "../support/content.mjs";
import { createDatabase } from "../support/database.mjs";
import { eventually, sleep } from "../support/patience.mjs";
import { OUTPUT } from "../support/site.mjs";

/** It compares the file with the whole database. */
export const alone = true;

const FOLDER = path.join(OUTPUT, "backup");
const START = byText("download everything", "button");
const BOX = "document.querySelector('[data-testid=backup]')";
const says = (text) => `${BOX}.textContent.includes(${JSON.stringify(text)})`;

/** Names and contents of a ZIP whose files aren't compressed. */
function unpack(zip) {
  const files = new Map();
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  let at = zip.readUInt32LE(end + 16);
  for (let n = zip.readUInt16LE(end + 10); n > 0; n--) {
    const [size, nameLength, extra, comment] = [zip.readUInt32LE(at + 24), ...[28, 30, 32].map((o) => zip.readUInt16LE(at + o))];
    const start = zip.readUInt32LE(at + 42);
    const body = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
    files.set(zip.toString("utf8", at + 46, at + 46 + nameLength), zip.subarray(body, body + size));
    at += 46 + nameLength + extra + comment;
  }
  return files;
}

export default async function ({ site, check, tab, db, backend, headers, shot }) {
  fs.rmSync(FOLDER, { recursive: true, force: true });
  const downloads = () => (fs.existsSync(FOLDER) ? fs.readdirSync(FOLDER).filter((f) => f.endsWith(".zip")) : []);
  const tables = (await db.query("select tablename from pg_tables where schemaname = 'public' order by 1")).rows.map((r) => r.tablename);
  const rows = async (table, from = db) => JSON.parse((await from.query(`select coalesce(json_agg(t), '[]')::text as j from ${table} t`)).rows[0].j);

  // Something in every table, more than fits in one answer from the server,
  // one deleted photo, and one whose file is gone.
  await db.query("insert into meal_status (meal_id) values ('52772') on conflict do nothing");
  const { id: post } = (await db.query("insert into blog_posts (slug, title, body, posted_on, published) values ('backup-comments', 'With comments', 'x', '2026-02-02', true) returning id")).rows[0];
  await db.query("insert into blog_comments (post_id, name, body, shown) values ($1, 'Ann', 'shown', true), ($1, 'Bo', 'waiting', false)", [post]);
  await db.query("insert into blog_likes (post_id, reader) values ($1, 'one'), ($1, 'two')", [post]);
  await db.query("insert into wishes (name, body, shown) values ('Ann', 'snow', true), ('', 'waits', false)");
  await db.query("insert into external_meal_snapshots (meal_id, name) values ('52772', 'Teriyaki') on conflict do nothing");
  await db.query(
    `insert into edit_versions (target_kind, target_id, edits, edits_key)
     select 'photo', $1, jsonb_build_object('note', repeat('x', 20000)), 'backup test ' || n from generate_series(1, 230) n`,
    [ids.photo(1)]
  );
  await db.query("update photos set removed_at = now() where id = $1", [ids.photo(24)]);
  const lost = (await db.query("select image_url from photos where id = $1", [ids.photo(25)])).rows[0].image_url;
  backend.files.delete(lost.split("/object/public/")[1]);
  const formerCover = lost.replace("photo-25", "deleted-cover");
  await db.query("update albums set cover_history = $1 where id = $2", [JSON.stringify([{ url: formerCover, crops: [] }]), ids.albums.nebulae]);

  const p = await tab({ as: "admin", height: 900 });
  await p.downloadTo(FOLDER);
  await p.goto(`${site}/admin`);
  check("the admin page says that there is no backup yet", await p.until("document.body.textContent.includes('you haven’t made one yet')"));
  await p.click("[...document.querySelectorAll('main a')].find(a=>a.href.endsWith('/admin/backup'))");
  await p.until(`location.pathname==='/admin/backup'&&!!${START}`);

  // stopped halfway
  await p.cdp("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: -1, uploadThroughput: -1 });
  await p.click(START);
  check("it shows how far it is", await p.until(`/picture \\d+ of \\d+/.test(${BOX}.textContent)`));
  await shot(p, "busy");
  await p.click(byText("cancel", "button"));
  check("it can be cancelled", await p.until(`!!${START}&&!${says("picture")}`));
  await p.cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // pictures that can't be reached
  await p.block("*/storage/v1/object/public/*");
  await p.click(START);
  check("without the pictures it says that there is no backup", await p.until(`${says("no backup was made")}&&${says("can’t be reached")}`, 20000), await p.evaluate(`${BOX}.textContent`));
  check("and saves nothing", downloads().length === 0 && !backend.writes.some((w) => w.body?.key === "last_backup"), downloads());
  await p.block();

  // the real thing
  await p.evaluate(`(()=>{const {click}=HTMLAnchorElement.prototype,ask=window.fetch;window.__late=null;
    HTMLAnchorElement.prototype.click=function(){if(this.download)window.__late=[];click.call(this)};
    window.fetch=(what,...more)=>{window.__late?.push(String(what?.url??what));return ask(what,...more)}})()`);
  await p.click(START);
  check("it finishes", await p.until(says("done ✿"), 40000), await p.evaluate(`${BOX}.textContent`));
  await sleep(600);
  // (While an iPhone asks whether to download, a page can't reach its site, and Next.js starts it over.)
  check("saving the file comes last, and nothing needs the connection after that", await p.evaluate("window.__late?.length===0"), await p.evaluate("window.__late"));
  check("the site knows by then that there is one", backend.writes.some((w) => w.body?.key === "last_backup"));
  await shot(p, "done");
  const today = await p.evaluate("(d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-'))(new Date())");
  await eventually(() => downloads().length);
  check("the file is named after the day", downloads().join() === `my-world-${today}.zip`, downloads());
  const file = path.join(FOLDER, downloads()[0]);
  let verdict = "";
  try {
    verdict = execFileSync("unzip", ["-tqq", file], { encoding: "utf8", stdio: "pipe" });
  } catch (e) {
    verdict = `${e.stdout}${e.stderr}` || e.message;
  }
  check("another program can open it, and nothing in it is damaged", verdict === "", verdict.slice(0, 400));

  const files = unpack(fs.readFileSync(file));
  const json = (name) => JSON.parse(files.get(`data/${name}.json`)?.toString("utf8") ?? "null");
  const empty = await createDatabase();
  await empty.exec("set session_replication_role = replica; truncate " + tables.join(", "));
  for (const table of tables) {
    const sorted = (list) => (list ?? []).filter((r) => r.key !== "last_backup").map((r) => JSON.stringify(r)).sort().join("\n");
    const [want, got] = [await rows(table), json(table)];
    check(`every row of ${table} is in it`, want.length > 0 && sorted(want) === sorted(got), `${got?.length} of ${want.length}`);
    await empty.query(`insert into ${table} select * from json_populate_recordset(null::${table}, $1::json)`, [JSON.stringify(got)]);
    check(`and ${table} can be put back into an empty database`, sorted(want) === sorted(await rows(table, empty)));
  }
  await empty.close();

  const wanted = new Set();
  for (const table of tables) {
    const list = await rows(table);
    if (table === "edit_versions") for (const r of list) delete r.rendered_url;
    for (const [url] of JSON.stringify(list).matchAll(/http:[^\s"'\\()<>#]+\/object\/public\/[^\s"'\\()<>#?]+/g)) wanted.add(url);
  }
  const where = new Map(json("files")?.map((f) => [f.address, f.file]));
  const readme = files.get("README.txt")?.toString("utf8") ?? "";
  const stored = (url) => backend.files.get(decodeURIComponent(url.split("/object/public/")[1]))?.body;
  const there = [...wanted].filter(stored);
  const wrong = there.filter((url) => !files.get(where.get(url))?.equals(stored(url)));
  check("every picture is in it, byte for byte", there.length > 30 && !wrong.length, { pictures: there.length, wrong: wrong.slice(0, 5) });
  const gone = [...wanted].filter((url) => !stored(url) && url !== formerCover);
  check("a picture that is gone is named, on the page and in the file", gone.includes(lost) && gone.every((url) => readme.includes(url)) && (await p.evaluate(`${says(lost)}&&${says("it doesn’t exist any more")}`)), gone);
  check("but not a cover from long ago", !readme.includes(formerCover) && !(await p.evaluate(says("deleted-cover"))));
  check("deleted photos have a folder of their own", [...where].some(([url, name]) => name.startsWith("recently deleted/photos/") && url.includes("/photos/")));
  check("no file is in it that nothing leads to", [...files.keys()].every((n) => /^(data\/|README\.txt$)|\.md$/.test(n) || [...where.values()].includes(n)));
  check("posts are there as text", [...files.keys()].some((n) => /^blog\/.+\.md$/.test(n)));

  const remembers = "location.pathname==='/admin'&&/last one: \\w+ \\d+, \\d{4}/.test(document.body.textContent)";
  await p.evaluate("history.back()");
  check("the admin page remembers the day", await p.until(remembers), await p.evaluate("[location.pathname,document.querySelector('main').textContent.match(/you haven’t made one yet/)?.[0]]"));
  await p.goto(`${site}/admin/backup`);
  await p.click(byText("← admin home", "main a"));
  check("also when one goes there by the link", await p.until(remembers));
  await p.evaluate("[...document.querySelectorAll('a')].find(a=>a.href.endsWith('/admin/backup')).scrollIntoView({block:'center'})");
  await shot(p, "admin-home");

  // The same request, sent by others.
  const call = p.requests.find((r) => r.method === "POST" && r.url.endsWith("/admin/backup") && r.body === "[null]");
  const action = Object.entries(call?.headers ?? {}).find(([h]) => h.toLowerCase() === "next-action")?.[1];
  const ask = async (who, args = [null]) => {
    const r = await fetch(`${site}/admin/backup`, {
      method: "POST",
      redirect: "manual",
      headers: { "next-action": action, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: site, ...headers(who) },
      body: JSON.stringify(args),
    });
    return r.text();
  };
  const first = await ask("admin");
  check("a big database comes in parts that Vercel can send", first.includes("backup test 1") && !first.includes("In the secret album") && first.length < 4_000_000, first.length);
  const photos = [{ table: "photos", after: null }];
  const [mine, visitors, strangers] = await Promise.all([ask("admin", photos), ask("visitor", photos), ask(null, photos)]);
  check("only the admin gets any of it", mine.includes("In the secret album") && [visitors, strangers].every((t) => !t.includes("In the secret album") && t.length < 100_000), [mine.length, visitors.length, strangers.length]);
  check("made-up table names lead nowhere", (await ask("admin", [{ table: "users", after: null }])).includes("unknown table"));
  // (The browser reports the pictures that were cut off or missing on purpose.)
  const real = p.problems.filter((t) => !t.includes("/storage/v1/"));
  check("no errors on the page", !real.length, real.slice(0, 3));

  const phone = await tab({ as: "admin", phone: true, width: 390, height: 844 });
  await phone.goto(`${site}/admin/backup`);
  check("it fits a phone", await phone.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  await shot(phone, "phone");

  backend.files.set(lost.split("/object/public/")[1], { body: Buffer.from(""), type: "image/png" });
}
