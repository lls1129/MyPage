// Who gets into the admin area, and that its settings, uploads and quick
// edits save what they should.

import fs from "node:fs";
import path from "node:path";
import { LOGIN_CODE } from "../support/backend.mjs";
import { byText } from "../support/browser.mjs";
import { ids } from "../support/content.mjs";
import { eventually } from "../support/patience.mjs";
import { picture } from "../support/pictures.mjs";
import { OUTPUT } from "../support/site.mjs";

async function gate({ site, check, headers, tab }) {
  for (const page of ["/admin", "/admin/photos/upload", "/admin/astrophotos/upload", "/admin/blog", "/admin/blog/edit", "/admin/bio", "/admin/deleted", "/admin/backup"]) {
    for (const [who, as, want] of [["signed out", null, 307], ["somebody else", "visitor", 307], ["the admin", "admin", 200]]) {
      const r = await fetch(site + page, { headers: headers(as), redirect: "manual" });
      check(`${page} for ${who}: ${want === 200 ? "opens" : "sent to the login page"}`,
        r.status === want && (want === 200 || (r.headers.get("location") ?? "").includes("/login")), `${r.status} ${r.headers.get("location")}`);
    }
  }
  const p = await tab();
  await p.goto(`${site}/admin`);
  await p.fill("document.querySelector('input[name=email]')", "someone@else.local");
  await p.key("Enter");
  check("another email address can't sign in", await p.until("document.body.textContent.includes('allow list')"));
  // A link somebody else made up. Signing in must not lead to their site.
  await p.goto(`${site}/login?next=${encodeURIComponent("//evil.example/admin")}`);
  await p.fill("document.querySelector('input[name=email]')", "admin@test.local");
  await p.key("Enter");
  await p.until("!!document.querySelector('input[name=token]')");
  await p.fill("document.querySelector('input[name=token]')", "999999");
  await p.key("Enter");
  check("a wrong code is refused", await p.until("/expired|invalid/i.test(document.body.textContent)"));
  await p.fill("document.querySelector('input[name=token]')", LOGIN_CODE);
  await p.key("Enter");
  check("the emailed code signs in", await p.until("location.pathname==='/admin'&&document.body.textContent.includes('welcome back')"));
}

async function settings({ site, check, tab, backend, headers }) {
  const p = await tab({ as: "admin" });
  const saved = (key) => backend.writes.filter((w) => w.table === "app_settings" && w.body?.key === key);
  await p.goto(`${site}/whats-new`);
  await p.click("document.querySelector('[data-testid=tab-toggle-button]')");
  check("the “new” tab can be hidden", (await p.until("document.querySelector('[data-testid=tab-toggle]').textContent.includes('hidden')")) && saved("whats_new_tab").at(-1)?.body.value === false);
  check("visitors then don't find it", (await fetch(`${site}/whats-new`)).status === 404);

  // The save request itself, sent again by different people.
  const call = p.requests.find((r) => r.method === "POST" && Object.keys(r.headers).some((h) => h.toLowerCase() === "next-action"));
  const action = call && Object.entries(call.headers).find(([h]) => h.toLowerCase() === "next-action")[1];
  check("caught the save request", !!action);
  const replay = async (h) => {
    const before = saved("whats_new_tab").length;
    const r = await fetch(`${site}/whats-new`, {
      method: "POST",
      redirect: "manual",
      headers: { "next-action": action, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: site, ...h },
      body: "[false]",
    });
    await r.text();
    return saved("whats_new_tab").length - before;
  };
  check("sent again by the admin, it saves", (await replay(headers("admin"))) === 1);
  check("sent by somebody signed out, nothing is saved", (await replay({})) === 0);
  check("sent by another person, nothing is saved", (await replay(headers("visitor"))) === 0);
  check("sent from another website, nothing is saved", (await replay({ ...headers("admin"), origin: "https://evil.example" })) === 0);

  await p.click("document.querySelector('[data-testid=tab-toggle-button]')");
  check("and shown again", (await p.until("document.querySelector('[data-testid=tab-toggle]').textContent.includes('showing')")) && (await fetch(`${site}/whats-new`)).status === 200);
  await p.click(byText("matcha", "[data-testid=style-panel] button"));
  await p.click(byText("make this the site default", "[data-testid=style-panel] button"));
  check("the site's default style can be changed", await eventually(() => saved("site_style").at(-1)?.body.value.theme === "matcha"));
  check("a new visitor gets that style", await eventually(async () => (await (await fetch(`${site}/`)).text()).includes('data-theme="matcha"'), 5000));
  check("no errors on the settings page", !p.problems.length, p.problems.slice(0, 3));
}

