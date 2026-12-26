// What came to the blog with migration 0037, and videos in posts: comments,
// hearts, publishing at a set time.

import path from "node:path";
import { byText } from "../support/browser.mjs";
import { eventually, sleep } from "../support/patience.mjs";
import { previewOf } from "../support/preview.mjs";

const CLIP = path.resolve(import.meta.dirname, "../support/files/clip.mp4");
const TITLE = "document.querySelector('input[aria-label=title]')";
const TEXT = "document.querySelector('textarea[aria-label=text]')";
const PREVIEW = "document.querySelector('[data-testid=preview]')";
const DIALOG = "document.querySelector('[data-testid=post-video]')";
const STATUS = "[...document.querySelectorAll('[data-bar] [role=status]')].map(e=>e.textContent).join(' | ')";
const button = (name) => byText(name, "button");
const tool = (name) => `document.querySelector('[role=toolbar] button[aria-label="${name}"]')`;
const field = (name) => `[...document.querySelectorAll('label')].find(l=>l.textContent.startsWith(${JSON.stringify(name)}))?.querySelector('input,textarea')`;
const put = (el, value) =>
  `(()=>{const e=${el};Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));return e.value})()`;
const html = async (url, options) => (await fetch(url, options)).text();
const status = async (url) => (await fetch(url)).status;

const post = (db, slug) => db.query("select *, posted_on::text as day from blog_posts where slug = $1", [slug]).then((r) => r.rows[0]);
const add = (db, p) => {
  const row = { body: "Some text.", posted_on: "2026-02-01", published: true, ...p };
  const keys = Object.keys(row);
  return db.query(`insert into blog_posts (${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) returning *`, Object.values(row)).then((r) => r.rows[0]);
};
const comments = (db, id) => db.query("select * from blog_comments where post_id = $1 order by created_at", [id]).then((r) => r.rows);

/** Its posts are the newest ones, which other suites expect of their own. */
export const alone = true;

export default async function (ctx) {
  await ctx.together(newVideo, videoFromAlbum, writingComments, commentRules, hearts, setTime);
  await ctx.together(flood, tooLate);
}

/** Somebody has sent a lot of nonsense. */
async function flood({ site, check, tab, db }) {
  const { id } = await add(db, { slug: "flood", title: "Flood" });
  await db.query("insert into blog_comments (post_id, name, body, shown) select $1::uuid, 'Kind', 'a good one', true union all select $1::uuid, 'Spam', 'buy ' || n, false from generate_series(1, 6) n", [id]);
  const p = await tab({ as: "admin" });
  await p.goto(`${site}/admin/comments`);
  await p.until(byText("✕ delete all"));
  // This one comes while the admin is looking.
  await db.query("insert into blog_comments (post_id, name, body, created_at) values ($1, 'Late', 'and me?', now() + interval '1 second')", [id]);
  await p.click(byText("✕ delete all"));
  check("all that wait can be deleted at once, after a question", await eventually(async () => (await comments(db, id)).map((c) => c.name).join() === "Kind,Late"), await comments(db, id));
  check("it says how many", /delete all \d+ that are waiting/.test(p.dialogs.at(-1)), p.dialogs);
}

/** A post that was deleted before its time came. */
async function tooLate({ site, check, tab, db }) {
  const { id } = await add(db, { slug: "too-late", title: "Too late", publish_at: "2026-03-02T09:00:00Z", removed_at: "2026-03-01T09:00:00Z" });
  const p = await tab({ as: "admin" });
  await p.goto(`${site}/admin/deleted`);
  await p.click(`[...document.querySelector('[data-deleted-id="${id}"]').querySelectorAll('button')].find(b=>b.textContent.includes('bring back'))`);
  check("brought back after its time, a post is a draft, and one is told", await p.until("document.querySelector('main [role=status]')?.textContent.includes('“Too late”')&&document.querySelector('main [role=status]').textContent.includes('as a draft')"), await p.evaluate("document.querySelector('main').innerText.slice(0,400)"));
  const row = await post(db, "too-late");
  check("so nobody else can read it", row.removed_at === null && !row.published && (await status(`${site}/blog/too-late`)) === 404, row);
}

