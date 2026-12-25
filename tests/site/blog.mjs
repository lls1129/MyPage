// Writing on the site: drafts, publishing, pictures, deleting, and that text
// typed into a post can never run as code.

import fs from "node:fs";
import path from "node:path";
import { byText } from "../support/browser.mjs";
import { ids } from "../support/content.mjs";
import { eventually, sleep } from "../support/patience.mjs";
import { picture, withCameraNotes } from "../support/pictures.mjs";
import { previewOf } from "../support/preview.mjs";
import { OUTPUT } from "../support/site.mjs";

const TITLE = "document.querySelector('input[aria-label=title]')";
const TEXT = "document.querySelector('textarea[aria-label=text]')";
const PREVIEW = "document.querySelector('[data-testid=preview]')";
const STATUS = "[...document.querySelectorAll('[role=status]')].map(e=>e.textContent).join(' | ')";
const button = (name) => byText(name, "button");
const tool = (name) => `document.querySelector('[role=toolbar] button[aria-label="${name}"]')`;
const html = async (url, options) => (await fetch(url, options)).text();

const post = (db, slug) => db.query("select * from blog_posts where slug = $1 order by removed_at nulls first", [slug]).then((r) => r.rows[0]);
const add = (db, p) => {
  const row = { body: "Some text.", excerpt: "", tags: [], posted_on: "2026-03-01", published: true, ...p };
  const keys = Object.keys(row);
  return db.query(`insert into blog_posts (${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) returning *`, Object.values(row)).then((r) => r.rows[0]);
};

export default async function (ctx) {
  await ctx.together(moved, writing, safety, twoPlaces, pictures, fromTheSite, deleting, access, phone);
}