async function upload({ site, check, tab, backend, db }) {
  const p = await tab({ as: "admin" });
  const file = path.join(OUTPUT, "upload.png");
  fs.writeFileSync(file, picture({ width: 900, height: 600, takenAt: "2026:12:20 10:00:00" }));
  await p.goto(`${site}/admin/photos/upload`);
  await p.attach("input[type=file]", [file]);
  await p.fill("document.querySelector('input[name=caption]')", "Uploaded by the test");
  await p.click(byText("upload", "form button[type=submit]"));
  const row = await eventually(async () => (await db.query("select * from photos where caption = 'Uploaded by the test'")).rows[0]);
  check("an upload is saved", !!row);
  check("the file arrives byte for byte", backend.writes.some((w) => w.op === "file saved" && row?.image_url.endsWith(w.ref) && w.bytes === fs.statSync(file).size));
  check("its size is stored", row?.width === 900 && row?.height === 600, row);
  check("its date comes from the camera", row?.taken_at?.toISOString().startsWith("2026-12-20"), row?.taken_at);
  check("the page says it worked", await p.until("document.querySelector('main').textContent.includes('upload another')"));
  check("no errors while uploading", !p.problems.length, p.problems.slice(0, 3));
}

async function quickEdits({ site, check, tab, backend, db }) {
  const p = await tab({ as: "admin" });
  const id = ids.photo(13); // in the "Travels" album, so other suites don't see it change
  const row = async () => (await db.query("select * from photos where id = $1", [id])).rows[0];
  await p.goto(`${site}/photos/album/travels`);
  await p.click("document.querySelector('button[aria-label=\"rotate right\"]')");
  const done = await eventually(async () => {
    const r = await row();
    return r.rotation === 90 && r.rendered_url?.includes("/rendered/") && r;
  }, 25000);
  check("rotating makes a new finished picture", !!done, await row());
  const file = backend.writes.find((w) => w.op === "file saved" && done && done.rendered_url.endsWith(w.ref));
  check("the finished picture is a real JPEG", file?.start === "ffd8ff" && file.bytes > 2000, file);
  check("the edit is in the photo's history", (await db.query("select count(*)::int n from edit_versions where target_id = $1", [id])).rows[0].n === 2);
  await p.until("!document.querySelector('button[aria-label=\"hide\"]')?.disabled");
  await p.click("document.querySelector('button[aria-label=\"hide\"]')");
  check("hiding saves", await eventually(async () => (await row()).hidden));
  check("no errors on the grid", !p.problems.length, p.problems.slice(0, 3));
}