async function newVideo({ site, check, tab, backend, shot }) {
  const file = (url) => backend.files.get(url?.split("/object/public/")[1]);
  const p = await tab({ as: "admin", height: 1000 });
  await p.goto(`${site}/admin/blog/edit`);
  await p.fill(TITLE, "At the sea");
  await p.fill(TEXT, "Listen:");
  await p.attach("[data-testid=video-file]", [CLIP]);
  check("a video opens in a window of its own", await p.until(`/of 0:05/.test(${DIALOG}?.querySelector('[data-testid=clip-length]')?.textContent)`, 20000));
  await p.key("Escape");
  check("escape puts it away again", (await p.until(`!${DIALOG}`)) && (await p.evaluate(`${TEXT}.value`)) === "Listen:");
  await p.attach("[data-testid=video-file]", [CLIP]);
  await p.until(`/of 0:05/.test(${DIALOG}?.querySelector('[data-testid=clip-length]')?.textContent)`, 20000);
  await p.evaluate(put("document.querySelector('[aria-label=\"where the video ends\"]')", "3"));
  await p.until(`/to 0:03/.test(${DIALOG}.querySelector('[data-testid=clip-length]').textContent)`);
  await p.fill(field("words under it"), "waves [and] wind");
  await shot(p, "video-window");
  // A slow connection: nothing is sent before `window.go()`.
  await p.evaluate("(()=>{const send=window.fetch,wait=new Promise(r=>window.go=r);window.fetch=(url,o)=>/\\/upload\\/sign\\//.test(url?.url??url)?wait.then(()=>send(url,o)):send(url,o)})()");
  await p.click(button("put it into the post"));
  check("its place in the text is kept while it's on its way", await p.until(`/!\\[uploading clip\\.mp4 /.test(${TEXT}.value)`), await p.evaluate(`${TEXT}.value`));
  await p.click(button("publish"));
  check("publishing has to wait for it", await p.until(`${STATUS}.includes('still on its way')`), await p.evaluate(STATUS));
  await p.evaluate("(window.go(),0)");
  const done = `/^Listen:\\n\\n!\\[waves and wind\\]\\((\\S+\\/videos\\/blog\\/[0-9a-f-]+\\.mp4)#320x180x3\\)/.exec(${TEXT}.value)?.[1]`;
  check("then it's in the text", await p.until(done, 40000), await p.evaluate(`${TEXT}.value`));
  const film = await p.evaluate(done);
  const still = film?.replace("/videos/", "/photos/").replace(".mp4", ".jpg");
  check("film and still are stored next to each other", file(film)?.type === "video/mp4" && file(still)?.type === "image/jpeg", [file(film)?.type, file(still)?.type]);
  check("without the place where it was filmed", film && !/12\.34|065\.4|ISO6709/.test(file(film).body.toString("latin1")));
  check("the preview shows it", await p.until(`${PREVIEW}.querySelector('video')?.getBoundingClientRect().height>50&&${PREVIEW}.textContent.includes('waves and wind')`));
  await p.click(button("publish"));
  check("now it can be published", await p.until(`${STATUS}.includes('published ✿')`), await p.evaluate(STATUS));
  check("no errors with a video", !p.problems.length, p.problems.slice(0, 3));

  // More of them, stopped while they're converted and while they're sent.
  const stop = "document.querySelector('[data-testid=video-progress] button')";
  const stored = () => [...backend.files.keys()].filter((name) => name.startsWith("videos/blog/")).length;
  for (const word of ["getting it ready", "uploading"]) {
    const before = stored();
    await p.attach("[data-testid=video-file]", [CLIP]);
    await p.until(`/of 0:05/.test(${DIALOG}?.querySelector('[data-testid=clip-length]')?.textContent)`, 20000);
    await p.evaluate(`(window.stopped=0,window.watch=new MutationObserver(()=>{if(!window.stopped&&${stop}?.parentElement.textContent.includes('${word}')){window.stopped=1;${stop}.click()}}),window.watch.observe(document.body,{subtree:true,childList:true,characterData:true}),0)`);
    await p.click(button("put it into the post"));
    const over = await p.until(`window.stopped&&!${TEXT}.value.includes('uploading')&&!${stop}`, 40000);
    check(`stopped at “${word}”, a video leaves nothing in the text`, over && (await p.evaluate(`${TEXT}.value.match(/!\\[/g).length`)) === 1, await p.evaluate(`${TEXT}.value`));
    check(`nor in the storage (${word})`, await eventually(() => stored() === before), stored() - before);
    await p.evaluate("(window.watch.disconnect(),0)");
  }
  check("and says nothing about an error", !(await p.evaluate("!!document.querySelector('[data-testid=markdown-field] [role=alert]')")));

  for (const phone of [false, true]) {
    const v = await tab(phone ? { phone: true, width: 390, height: 780 } : {});
    const where = phone ? "phone: " : "";
    await v.goto(`${site}/blog/at-the-sea`);
    const video = "document.querySelector('#post-body video')";
    check(`${where}visitors see its picture and how long it is`, await v.until(`document.querySelector('#post-body').textContent.includes('0:03')&&${video}.poster.includes('photos')`));
    check(`${where}the film isn't fetched before somebody wants it`, !v.requests.some((r) => r.url.includes("/videos/")));
    check(`${where}it fits`, await v.evaluate(`(r=>document.documentElement.scrollWidth<=innerWidth&&r.height<=innerHeight*.8&&Math.abs(r.width/r.height-16/9)<.05)(${video}.getBoundingClientRect())`));
    await v.click("document.querySelector('[aria-label=\"play the video\"]')");
    check(`${where}it plays`, await v.until(`${video}.currentTime>0.3`, 15000), await v.evaluate(`${video}.error?.message??'no error'`));
    if (!phone) await shot(v, "video-in-post");
    check(`${where}no errors while watching`, !v.problems.length, v.problems.slice(0, 3));
  }
  const shared = await previewOf(`${site}/blog/at-the-sea`);
  check("a shared link shows its still", !!still && shared.picture === still, shared.picture);
}

