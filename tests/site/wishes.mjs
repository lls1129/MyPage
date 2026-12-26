// The sky full of wishes (/wishes, migration 0038).

import { byText } from "../support/browser.mjs";
import { eventually, sleep } from "../support/patience.mjs";

const PHONE = { phone: true, width: 390, height: 780 };
const FORM = "[data-testid=wish-form]";
const WORDS = `document.querySelector('${FORM} textarea')`;
const NAME = `document.querySelector('${FORM} input:not([name])')`;
const SEND = byText("let it fly ✦", `${FORM} button`);
const OPEN = "document.querySelector('[data-open-wish]')";
const alert = `document.querySelector('${FORM} [role=alert]')?.textContent??''`;
const light = (id) => `document.querySelector('[data-wish="${id}"]')`;
const card = (id) => `document.querySelector('[data-wish-card="${id}"]')`;
const html = async (url, options) => (await fetch(url, options)).text();
const all = (db) => db.query("select * from wishes order by created_at").then((r) => r.rows);
const find = async (db, body) => (await all(db)).find((w) => w.body === body);

/** The lights never stand still, and a press waits for that. */
const calm = async (p) => (await p.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }), p);

/** It counts what's in the sky and what waits. */
export const alone = true;

export default async function (ctx) {
  await ctx.db.query("delete from wishes"); // (other suites leave some)
  await writing(ctx);
  await rules(ctx);
  await manyOfThem(ctx);
}

async function writing({ site, check, tab, db, shot }) {
  const url = `${site}/wishes`;
  const v = await calm(await tab(PHONE));
  await v.goto(site);
  check("the home page has a piece of the sky", await v.until("document.querySelector('[data-testid=wish-strip]')?.querySelectorAll('svg').length>=6"));
  await v.click("document.querySelector('[data-testid=wish-strip]')");
  check("it leads to all of it, which is empty at first", await v.until("location.pathname==='/wishes'&&document.querySelector('[data-sky]')?.textContent.includes('still empty')"));
  check("phone: nothing sticks out", await v.evaluate("document.documentElement.scrollWidth<=innerWidth"));
  await v.click(SEND);
  check("without words it asks for them", await v.until(`(${alert}).includes('wish for')`));
  await v.fill(WORDS, "x".repeat(170));
  await v.click(SEND);
  check("too many don't fit, and it says how many", await v.until(`(${alert}).includes('10 letters more')`), await v.evaluate(alert));
  await v.fill(WORDS, "snow in the morning, <b>and</b> https://spam.example");
  await v.fill(NAME, "Mina 🌷");
  await v.click(`document.querySelector('${FORM} [aria-label=crane]')`);
  await v.click(`document.querySelector('${FORM} [aria-label=lilac]')`);
  await v.click(SEND);
  check("then it flies", await v.until(`document.querySelector('${FORM} [role=status]')?.textContent.includes('there it goes')&&document.querySelectorAll('[data-wish]').length===1`), await v.evaluate(alert));
  const mine = (await all(db))[0];
  check("it waits, looking as chosen", mine && !mine.shown && !mine.by_admin && mine.shape === "crane" && mine.color === "lilac" && mine.name === "Mina 🌷", mine);
  check("nothing in it says who sent it", /^[0-9a-f]{32}$/.test(mine?.sender ?? "") && !JSON.stringify(mine).includes("127.0.0.1"), mine?.sender);
  await v.click(light(mine.id));
  check("whoever sent it can read it, and that only they do", await v.until(`${OPEN}?.textContent.includes('snow in the morning')&&${OPEN}.textContent.includes('only you see it')`));
  await shot(v, "mine-phone");
  await v.goto(url);
  check("it's still there after a reload", await v.until(`!!${light(mine.id)}`));
  check("nobody else sees it", !(await html(url)).includes("snow in the morning"));

  const p = await calm(await tab({ as: "admin", width: 1280, height: 900 }));
  await p.goto(site);
  check("the admin sees a dot in the menu", await p.until("document.querySelector('a[href=\"/admin\"] [data-testid=waiting-dot]')?.textContent.endsWith('1 wish waiting for you')"), await p.evaluate("document.querySelector('[data-testid=waiting-dot]')?.textContent"));
  await p.goto(`${site}/admin`);
  check("and on the admin page that one waits", await p.until("document.querySelector('a[href=\"/admin/comments\"]')?.textContent.includes('1 wish waiting for you')"));
  await p.goto(`${site}/admin/comments`);
  check("it can be read there", await p.until(`${card(mine.id)}?.textContent.includes('snow in the morning')`));
  await p.click(`[...${card(mine.id)}.querySelectorAll('button')].find(b=>b.textContent.includes('let it fly'))`);
  check("one press, and it's gone from there", await p.until(`!${card(mine.id)}`));
  const page = await html(url);
  check("now everybody can read it, as plain text", page.includes("snow in the morning") && !page.includes("<b>and</b>") && !page.includes('href="https://spam.example'));
  await v.goto(url);
  await v.click(light(mine.id));
  check("and it's an ordinary one for whoever sent it", (await v.until(`${OPEN}?.textContent.includes('Mina')`)) && !(await v.evaluate(`${OPEN}.textContent.includes('only you')`)) && (await v.evaluate("localStorage.getItem('mw_wishes')")) === "[]");

  await p.goto(url);
  await p.fill(WORDS, "warm feet for everybody");
  await p.click(SEND);
  check("the admin's own flies right away", await p.until("document.querySelectorAll('[data-wish]').length===2"));
  const own = await find(db, "warm feet for everybody");
  await p.click(light(own.id));
  check("with a sign", await p.until(`${OPEN}?.textContent.includes('who lives here')`));
  await p.click(byText("next →"));
  check("from one to the next", await p.until(`${OPEN}?.textContent.includes('snow in the morning')`));
  await p.key("Escape");
  check("escape closes it, and the light is where one was", (await p.until(`!${OPEN}`)) && (await p.evaluate(`document.activeElement===${light(mine.id)}`)));
  await p.key("Enter");
  check("the keyboard opens it again", await p.until(`${OPEN}?.textContent.includes('snow in the morning')`));
  await p.click(byText("hide", "[data-open-wish] button"));
  check("it can be hidden again", (await p.until(`!${light(mine.id)}&&!!${card(mine.id)}`)) && !(await html(url)).includes("snow in the morning"));
  await p.click(`[...${card(mine.id)}.querySelectorAll('button')].find(b=>b.textContent.includes('delete'))`);
  check("and deleted, after a question", (await p.until(`!${card(mine.id)}`)) && p.dialogs.at(-1)?.includes("undone") && !(await find(db, mine.body)), p.dialogs);
  await v.evaluate("(window.fetch=()=>Promise.reject(new Error('offline')),0)");
  await v.fill(WORDS, "a connection");
  await v.click(SEND);
  check("without a connection the words stay", (await v.until(`(${alert}).includes('still here')`)) && (await v.evaluate(`${WORDS}.value`)) === "a connection");
  check("no errors with wishes", !p.problems.length && !v.problems.length, [...p.problems, ...v.problems].slice(0, 3));
}