async function editor({ site, check, tab, shot }) {
  const p = await tab({ as: "admin", height: 1000 });
  const C = "[data-testid=composer]";
  const count = `(()=>{const m=document.querySelector('${C}')?.textContent.match(/(\\d+) of (\\d+)/);return m?+m[1]:-1})()`;
  const canvas = "document.querySelector('[data-testid=composer-stage] canvas, canvas[data-testid=composer-stage]')";
  await p.goto(`${site}/whats-new`);
  await p.click("document.querySelector('[data-testid=tour-sandbox-open]')");
  check("the photo editor opens", await p.until(`(()=>{const c=${canvas};return c&&c.clientWidth>200})()`, 20000));
  const n = await p.evaluate(count);
  await p.click(byText("+ sticker", `${C} button`));
  await p.until(`!!${byText("clear all", `${C} button`)}`, 4000);
  await p.click(`(()=>{const a=[...document.querySelectorAll('${C} button')];return a[a.findIndex(e=>e.textContent.includes('clear all'))+1]})()`);
  check("a sticker can be added", await p.until(`${count}===${n + 1}`, 5000), await p.evaluate(count));
  await p.click(byText("draw", `${C} button`));
  const c = await p.box(canvas);
  await p.mouse("mousePressed", c.left + c.w * 0.3, c.top + c.h * 0.4);
  for (let i = 1; i <= 12; i++) await p.mouse("mouseMoved", c.left + c.w * (0.3 + i * 0.03), c.top + c.h * (0.4 + Math.sin(i / 2) * 0.08));
  await p.mouse("mouseReleased", c.left + c.w * 0.66, c.top + c.h * 0.4);
  await shot(p, "editor");
  await p.click(byText("draw", `${C} button`));
  check("a line can be drawn", await p.until(`${count}===${n + 2}`, 5000), await p.evaluate(count));
  await p.click(byText("undo", `${C} button`));
  check("undo works", await p.until(`${count}===${n + 1}`, 3000));
  await p.click(byText("redo", `${C} button`));
  check("redo works", await p.until(`${count}===${n + 2}`, 3000));

  // Cropping: the four grips lie wholly on the picture, and a corner stays where the mouse holds it.
  await p.click(byText("crop", `${C} button`));
  const whole = await p.box(canvas);
  const grip = (x, y) => p.until(`(()=>{const c=${canvas},k=c.width/c.clientWidth;return [...c.getContext('2d').getImageData(Math.round(${x}*k),Math.round(${y}*k),1,1).data].every(v=>v>250)})()`, 3000);
  const corners = [[13, 13], [whole.w - 13, 13], [whole.w - 13, whole.h - 13], [13, whole.h - 13]];
  check("the grips for cropping can be seen", (await Promise.all(corners.map(([x, y]) => grip(x, y)))).every(Boolean));
  await p.mouse("mousePressed", whole.left + whole.w - 8, whole.top + whole.h - 8);
  for (const share of [0.9, 0.7, 0.6, 0.5]) await p.mouse("mouseMoved", whole.left + whole.w * share - 8, whole.top + whole.h * share - 8);
  await p.mouse("mouseReleased", whole.left + whole.w * 0.5 - 8, whole.top + whole.h * 0.5 - 8);
  check("a corner can be pulled, and doesn't jump", await grip(whole.w / 2, whole.h / 2));
  await shot(p, "crop");
  await p.click(byText("reset", `${C} button`));
  await p.click(byText("done", `${C} button`));

  // Filters and frames are shown on the picture itself.
  const look = (name) => `[...document.querySelectorAll('${C} fieldset button')].find(b=>b.innerText.trim()===${JSON.stringify(name)})`;
  /** The average colour of a small picture. */
  const shade = (name) => p.evaluate(`(()=>{const c=${look(name)}?.querySelector('canvas');if(!c||c.width<50)return null;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;const s=[0,0,0];for(let i=0;i<d.length;i++)if(i%4<3)s[i%4]+=d[i];return s.map(v=>Math.round(v/(d.length/4)))})()`);
  check("every filter and frame has a picture", await p.until(`(()=>{const l=[...document.querySelectorAll('${C} fieldset button')];return l.length>=30&&l.every(b=>b.querySelector('canvas')?.width>50)})()`));
  const [plain, mono, warm] = [await shade("none"), await shade("mono"), await shade("warm")];
  check("a filter shows what it does", mono && Math.max(...mono) - Math.min(...mono) <= 1 && Math.max(...plain) - Math.min(...plain) > 8 && warm.join() !== plain.join(), { plain, mono, warm });
  await p.click(look("mono"));
  check("choosing one changes the preview, too", await p.until(`(()=>{const c=document.querySelector('[data-testid=composer-preview]'),d=c.getContext('2d').getImageData(c.width>>1,4,1,1).data;return Math.abs(d[0]-d[1])<2&&Math.abs(d[1]-d[2])<2&&${look("mono")}.getAttribute('aria-pressed')==='true'})()`, 5000));
  check("and the frames follow", await p.until(`(()=>{const c=${look("dashed")}.querySelector('canvas'),d=c.getContext('2d').getImageData(c.width>>1,c.height>>1,1,1).data;return Math.abs(d[0]-d[1])<2&&Math.abs(d[1]-d[2])<2})()`, 5000));
  await p.click(look("polaroid"));
  const corner = (bottom) => p.evaluate(`(()=>{const c=${look("none")}.querySelector('canvas');return [...c.getContext('2d').getImageData(3,${bottom ? "c.height-4" : "3"},1,1).data].slice(0,3)})()`);
  const [below, above] = [await corner(true), await corner(false)];
  await p.click(byText("↻ right", `${C} button`));
  const close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 12);
  check("they turn with the picture", !close(below, above) && (await eventually(async () => close(await corner(false), below), 5000)), { below, above, now: await corner(false) });
  await shot(p, "looks");
  check("no errors in the editor", !p.problems.length, p.problems.slice(0, 3));
}

export default async function (ctx) {
  await ctx.together(gate, settings, upload, quickEdits, editor);
}