/** The post that used to be a file is still there, word for word. */
async function moved({ site, check }) {
  const page = await html(`${site}/blog/staying-soft`);
  const words = (s) => s.replace(/&#x27;/g, "'").replace(/<[^>]+>/g, " ").replace(/[*#>]|^- /gm, " ").replace(/\s+/g, " ");
  const seen = words(page);
  const file = fs.readFileSync(path.resolve(import.meta.dirname, "../../content/blog/staying-soft.mdx"), "utf8");
  const missing = file.split(/\n\s*\n/).map((b) => words(b).trim()).filter((b) => b && !seen.includes(b));
  check("the old post reads the same", !missing.length, missing);
  check("with its headings, list and quote", (page.match(/<h2/g) ?? []).length >= 3 && page.includes("<blockquote") && (page.match(/<li class="mb-1"/g) ?? []).length === 4);
  check("and its date and tags", page.includes("May 4, 2026") && page.includes("tag=soft") && page.includes("tag=thoughts"));
  check("an unknown post isn't found", (await fetch(`${site}/blog/nothing-here`)).status === 404);
}

async function writing({ site, check, tab, db, shot }) {
  const p = await tab({ as: "admin", height: 1000 });
  await p.goto(`${site}/blog`);
  await p.click(byText("write a post"));
  await p.until(TITLE);
  await p.fill(TITLE, "A Quiet Night, Part 1");
  await p.click(TEXT);
  await p.type("The sky was clear and the kettle was warm.\nSecond line.");
  await p.key("Enter");
  await p.key("Enter");
  await p.click(tool("heading"));
  await p.type("what we saw");
  await p.key("Enter");
  await p.key("Enter");
  await p.click(tool("bold"));
  await p.type("Orion");
  check("buttons mark up the text", (await p.evaluate(`${TEXT}.value`)) === "The sky was clear and the kettle was warm.\nSecond line.\n\n## what we saw\n\n**Orion**", await p.evaluate(`${TEXT}.value`));
  check("the preview shows how it will look", await p.until(`${PREVIEW}.querySelector('h2')?.textContent==='what we saw'&&${PREVIEW}.querySelector('strong')?.textContent==='Orion'&&!!${PREVIEW}.querySelector('br')`));
  await p.key("z", 4, "undo");
  check("undo works after a button", !(await p.evaluate(`${TEXT}.value`)).includes("Orion"), await p.evaluate(`${TEXT}.value`));
  await p.key("z", 12, "redo");
  await p.until(`${TEXT}.value.includes('**Orion**')`, 2000);
  await shot(p, "editor");

  await p.click(button("save draft"));
  check("a draft can be saved", await p.until(`${STATUS}.includes('draft saved')`), await p.evaluate(STATUS));
  const slug = "a-quiet-night-part-1";
  const draft = await post(db, slug);
  check("with an address from its title", draft && !draft.published && draft.posted_on === null, draft);
  check("the page address points at it now", await p.until(`location.search==='?post=${draft?.id}'`));
  check("the text stays while that happens", (await p.evaluate(`${TEXT}.value`)).endsWith("**Orion**"));

  const places = { "the blog": "/blog", "the home page": "/", "the feed": "/blog/rss.xml", "the sitemap": "/sitemap.xml", "the search": "/search?q=kettle" };
  const found = async (slug) => Object.fromEntries(await Promise.all(Object.entries(places).map(async ([name, url]) => [name, (await html(site + url)).includes(`/blog/${slug}`)])));
  const before = await found(slug);
  check("visitors don't see a draft anywhere", !Object.values(before).includes(true), before);
  check("not even with its address", (await fetch(`${site}/blog/${slug}`)).status === 404);
  await p.click(byText("see it as a page"));
  check("the admin can look at it", await p.until("document.body.textContent.includes('only you can see this page')&&!!document.querySelector('#post-body h2')"));
  await p.click(byText("edit"));
  await p.until(TITLE);

  // a second round of changes, then publishing
  await p.fill(TITLE, "A Quiet Night");
  await p.fill("document.querySelector('input[placeholder=\"soft, night sky\"]')", "Night Sky, soft");
  await p.click(button("publish"));
  check("it can be published", await p.until(`${STATUS}.includes('published ✿')`), await p.evaluate(STATUS));
  const done = (await db.query("select *, posted_on::text as day from blog_posts where id = $1", [draft?.id])).rows[0];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
  check("a draft's address still follows its title", done?.slug === "a-quiet-night", done?.slug);
  check("it carries today's date", done?.day === today, [done?.day, today]);
  check("tags and summary are stored", done?.tags.join() === "night sky,soft" && done.excerpt.startsWith("The sky was clear"), done);
  const after = await found("a-quiet-night");
  check("now it's everywhere", !Object.values(after).includes(false), after);
  const page = await html(`${site}/blog/a-quiet-night`);
  check("and visitors can read it", page.includes("the kettle was warm.<br/>") && page.includes(">Orion</strong>"));

  await p.click(TEXT);
  await p.key("End", 0, "moveToEndOfDocument");
  await p.type(" and the Pleiades");
  await p.key("s", 4);
  check("⌘S saves changes", await p.until(`${STATUS}.includes('saved ✿')`));
  check("and visitors see them", (await html(`${site}/blog/a-quiet-night`)).includes("Pleiades"));
  await p.click(button("take offline"));
  check("it can be taken offline", (await p.until(`${STATUS}.includes('draft again')`)) && (await fetch(`${site}/blog/a-quiet-night`)).status === 404);
  check("no errors while writing", !p.problems.length, p.problems.slice(0, 3));
}

async function safety({ site, check, tab, db }) {
  const body = [
    "<script>window.hacked=1</script>",
    "<img src=x onerror='window.hacked=2'>",
    "[click](javascript:window.hacked=3) ![](javascript:window.hacked=4)",
    "[data](data:text/html,<script>window.hacked=5</script>)",
    "{window.hacked=6} <Danger onClick={()=>(window.hacked=7)} />",
    "Safe text.",
  ].join("\n\n");
  await add(db, { slug: "smuggled", title: "<script>window.hacked=8</script>", body, excerpt: "<b onmouseover=window.hacked=9>x</b>" });
  const v = await tab();
  await v.goto(`${site}/blog/smuggled`);
  check("the post shows", await v.until("document.body.textContent.includes('Safe text.')"));
  const bad = await v.evaluate("[...document.querySelectorAll('#post-body a,#post-body img')].map(e=>e.getAttribute('href')||e.getAttribute('src')||'').filter(u=>/^(javascript|data):/i.test(u))");
  check("dangerous links and pictures are dropped", !bad.length, bad);
  check("nothing in it runs", (await v.evaluate("window.hacked")) === undefined);
  await v.goto(`${site}/blog`);
  check("nor in the list", (await v.evaluate("window.hacked")) === undefined && (await v.evaluate("document.querySelectorAll('main script, main b').length")) === 0);
  const feed = await html(`${site}/blog/rss.xml`);
  check("the feed stays valid", feed.includes("&lt;script&gt;window.hacked=8") && !feed.includes("<script"));
}

/** The same post open twice, and text that never got saved. */
async function twoPlaces({ site, check, tab, db }) {
  const row = await add(db, { slug: "open-twice", title: "Open twice", body: "First version." });
  const [a, b] = await Promise.all([tab({ as: "admin" }), tab({ as: "admin" })]);
  await Promise.all([a, b].map((t) => t.goto(`${site}/admin/blog/edit?post=${row.id}`)));
  await a.fill(TEXT, "Written on the laptop.");
  await a.click(button("save changes"));
  await a.until(`${STATUS}.includes('saved ✿')`);
  await b.fill(TEXT, "Written on the phone.");
  await b.click(button("save changes"));
  check("an old tab can't overwrite newer text", await b.until(`${STATUS}.includes('changed or deleted somewhere else')`), await b.evaluate(STATUS));
  check("the newer text is kept", (await post(db, "open-twice")).body === "Written on the laptop.");
  check("and the old tab still has its own", (await b.evaluate(`${TEXT}.value`)) === "Written on the phone.");

  await a.fill(TEXT, "Not saved yet.");
  await eventually(() => a.evaluate(`(localStorage.getItem('mw_post:${row.id}')||'').includes('Not saved yet.')`));
  await a.goto(`${site}/admin/blog/edit?post=${row.id}`);
  check("leaving with unsaved text asks first", a.dialogs.length === 1, a.dialogs);
  check("the unsaved text is offered again", await a.until("!!document.querySelector('[data-testid=unsaved]')"));
  check("without touching the saved one", (await a.evaluate(`${TEXT}.value`)) === "Written on the laptop.");
  await a.click(button("bring it back"));
  check("and can be brought back", await a.until(`${TEXT}.value==='Not saved yet.'`));
  await a.click(button("save changes"));
  await a.until(`${STATUS}.includes('saved ✿')`);
  await a.goto(`${site}/admin/blog/edit?post=${row.id}`);
  await sleep(500);
  check("once saved, nothing is offered any more", !(await a.evaluate("!!document.querySelector('[data-testid=unsaved]')")));

  // from one post straight to a new one
  await a.click(byText("all posts"));
  await a.click(byText("write a post"));
  check("a new post starts empty", (await a.until(TITLE)) && (await a.evaluate(`${TITLE}.value+${TEXT}.value`)) === "");
  check("no errors in the first tab", !a.problems.length, a.problems.slice(0, 3));
}

async function pictures({ shot, site, check, tab, db, backend }) {
  const p = await tab({ as: "admin" });
  await p.goto(`${site}/admin/blog/edit`);
  // A photo from a camera, with its hidden notes.
  const base64 = await p.evaluate("(()=>{const c=document.createElement('canvas');c.width=3000;c.height=2000;const g=c.getContext('2d');g.fillStyle='#d4537e';g.fillRect(0,0,3000,2000);g.fillStyle='#fac775';g.fillRect(500,400,900,900);return c.toDataURL('image/jpeg').split(',')[1]})()");
  const photo = path.join(OUTPUT, "blog photo (1).jpg");
  const drawing = path.join(OUTPUT, "drawing.png");
  fs.writeFileSync(photo, withCameraNotes(Buffer.from(base64, "base64")));
  fs.writeFileSync(drawing, picture({ width: 320, height: 200 }));
  await p.fill(TITLE, "With pictures");
  await p.fill(TEXT, "Look:");
  await p.attach("[data-testid=markdown-field] input[type=file]", [photo, drawing]);
  await p.click(TITLE); // busy elsewhere while they upload
  check("pictures are uploaded into the text", await p.until(`/^Look:\\n\\n!\\[\\]\\(\\S+\\/photos\\/blog\\/\\S+\\.jpg#2400x1600\\)\\n\\n!\\[\\]\\(\\S+\\/photos\\/blog\\/\\S+\\.png#320x200\\)/.test(${TEXT}.value)`), await p.evaluate(`${TEXT}.value`));
  check("without taking the cursor away", await p.evaluate(`document.activeElement===${TITLE}`));
  const urls = [...(await p.evaluate(`${TEXT}.value`)).matchAll(/\((\S+?)#/g)].map((m) => m[1]);
  const file = (url) => backend.files.get(url?.split("/object/public/")[1]);
  // (Safari writes a block of its own, with nothing but the size.)
  check("the photo is smaller and carries no hidden notes", file(urls[0]) && !/PLACE|2026:12:20/.test(file(urls[0]).body.toString("latin1")) && file(urls[0]).body[0] === 0xff);
  check("the drawing stays as it is", file(urls[1])?.body.equals(fs.readFileSync(drawing)));
  check("the preview shows them", await p.until(`[...${PREVIEW}.querySelectorAll('img')].filter(i=>i.complete&&i.naturalWidth>0).length===2`));
  await p.evaluate(`(()=>{const t=${TEXT};t.focus();const at=t.value.indexOf('![')+2;t.setSelectionRange(at,at)})()`);
  await p.type("the pink one");
  check("words in the brackets appear under it", await p.until(`${PREVIEW}.textContent.includes('the pink one')`));
  await p.click(button("publish"));
  await p.until(`${STATUS}.includes('published ✿')`);
  const v = await tab();
  await v.goto(`${site}/blog/with-pictures`);
  check("visitors see the pictures", await v.until("[...document.querySelectorAll('#post-body img')].filter(i=>i.complete&&i.naturalWidth>0).length===2"));
  const list = await tab({ height: 1000 });
  await list.goto(`${site}/blog`);
  check("the list shows the first one next to the post", await list.until("[...document.querySelectorAll('a[href=\"/blog/with-pictures\"] img')].some(i=>i.complete&&i.naturalWidth>0)"));
  await shot(list, "blog-list");
  const shared = await previewOf(`${site}/blog/with-pictures`);
  check("a shared link shows the first one", !!urls[0] && shared.picture === urls[0], shared.picture);
  check("with their size, so the page doesn't jump", (await v.evaluate("document.querySelector('#post-body img').getAttribute('width')+'x'+document.querySelector('#post-body img').getAttribute('height')")) === "2400x1600");

  // a file that isn't a picture
  const text = path.join(OUTPUT, "notes.txt");
  fs.writeFileSync(text, "hello");
  await p.attach("[data-testid=markdown-field] input[type=file]", [text]);
  check("other files are refused", await p.until("document.querySelector('[role=alert]')?.textContent.includes('isn’t a picture')"));
  check("and leave nothing in the text", !(await p.evaluate(`${TEXT}.value`)).includes("uploading"));

  // The same picture in a second post: deleting the first keeps the file.
  await add(db, { slug: "shares-a-picture", title: "Shares a picture", body: `![](${urls[0]})` });
  const id = (await post(db, "with-pictures")).id;
  await db.query("update blog_posts set removed_at = now() where id = $1", [id]);
  await p.goto(`${site}/admin/deleted`);
  await p.click(`[...document.querySelector('[data-deleted-id="${id}"]').querySelectorAll('button')].find(b=>b.textContent.includes('forever'))`);
  await p.until(`!document.querySelector('[data-deleted-id="${id}"]')`);
  check("deleting a post forever removes its pictures", (await eventually(() => !file(urls[1]))) && !(await post(db, "with-pictures")));
  check("except those another post still shows", !!file(urls[0]));
  check("no errors with pictures", !p.problems.length, p.problems.slice(0, 3));
}

/** Photos that are already on the site, copied into a post. */
async function fromTheSite({ site, check, tab, db, backend, shot }) {
  const add = async (caption, more = {}) => {
    const row = { caption, created_at: "2020-01-01", ...more };
    const keys = Object.keys(row);
    return (await db.query(`insert into photos (image_url, ${keys}) select image_url || '?' || length($2), ${keys.map((_, i) => `$${i + 2}`)} from photos where id = $1 returning *`, [ids.photo(5), ...Object.values(row)])).rows[0];
  };
  await add("Pier [at] dawn", { tags: ["seaside"] });
  const p = await tab({ as: "admin" });
  await p.goto(`${site}/admin/blog/edit`);
  await p.fill(TITLE, "From the site");
  await p.fill(TEXT, "Look:");
  // Cropped a moment ago, its finished picture may not be there yet.
  const cropped = await add("Just cropped", { crop_x: 0.5, crop_y: 0.5, crop_w: 0.5, crop_h: 0.5 });

  const BOX = "document.querySelector('[data-testid=photo-picker]')";
  const names = `[...${BOX}.querySelectorAll('[data-pick]')].map(b=>b.getAttribute('aria-label'))`;
  await p.click(tool("my photos"));
  check("the photos of the site can be chosen", await p.until(`${names}.length>20`), await p.evaluate(`${BOX}?.textContent`));
  check("astrophotos too", (await p.evaluate(names)).includes("Orion Nebula"));
  check("hidden ones aren't offered, and it says so", !(await p.evaluate(names)).some((n) => /Only for me|secret|Blurry/.test(n)) && (await p.evaluate(`/not in this list: \\d+ hidden/.test(${BOX}.textContent)`)), await p.evaluate(names));
  const tile = `${BOX}.querySelector('[data-pick="${cropped.id}"] img')`;
  check("nor is what has just been cropped away", !(await p.evaluate(`${tile}&&decodeURIComponent(${tile}.src).includes(${JSON.stringify(cropped.image_url)})`)));
  check("the cursor is in the search field", await p.evaluate(`document.activeElement===${BOX}.querySelector('input')`));
  await p.type("SEASIDE");
  check("they can be found by their tags", await p.until(`${names}.join()==='Pier [at] dawn'`), await p.evaluate(names));
  await p.click(`${BOX}.querySelector('[data-pick]')`);
  await p.fill(`${BOX}.querySelector('input')`, "cats sun");
  check("and albums", await p.until(`${names}.join()==='Cat in the sun'`), await p.evaluate(names));
  await p.click(`${BOX}.querySelector('[data-pick]')`);
  await shot(p, "my-photos");
  await p.click(byText("add 2 photos"));
  const text = `${TEXT}.value`;
  check("they come into the text with their captions, in the order they were chosen", await p.until(`/^Look:\\n\\n!\\[Pier at dawn\\]\\(\\S+\\/photos\\/blog\\/\\S+\\.png#480x640\\)\\n\\n!\\[Cat in the sun\\]\\(\\S+\\/photos\\/blog\\/\\S+\\.png#480x640\\)/.test(${text})`), await p.evaluate(text));
  const copies = [...(await p.evaluate(text)).matchAll(/\/photos\/(blog\/\S+?)#/g)].map((m) => backend.files.get(`photos/${m[1]}`)?.body);
  check("as files of their own", copies.length === 2 && copies[0].equals(backend.files.get("photos/photo-5.png").body) && copies[1].equals(backend.files.get("photos/photo-9.png").body));
  check("the preview shows them", await p.until(`[...${PREVIEW}.querySelectorAll('img')].filter(i=>i.complete&&i.naturalWidth>0).length===2&&${PREVIEW}.textContent.includes('Pier at dawn')`));
  check("the cursor is back in the text", !(await p.evaluate(`!!${BOX}`)) && (await p.evaluate(`document.activeElement===${TEXT}`)));
  await p.click(tool("my photos"));
  await p.until(BOX);
  await p.key("Escape");
  check("escape closes the window and changes nothing", (await p.until(`!${BOX}`)) && (await p.evaluate(`${text}.split('![').length`)) === 3);
  check("no errors with photos from the site", !p.problems.length, p.problems.slice(0, 3));
}

async function deleting({ site, check, tab, db }) {
  const row = await add(db, { slug: "goodbye", title: "Goodbye", body: "Text to keep." });
  const p = await tab({ as: "admin" });
  await p.goto(`${site}/admin/blog/edit?post=${row.id}`);
  await p.click(button("delete"));
  check("deleting asks first", await eventually(() => p.dialogs.some((d) => d.includes("“Goodbye”") && d.includes("bring it back"))), p.dialogs);
  check("then goes back to the list", await p.until("location.pathname==='/admin/blog'&&!document.querySelector('[data-testid=posts]').textContent.includes('Goodbye')"));
  check("visitors can't open it any more", (await fetch(`${site}/blog/goodbye`)).status === 404);
  await p.click("[...document.querySelectorAll('[data-testid=deleted-notice] button')].find(b=>b.textContent.includes('undo'))");
  check("undo brings it back", (await p.until("document.querySelector('[data-testid=posts]').textContent.includes('Goodbye')")) && (await fetch(`${site}/blog/goodbye`)).status === 200);

  // Its address goes to another post before it comes back.
  await db.query("update blog_posts set removed_at = now() where id = $1", [row.id]);
  await add(db, { slug: "goodbye", title: "Another goodbye" });
  await p.goto(`${site}/admin/deleted`);
  await p.click(`[...document.querySelector('[data-deleted-id="${row.id}"]').querySelectorAll('button')].find(b=>b.textContent.includes('bring back'))`);
  await p.until(`!document.querySelector('[data-deleted-id="${row.id}"]')`);
  const back = (await db.query("select * from blog_posts where id = $1", [row.id])).rows[0];
  check("a restored post makes room for the one in its place", !back.removed_at && back.slug === "goodbye-2" && back.body === "Text to keep.", back);

  // A typed address that's taken.
  await p.goto(`${site}/admin/blog/edit?post=${row.id}`);
  await p.fill("[...document.querySelectorAll('label')].find(l=>l.textContent.startsWith('address')).querySelector('input')", "goodbye");
  await p.click(button("save changes"));
  check("two posts can't have the same address", await p.until(`${STATUS}.includes('already has the address /blog/goodbye')`), await p.evaluate(STATUS));
}

/** Only the admin can write, whatever a request looks like. */
async function access({ site, check, tab, db, backend, headers }) {
  const p = await tab({ as: "admin" });
  await p.goto(`${site}/admin/blog/edit`);
  await p.fill(TITLE, "Access");
  await p.click(button("save draft"));
  await p.until(`${STATUS}.includes('draft saved')`);
  const call = p.requests.find((r) => r.method === "POST" && Object.keys(r.headers).some((h) => h.toLowerCase() === "next-action"));
  const action = call && Object.entries(call.headers).find(([h]) => h.toLowerCase() === "next-action")[1];
  const send = async (h) => {
    const title = `Sent ${Math.random()}`;
    await html(`${site}/admin/blog/edit`, {
      method: "POST",
      redirect: "manual",
      headers: { "next-action": action, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: site, ...h },
      body: JSON.stringify([{ id: null, base: null, title, slug: "", body: "x", excerpt: "", tags: "", date: "", published: true }]),
    });
    return (await db.query("select 1 from blog_posts where title = $1", [title])).rows.length;
  };
  check("the save request works for the admin", (await send(headers("admin"))) === 1);
  check("not for somebody signed out", (await send({})) === 0);
  check("not for another person", (await send(headers("visitor"))) === 0);
  for (const page of ["/admin/blog", "/admin/blog/edit"]) {
    const r = await fetch(site + page, { headers: headers("visitor"), redirect: "manual" });
    check(`${page} is only for the admin`, r.status === 307, r.status);
  }
  void backend;
}

async function phone({ site, check, tab, shot }) {
  const p = await tab({ as: "admin", phone: true, width: 390, height: 844 });
  await p.goto(`${site}/admin/blog/edit`);
  await p.fill(TITLE, "From the phone, with a rather long title");
  await p.fill(TEXT, "Short text.");
  // Out of the text: a phone then puts its keyboard away, and nothing typed
  // ends up in the post behind the window.
  const BOX = "document.querySelector('[data-testid=photo-picker]')";
  check("(this tab has no mouse)", await p.evaluate("matchMedia('(hover: none) and (pointer: coarse)').matches"));
  await p.click(tool("my photos"));
  check("on a phone, choosing photos takes the cursor out of the text", await p.until(`document.activeElement===${BOX}`));
  await p.key("Escape");
  check("and brings it back afterwards", await p.until(`!${BOX}&&document.activeElement===${TEXT}`));
  check("on a phone the preview has its own tab", !(await p.evaluate(`!!${PREVIEW}.getClientRects().length`)));
  await shot(p, "phone");
  await p.click(button("preview"));
  check("and shows the text", await p.until(`${PREVIEW}.getClientRects().length&&${PREVIEW}.textContent.includes('Short text.')`));
  check("nothing sticks out sideways", (await p.evaluate("document.documentElement.scrollWidth")) <= 390);
  await p.click(button("save draft"));
  check("saving works there too", await p.until(`${STATUS}.includes('draft saved')`), await p.evaluate(STATUS));
}