/** Requests that don't come from the form. */
async function rules({ site, check, tab, db, headers }) {
  const v = await tab();
  await v.goto(`${site}/wishes`);
  await v.fill(WORDS, "one");
  await v.click(SEND);
  await eventually(() => find(db, "one"));
  const action = v.requests.filter((r) => r.method === "POST").map((r) => Object.entries(r.headers).find(([h]) => h.toLowerCase() === "next-action")?.[1]).filter(Boolean).at(-1);
  const call = (args, from, h = {}) =>
    html(`${site}/wishes`, {
      method: "POST",
      headers: { "next-action": action, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: site, "x-forwarded-for": from, ...h },
      body: JSON.stringify(args),
    });
  const wish = (more, from = "10.1.0.1", h) => call([{ name: "", body: `${Math.random()}`, shape: "star", color: "sun", trap: "", ...more }], from, h);
  const count = async () => (await all(db)).length;

  await wish({ body: "kept" });
  check("(the request works without the form)", !!action && !!(await find(db, "kept")), action);
  const before = await count();
  await wish({ body: "kept" });
  await wish({ trap: "http://spam.example" }, "10.1.0.2");
  await wish({ body: " \u200b " }, "10.1.0.2");
  await wish({ body: "x".repeat(161) }, "10.1.0.2");
  await call([null], "10.1.0.2");
  await call([{ name: 5, body: { a: 1 }, shape: [], color: null }], "10.1.0.2");
  check("twice the same, programs, nothing and far too much aren't kept", (await count()) === before, await all(db));
  await wish({ body: "sneaky", shape: "<script>", color: "url(x)", shown: true, by_admin: true, sender: null }, "10.1.0.3");
  const sneaky = await find(db, "sneaky");
  check("nobody can say yes to their own, or invent a shape", sneaky && !sneaky.shown && !sneaky.by_admin && sneaky.sender && sneaky.shape === "lantern" && sneaky.color === "rose", sneaky);
  await wish({ body: "another person" }, "10.1.0.4", headers("visitor"));
  check("nor somebody who's signed in as another person", (await find(db, "another person"))?.shown === false);
  const start = await count();
  await Promise.all(Array.from({ length: 40 }, () => wish({}, "10.1.0.5")));
  const got = (await count()) - start;
  check("fifteen in an hour are enough, even all at once", got === 15 || got === 16, got);

  await db.query("insert into wishes (body, sender, created_at) values ('old', 'abc', now() - interval '25 hours')");
  await wish({ body: "today" }, "10.1.0.6");
  check("after a day the sign of who sent it is wiped", await eventually(async () => (await find(db, "old")).sender === null));

  // Straight to the database, with the key every browser has.
  const { BACKEND } = await import("../support/site.mjs");
  const { ANON_KEY } = await import("../support/backend.mjs");
  const rest = (path, options = {}) => fetch(`${BACKEND}/rest/v1/${path}`, { ...options, headers: { apikey: ANON_KEY, authorization: `Bearer ${ANON_KEY}`, "content-type": "application/json", ...options.headers } });
  const read = await (await rest("wishes?select=id,body,shown")).json();
  check("the database shows visitors only what may be seen", Array.isArray(read) && read.length > 0 && read.every((w) => w.shown), read);
  check("not who sent one, and it lets them write nothing", (await rest("wishes?select=sender")).status === 403 && (await rest("wishes", { method: "POST", body: JSON.stringify({ body: "direct", shown: true }) })).status === 403);

  // Somebody has sent a lot of nonsense.
  const p = await tab({ as: "admin" });
  await p.goto(`${site}/admin/comments`);
  await p.until(byText("✕ delete all"));
  await db.query("insert into wishes (body) values ('just now')");
  await p.click(byText("✕ delete all"));
  check("all that wait can be deleted at once, but none that came meanwhile", await eventually(async () => (await all(db)).filter((w) => !w.shown).map((w) => w.body).join() === "just now"), (await all(db)).map((w) => w.body));
}