/** One that's on the site already: the post plays the same file. */
async function videoFromAlbum({ site, check, tab, db, backend }) {
  const base = (await db.query("select image_url from photos limit 1")).rows[0].image_url.split("/photos/")[0];
  const id = "77777777-7777-4777-8777-777777777777";
  const film = `${base}/videos/${id}.mp4`;
  const { default: fs } = await import("node:fs");
  backend.files.set(`videos/${id}.mp4`, { body: fs.readFileSync(CLIP), type: "video/mp4" });
  backend.files.set("photos/still-77.png", backend.files.get("photos/photo-5.png"));
  const row = (await db.query("insert into photos (image_url, caption, video_url, video_seconds, width, height, created_at) values ($1, 'Kites', $2, 5, 480, 640, '2020-01-02') returning id", [`${base}/photos/still-77.png`, film])).rows[0];

  const p = await tab({ as: "admin" });
  await p.goto(`${site}/admin/blog/edit`);
  await p.fill(TITLE, "Kites");
  const pick = `document.querySelector('[data-pick="${row.id}"]')`;
  await p.click(tool("my photos"));
  check("videos of the site are marked in the chooser", await p.until(`${pick}?.textContent.includes('0:05')`));
  await p.click(pick);
  await p.click(byText("add 1"));
  check("the post plays the same film", await p.until(`${TEXT}.value.includes(${JSON.stringify(`![Kites](${film}#480x640x5)`)})`), await p.evaluate(`${TEXT}.value`));
  check("with a still of its own", backend.files.get(`photos/blog/${id}.jpg`)?.type === "image/jpeg");
  await p.click(button("publish"));
  await p.until(`${STATUS}.includes('published ✿')`);

  // Deleting one leaves the film to the other.
  const forever = async (what) => {
    await p.goto(`${site}/admin/deleted`);
    await p.click(`[...document.querySelector('[data-deleted-id="${what}"]').querySelectorAll('button')].find(b=>b.textContent.includes('forever'))`);
    await p.until(`!document.querySelector('[data-deleted-id="${what}"]')`);
  };
  await db.query("update photos set removed_at = now() where id = $1", [row.id]);
  await forever(row.id);
  check("deleting the video from the album keeps the film for the post", backend.files.has(`videos/${id}.mp4`) && !(await db.query("select 1 from photos where id = $1", [row.id])).rows.length);
  const { id: postId } = await post(db, "kites");
  await db.query("update blog_posts set removed_at = now() where id = $1", [postId]);
  await forever(postId);
  check("deleting the post as well removes it", await eventually(() => !backend.files.has(`videos/${id}.mp4`) && !backend.files.has(`photos/blog/${id}.jpg`)));
}

async function writingComments({ site, check, tab, db, shot }) {
  const { id } = await add(db, { slug: "say-hello", title: "Say hello", tags: ["hello"] });
  const url = `${site}/blog/say-hello`;
  const v = await tab({ phone: true, width: 390, height: 780 });
  await v.goto(url);
  check("a post says that nobody has written yet", await v.until("document.querySelector('#comments')?.textContent.includes('nothing here yet')"));
  const send = byText("send ✿", "[data-testid=comment-form] button");
  const alert = "document.querySelector('[data-testid=comment-form] [role=alert]')?.textContent??''";
  await v.click(send);
  check("without a name it asks for one", await v.until(`(${alert}).includes('call you')`));
  await v.fill(field("your name"), "Mina 🌷");
  await v.click(send);
  check("and for words", await v.until(`(${alert}).includes('nothing written')`));
  await v.fill(field("your words"), "How lovely!\nSee <b>this</b> https://spam.example [x](javascript:alert(1))");
  await v.click(send);
  check("then it says thank you", await v.until("document.querySelector('#comments [role=status]')?.textContent.includes('once they’ve been read')"), await v.evaluate(alert));
  await shot(v, "thank-you");
  const [mine] = await comments(db, id);
  check("the comment waits", mine && !mine.shown && !mine.by_admin && mine.name === "Mina 🌷" && mine.body.startsWith("How lovely!\nSee <b>"), mine);
  check("nothing in it says who sent it", /^[0-9a-f]{32}$/.test(mine?.sender ?? "") && !JSON.stringify(mine).includes("127.0.0.1"), mine?.sender);
  check("nobody else sees it", !(await html(url)).includes("How lovely"));
  check("the name is remembered in that browser", (await v.goto(url), await v.until(`${field("your name")}?.value==='Mina 🌷'`)));

  const p = await tab({ as: "admin" });
  await p.goto(`${site}/blog`);
  check("the admin sees a dot in the menu", await p.until("document.querySelector('a[href=\"/admin\"] [data-testid=waiting-dot]')?.getClientRects().length>0"));
  await p.click("document.querySelector('nav a[href=\"/admin\"]')");
  check("and on the admin page how many wait", await p.until("/\\d+ comments? (and \\d+ wish(es)? )?waiting for you/.test(document.querySelector('a[href=\"/admin/comments\"]')?.textContent)"));
  await p.click("document.querySelector('a[href=\"/admin/comments\"]')");
  const card = `document.querySelector('[data-comment="${mine?.id}"]')`;
  check("it's on the comments page, with the post it belongs to", await p.until(`${card}?.textContent.includes('Say hello')`));
  await shot(p, "comments-page");
  await p.click(`[...${card}.querySelectorAll('button')].find(b=>b.textContent.includes('show it'))`);
  check("one press shows it", await p.until(`[...${card}.querySelectorAll('button')].some(b=>b.textContent==='hide')`));
  const page = await html(url);
  check("now everybody can read it", page.includes("How lovely!") && page.includes("1 comment"));
  check("as plain text, nothing in it works", page.includes("&lt;b&gt;this&lt;/b&gt;") && !page.includes('href="https://spam.example') && !/href="javascript/.test(page));
  check("the list says how many a post has", /1 comment/.test(await html(`${site}/blog?tag=hello`)));

  // The answer.
  await p.goto(url);
  await p.fill(field("your name"), "me");
  await p.fill(field("your words"), "thank you, Mina");
  await p.click(send);
  check("what the admin writes appears at once, with a sign", await p.until("[...document.querySelectorAll('[data-comment]')].at(-1)?.textContent.includes('who writes here')&&document.querySelector('#comments').textContent.includes('2 comments')"), await p.evaluate("document.querySelector('#comments').textContent"));
  check("and the field is empty again", (await p.evaluate(`${field("your words")}.value`)) === "");
  await shot(p, "comments");
  await p.click(`[...${card}.querySelectorAll('button')].find(b=>b.textContent==='hide')`);
  await p.until(`${card}?.textContent.includes('waiting for you')`);
  check("it can be hidden again", !(await html(url)).includes("How lovely"));
  await p.click(`[...${card}.querySelectorAll('button')].find(b=>b.textContent.includes('delete'))`);
  check("and deleted, after a question", (await p.until(`!${card}`)) && p.dialogs.at(-1)?.includes("Mina 🌷") && (await comments(db, id)).length === 1, p.dialogs);

  await v.goto(url);
  check("phone: nothing sticks out", (await v.until("document.querySelector('#comments')")) && (await v.evaluate("document.documentElement.scrollWidth<=innerWidth")));
  check("no errors with comments", !p.problems.length && !v.problems.length, [...p.problems, ...v.problems].slice(0, 3));

  // Closed for one post.
  await p.goto(`${site}/admin/blog/edit?post=${id}`);
  await p.click(field("comments"));
  await p.click(button("save changes"));
  await p.until(`${STATUS}.includes('saved ✿')`);
  const closed = await html(url);
  check("comments can be closed for a post; what's there stays", closed.includes("comments are closed here") && closed.includes("thank you, Mina") && !closed.includes("your words"));
}

/** Requests that don't come from the form. */
async function commentRules({ site, check, tab, db, headers }) {
  const open = await add(db, { slug: "rules", title: "Rules" });
  const closed = await add(db, { slug: "rules-closed", title: "Closed", comments_open: false });
  const draft = await add(db, { slug: "rules-draft", title: "Draft", published: false });
  const later = await add(db, { slug: "rules-later", title: "Later", publish_at: "2099-01-01T00:00:00Z" });

  // Find out what the form's requests are called.
  const v = await tab();
  await v.goto(`${site}/blog/rules`);
  await v.until("document.querySelector('[data-testid=comment-form]')");
  await v.fill(field("your name"), "First");
  await v.fill(field("your words"), "one");
  const actionOf = () => v.requests.filter((r) => r.method === "POST").map((r) => Object.entries(r.headers).find(([h]) => h.toLowerCase() === "next-action")?.[1]).filter(Boolean).at(-1);
  await v.click(byText("send ✿"));
  await v.until("document.querySelector('#comments [role=status]')");
  const leave = actionOf();
  await v.click("document.querySelector('[data-testid=like]')");
  await eventually(() => actionOf() !== leave);
  const like = actionOf();
  const call = (action, args, from, h = {}) =>
    html(`${site}/blog/rules`, {
      method: "POST",
      headers: { "next-action": action, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: site, "x-forwarded-for": from, ...h },
      body: JSON.stringify(args),
    });
  const write = (more, from = "10.0.0.1", h) => call(leave, [{ post: open.id, name: "N", body: `${Math.random()}`, trap: "", ...more }], from, h);
  const count = async (p) => (await comments(db, p.id)).length;

  check("(the requests are known)", leave && like && leave !== like, [leave, like]);
  await write({ body: "kept" });
  check("(and work without the form)", (await comments(db, open.id)).some((c) => c.body === "kept"));
  const before = await count(open);
  await write({ body: "kept" });
  await write({ trap: "http://spam.example" }, "10.0.0.2");
  await write({ name: " \u200b" }, "10.0.0.2");
  await write({ body: "x".repeat(2001) }, "10.0.0.2");
  await call(leave, [null], "10.0.0.2");
  await call(leave, [{ post: { a: 1 }, name: ["x"], body: 5 }], "10.0.0.2");
  check("twice the same, programs, no name and far too much aren't kept", (await count(open)) === before, await comments(db, open.id));
  for (const [what, p] of [["a closed post", closed], ["a draft", draft], ["a post that isn't online yet", later]]) {
    await write({ post: p.id }, "10.0.0.3");
    check(`nobody can write under ${what}`, (await count(p)) === 0);
  }
  await write({ shown: true, by_admin: true, byAdmin: true, sender: null, body: "sneaky" }, "10.0.0.4");
  const sneaky = (await comments(db, open.id)).find((c) => c.body === "sneaky");
  check("nobody can say yes to their own words", sneaky && !sneaky.shown && !sneaky.by_admin && sneaky.sender, sneaky);
  await write({ body: "another person" }, "10.0.0.5", headers("visitor"));
  check("nor somebody who's signed in as another person", (await comments(db, open.id)).find((c) => c.body === "another person")?.shown === false);
  const start = await count(open);
  // (Two at the same moment may count each other wrongly by one.)
  const enough = (n, most) => n >= most && n <= most + 1;
  await Promise.all(Array.from({ length: 40 }, () => write({}, "10.0.0.6")));
  check("fifteen in an hour are enough, even all at once", enough((await count(open)) - start, 15), (await count(open)) - start);
  const some = await count(open);
  await write({}, "10.0.0.6");
  check("and no more after that", (await count(open)) === some);

  // Hearts without the button.
  const likes = async (slug) => (await post(db, slug)).likes;
  await call(like, [draft.id, true], "10.0.0.7");
  await call(like, [later.id, true], "10.0.0.7");
  check("a post nobody can read gets no hearts", (await likes("rules-draft")) + (await likes("rules-later")) === 0);
  const had = await likes("rules");
  await Promise.all(Array.from({ length: 45 }, () => call(like, [open.id, true], "10.0.0.8")));
  const got = (await likes("rules")) - had;
  check("one connection can't give a post endless hearts", enough(got, 30), got);

  // Who sent it: only for a day, and not the same for words and hearts.
  await db.query("insert into blog_comments (post_id, name, body, sender, created_at) values ($1, 'Old', 'long ago', 'abc', now() - interval '25 hours')", [open.id]);
  await write({ body: "from there, too" }, "10.0.0.8");
  const { rows } = await db.query("select distinct sender from blog_likes where post_id = $1 union all select sender from blog_comments where body = 'from there, too'", [open.id]);
  check("a comment can't be matched with hearts from the same place", rows.length >= 2 && rows.at(-1).sender && !rows.slice(0, -1).some((r) => r.sender === rows.at(-1).sender), rows);
  check("after a day the sign of who sent it is wiped", await eventually(async () => (await comments(db, open.id)).find((c) => c.name === "Old")?.sender === null));

  // Straight to the database, with the key every browser has.
  const { BACKEND } = await import("../support/site.mjs");
  const { ANON_KEY } = await import("../support/backend.mjs");
  const rest = (path, options = {}) => fetch(`${BACKEND}/rest/v1/${path}`, { ...options, headers: { apikey: ANON_KEY, authorization: `Bearer ${ANON_KEY}`, "content-type": "application/json", ...options.headers } });
  const read = await (await rest("blog_comments?select=id,body,shown")).json();
  check("the database shows visitors no waiting comment", Array.isArray(read) && read.every((c) => c.shown), read);
  check("nor who sent one, nor who liked what", (await rest("blog_comments?select=sender")).status === 403 && (await rest("blog_likes?select=reader")).status === 403);
  check("and lets them write neither", (await rest("blog_comments", { method: "POST", body: JSON.stringify({ post_id: open.id, name: "x", body: "direct", shown: true }) })).status === 403 && (await rest("blog_likes", { method: "POST", body: JSON.stringify({ post_id: open.id, reader: "x" }) })).status === 403);
}

async function hearts({ site, check, tab, db }) {
  await add(db, { slug: "hearts", title: "Hearts" });
  const likes = async () => (await post(db, "hearts")).likes;
  const HEART = "document.querySelector('[data-testid=like]')";
  const [a, b] = await Promise.all([tab({ phone: true, width: 390, height: 780 }), tab()]);
  await Promise.all([a, b].map((t) => t.goto(`${site}/blog/hearts`)));
  await a.click(HEART);
  check("a heart counts", (await a.until(`${HEART}.getAttribute('aria-pressed')==='true'&&${HEART}.textContent.includes('1')`)) && (await eventually(async () => (await likes()) === 1)), await likes());
  await b.click(HEART);
  check("one from somebody else as well", (await b.until(`${HEART}.textContent.includes('2')`)) && (await eventually(async () => (await likes()) === 2)), await b.evaluate(`${HEART}.textContent`));
  await a.goto(`${site}/blog/hearts`);
  check("it's still there after a reload, with the new number", await a.until(`${HEART}.getAttribute('aria-pressed')==='true'&&${HEART}.textContent.includes('2')`));
  // Away and back again, without a reload.
  await b.click("document.querySelector('nav a[href=\"/blog\"]')");
  await b.until("location.pathname==='/blog'");
  await b.evaluate("(history.back(),0)");
  check("and when one comes back to the page", await b.until(`location.pathname==='/blog/hearts'&&${HEART}?.getAttribute('aria-pressed')==='true'&&${HEART}.textContent.includes('2')`), await b.evaluate(`${HEART}?.textContent`));
  // Three quick presses: on, off, on. What the last one says is what counts.
  await b.evaluate(`(${HEART}.click(),${HEART}.click(),${HEART}.click(),0)`);
  check("quick presses end up right", (await b.until(`${HEART}.getAttribute('aria-pressed')==='false'`)) && (await eventually(async () => (await likes()) === 1)), [await likes(), await b.evaluate(`${HEART}.outerHTML`)]);
  await a.click(HEART);
  check("it can be taken back", (await a.until(`${HEART}.getAttribute('aria-pressed')==='false'`)) && (await eventually(async () => (await likes()) === 0)), await likes());
  // The connection goes right after the answer has come.
  await b.goto(`${site}/blog/hearts`);
  await b.until(HEART);
  await b.evaluate("(()=>{const send=window.fetch;window.stayed=1;window.fetch=(url,o)=>new Headers(o?.headers).has('next-action')?send(url,o):Promise.reject(new Error('offline'))})()");
  await b.click(HEART);
  await b.until(`${HEART}.getAttribute('aria-pressed')==='true'&&JSON.parse(localStorage.getItem('mw_liked_posts')).length===1`);
  await sleep(700);
  check("a connection that's lost right after a heart doesn't throw anybody out of the page", await b.evaluate(`window.stayed===1&&${HEART}.getAttribute('aria-pressed')==='true'`), await b.evaluate("window.stayed??'loaded again'"));
  check("the reader's number can't be read by the page", !(await a.evaluate("document.cookie")).includes("mw_reader"));
  await a.evaluate("(window.fetch=()=>Promise.reject(new Error('offline')),0)");
  await a.click(HEART);
  check("without a connection the heart doesn't pretend", await a.until(`${HEART}.getAttribute('aria-pressed')==='false'&&document.querySelector('#post-body').parentElement.textContent.includes('are you online')`));
}

async function setTime({ site, check, tab, db, shot }) {
  const p = await tab({ as: "admin", height: 1000 });
  await p.goto(`${site}/admin/blog/edit`);
  await p.fill(TITLE, "In a while");
  await p.fill(TEXT, "A letter to later.");
  const when = field("goes online");
  // The moment `minutes` from now, as this browser's own clock writes it.
  const at = (minutes) => p.evaluate(`(d=>new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16))(new Date(Date.now()+${minutes}*60000))`);
  await p.evaluate(put(when, await at(-10)));
  await p.click(button("publish"));
  check("a moment that's over is refused", (await p.until(`${STATUS}.includes('over already')`)) && !(await post(db, "in-a-while")), await p.evaluate(STATUS));
  const soon = await at(3 * 24 * 60);
  await p.evaluate(put(when, soon));
  check("the button says when", await p.until(`[...document.querySelectorAll('[data-bar] button')].some(b=>/^publish \\w+ \\d+, \\d+:\\d\\d [ap]m ✿$/.test(b.textContent))`), await p.evaluate("document.querySelector('[data-bar]').textContent"));
  await shot(p, "set-time");
  await p.click(button("publish"));
  check("it's saved for then", await p.until(`${STATUS}.includes('it goes online')`), await p.evaluate(STATUS));
  const row = await post(db, "in-a-while");
  const wanted = new Date(await p.evaluate(`new Date(${JSON.stringify(soon)}).toISOString()`));
  check("at the time that was typed", row?.published && row.publish_at?.getTime() === wanted.getTime(), [row?.publish_at, wanted]);
  check("and carries that day", row?.day === new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(wanted), row?.day);

  const places = { "the blog": "/blog", "the home page": "/", "the feed": "/blog/rss.xml", "the sitemap": "/sitemap.xml", "the search": "/search?q=letter" };
  const found = async () => Object.fromEntries(await Promise.all(Object.entries(places).map(async ([name, url]) => [name, (await html(site + url)).includes("/blog/in-a-while")])));
  const before = await found();
  check("until then nobody sees it anywhere", !Object.values(before).includes(true) && (await status(`${site}/blog/in-a-while`)) === 404, before);
  await p.goto(`${site}/admin/blog`);
  check("the admin's list says when", await p.until("/goes online \\w+ \\d+, \\d+:\\d\\d [ap]m/.test(document.querySelector('[data-testid=posts]').textContent)"));
  await p.goto(`${site}/blog/in-a-while`);
  check("and so does the page, which only the admin can open", await p.until("document.body.textContent.includes('until then only you can see this page')") && !(await p.evaluate("!!document.querySelector('[data-testid=like]')")));

  await p.goto(`${site}/admin/blog/edit?post=${row?.id}`);
  check("the time is still there when it's opened again", await p.until(`${when}?.value===${JSON.stringify(soon)}`), await p.evaluate(`${when}?.value`));
  check("with nothing to save", (await sleep(300), await p.evaluate(`${STATUS}.includes('everything is saved')`)), await p.evaluate(STATUS));
  // The moment comes, without anybody doing anything.
  await db.query("update blog_posts set publish_at = now() + interval '3 seconds' where id = $1", [row?.id]);
  check("a few seconds before: not yet", (await status(`${site}/blog/in-a-while`)) === 404);
  check("then it's online by itself", await eventually(async () => (await status(`${site}/blog/in-a-while`)) === 200));
  const after = await found();
  check("and everywhere", !Object.values(after).includes(false), after);

  // Changed one's mind.
  const other = await add(db, { slug: "sooner", title: "Sooner", publish_at: "2099-01-01T09:00:00Z", posted_on: "2099-01-01" });
  await p.goto(`${site}/admin/blog/edit?post=${other.id}`);
  await p.click(byText("back to a draft"));
  await p.until(`${STATUS}.includes('draft saved')`);
  check("it can go back to a draft, which keeps the time", !(await post(db, "sooner")).published && (await p.evaluate(`${when}.value`)).startsWith("2099-01-01"));
  await p.click(button("publish"));
  await p.until(`${STATUS}.includes('it goes online')`);
  await p.click(byText("publish now"));
  check("or online at once", (await p.until(`${STATUS}.includes('published ✿')`)) && (await status(`${site}/blog/sooner`)) === 200, await p.evaluate(STATUS));
  const now = await post(db, "sooner");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
  check("with today's date", now.day === today && now.publish_at === null, [now.day, now.publish_at]);
  check("no errors with set times", !p.problems.length, p.problems.slice(0, 3));
}
