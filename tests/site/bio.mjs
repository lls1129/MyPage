// The bio page: what visitors see, and changing it.

import fs from "node:fs";
import path from "node:path";
import { byText } from "../support/browser.mjs";
import { eventually } from "../support/patience.mjs";
import { picture } from "../support/pictures.mjs";
import { OUTPUT } from "../support/site.mjs";

const html = async (url) => (await (await fetch(url)).text()).replace(/&#x27;/g, "'").replace(/<!-- -->/g, "");
const STATUS = "[...document.querySelectorAll('[role=status]')].map(e=>e.textContent).join(' | ')";
const field = (name) => `document.querySelector('[aria-label="${name}"]')`;
const SAVE = byText("save changes", "button");
const GREETING = "[...document.querySelectorAll('label')].find(l=>l.textContent.includes('the big line')).querySelector('input')";

export default async function (ctx) {
  const { site, check, tab, db, backend, headers, shot } = ctx;

  // before anything is saved
  const first = await html(`${site}/bio`);
  check("the page starts with the text it always had", first.includes("hi, i'm here") && first.includes("part scrapbook, part observatory") && first.includes("worth a pin and a") && first.includes("milk-tea afternoons"));
  check("buttons that go nowhere are gone", !first.includes('href="#"') && !first.includes("letterboxd"));
  check("visitors don't see how to edit it", !first.includes("/admin/bio"));

  const p = await tab({ as: "admin", height: 1000 });
  await p.goto(`${site}/bio`);
  check("the admin is told which links are unfinished", await p.evaluate("document.body.textContent.includes('github, letterboxd, email have no address yet')"));
  await p.click(byText("edit this page"));
  await p.until(GREETING);
  await p.until("!/loading the preview/.test(document.querySelector('[data-testid=preview]').textContent)"); // it makes the page longer

  // a link that isn't one
  await p.fill(field("address of github"), "javascript:alert(1)");
  check("a wrong address is marked", await p.until(`${field("address of github")}.getAttribute('aria-invalid')==='true'`));
  await p.click(SAVE);
  check("and refused", await p.until(`${STATUS}.includes('isn’t a web or email address')`), await p.evaluate(STATUS));

  // fill it in
  const portrait = path.join(OUTPUT, "portrait.png");
  fs.writeFileSync(portrait, picture({ width: 600, height: 400 }));
  await p.fill(GREETING, "hello from the test");
  await p.fill(field("address of github"), "github.com/someone");
  await p.fill(field("address of email"), "me@example.com");
  await p.fill(field("currently says"), "testing things");
  await p.fill(field("about you"), "I look **up** a lot.\n\n<script>window.hacked=1</script>");
  await p.attach("input[aria-label='your picture']", [portrait]);
  await p.until("[...document.querySelectorAll('img')].some(i=>i.src.startsWith('blob:')&&i.naturalWidth===600)");
  await shot(p, "editor");
  await p.click(SAVE);
  check("it saves", await p.until(`${STATUS}.includes('saved ✿')`), await p.evaluate(STATUS));
  const stored = async () => (await db.query("select value from app_settings where key = 'bio'")).rows[0]?.value;
  const one = await stored();
  check("with proper links", one?.links.map((l) => l.href).join() === "https://github.com/someone,,mailto:me@example.com", one?.links);

  const v = await tab();
  await v.goto(`${site}/bio`);
  const body = "document.querySelector('article')";
  check("visitors see the new text", await v.evaluate(`${body}.textContent.includes('hello from the test')&&${body}.textContent.includes('testing things')&&${body}.querySelector('section strong').textContent==='up'`));
  check("the links that are filled in", (await v.evaluate(`[...${body}.querySelectorAll('aside a')].map(a=>a.href).join()`)) === "https://github.com/someone,mailto:me@example.com");
  check("and the picture", await v.until(`(()=>{const i=${body}.querySelector('aside img');return i&&i.complete&&i.naturalWidth>0})()`));
  check("nothing typed there runs", (await v.evaluate("window.hacked")) === undefined);
  await v.goto(`${site}/`);
  check("the home page shows it too", await v.evaluate("[...document.querySelectorAll('a[href=\"/bio\"]')].some(a=>a.textContent.includes('hello from the test')&&a.querySelector('img'))"));
  await shot(v, "home");

  // another picture replaces the first; the old file goes
  const file = (url) => backend.files.has(url.split("/object/public/")[1]);
  check("the picture is stored", file(one.picture) && one.picture.includes("/photos/bio/"));
  fs.writeFileSync(portrait, picture({ width: 300, height: 300, from: [40, 90, 200] }));
  await p.attach("input[aria-label='your picture']", [portrait]);
  await p.click(SAVE);
  const two = await eventually(async () => {
    const b = await stored();
    return b.picture !== one.picture && b;
  });
  check("another picture can be chosen", !!two && file(two.picture));
  check("the old file is removed", await eventually(() => !file(one.picture)));

  // rows
  await p.until(`${STATUS}.includes('saved ✿')`);
  await p.click("[...document.querySelectorAll('fieldset')][0].querySelectorAll('button[aria-label=remove]')[1]");
  await p.click("[...document.querySelectorAll('fieldset')][0].querySelectorAll('button[aria-label=\"move up\"]')[1]");
  await p.click(SAVE);
  check("links can be removed and moved", await eventually(async () => (await stored()).links.map((l) => l.label).join() === "email,github"), (await stored()).links);

  // unsaved text, and a second tab
  await p.until(`${STATUS}.includes('saved ✿')`);
  const other = await tab({ as: "admin" });
  await other.goto(`${site}/admin/bio`);
  await p.fill(GREETING, "newer");
  await p.click(SAVE);
  await eventually(async () => (await stored()).greeting === "newer");
  await other.fill(GREETING, "from an old tab");
  await other.click(SAVE);
  check("an old tab can't overwrite newer text", (await other.until(`${STATUS}.includes('changed somewhere else')`)) && (await stored()).greeting === "newer");
  await eventually(() => other.evaluate("(localStorage.getItem('mw_bio')||'').includes('from an old tab')"));
  await other.goto(`${site}/admin/bio`);
  await other.click(byText("bring it back"));
  check("its text can be brought back", await other.until(`${GREETING}.value==='from an old tab'`));

  // only the admin
  const call = p.requests.filter((r) => r.method === "POST" && Object.keys(r.headers).some((h) => h.toLowerCase() === "next-action")).at(-1);
  const action = Object.entries(call.headers).find(([h]) => h.toLowerCase() === "next-action")[1];
  const before = await stored();
  for (const who of [null, "visitor"]) {
    const r = await fetch(`${site}/admin/bio`, {
      method: "POST",
      redirect: "manual",
      headers: { "next-action": action, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: site, ...headers(who) },
      body: call.body,
    });
    await r.text();
  }
  check("nobody else can change it", JSON.stringify(await stored()) === JSON.stringify(before));
  check("no errors on these pages", !p.problems.length && !v.problems.length, [...p.problems, ...v.problems].slice(0, 3));
}