async function manyOfThem({ site, check, tab, db, shot }) {
  await db.query("delete from wishes");
  await db.query(`insert into wishes (body, name, shape, color, shown, created_at)
    select 'wish number ' || n, 'N' || n, (array['lantern','star','moon','crane','heart'])[1 + n % 5], (array['rose','sun','leaf','sky','lilac','cream'])[1 + n % 6], true, now() - n * interval '1 minute' from generate_series(1, 27) n`);
  for (const [where, size] of [["phone", PHONE], ["laptop", { width: 1280, height: 900 }]]) {
    const p = await calm(await tab(size));
    await p.goto(`${site}/wishes`);
    check(`${where}: twenty at once`, await p.until("document.querySelectorAll('[data-wish]').length===20"));
    await shot(p, where);
    // Every one can be tapped: in its middle there is no other one, and it's inside.
    const covered = await p.evaluate(`(()=>{const sky=document.querySelector('[data-sky]').getBoundingClientRect();return [...document.querySelectorAll('[data-wish]')].filter(b=>{b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),s=document.querySelector('[data-sky]').getBoundingClientRect();return r.left<s.left-6||r.right>s.right+6||r.top<s.top-6||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}).map(b=>b.getAttribute('aria-label'))})()`);
    check(`${where}: each of them can be reached`, !covered.length, covered);
    await p.click(byText("27 wishes, show others"));
    check(`${where}: then the other seven`, await p.until("document.querySelectorAll('[data-wish]').length===7"));
    await p.click(byText("27 wishes, show others"));
    check(`${where}: and round again`, await p.until("document.querySelectorAll('[data-wish]').length===20"));
    check(`${where}: no errors`, !p.problems.length, p.problems.slice(0, 3));
  }
  const p = await tab(PHONE);
  await p.goto(`${site}/wishes`);
  await p.until("document.querySelectorAll('[data-wish]').length===20");
  const at = await p.evaluate("(b=>{b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})(document.querySelector('[data-wish]'))");
  await sleep(300);
  await p.stroke([at]);
  check("a light can be tapped while it floats", await p.until(`${OPEN}?.textContent.includes('wish number 1')`));
  await shot(p, "floating");
  await p.goto(site);
  check("the home page says how many there are", await p.until("document.querySelector('[data-testid=wish-strip]')?.textContent.includes('27 wishes so far')"));
}
