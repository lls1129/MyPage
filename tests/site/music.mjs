// The music player: it plays on from page to page, makes room for videos, and
// the admin decides what's in it.

import path from "node:path";
import { byText } from "../support/browser.mjs";
import { eventually, sleep } from "../support/patience.mjs";

const FILES = path.resolve(import.meta.dirname, "../support/files");
const BUTTON = "document.querySelector('[data-testid=music] > button')";
const PLAYER = "document.querySelector('[data-testid=player]')";
const AUDIO = `${PLAYER}.querySelector('audio')`;
const press = (label) => `${PLAYER}.querySelector('button[aria-label=${JSON.stringify(label)}]')`;
const song = (id) => `${PLAYER}.querySelector('[data-song="${id}"]')`;
const TUNES = ["first-cup", "moon-milk", "rain-on-the-window", "cat-on-the-sill", "looking-up", "one-more-round"];

/** It changes what every page shows, so nothing else may run meanwhile. */
export const alone = true;

export default async function (ctx) {
  await ctx.together(listening, onAPhone);
  await ownSongs(ctx);
  await switchedOff(ctx);
}

async function listening({ site, check, tab, shot }) {
  const p = await tab({ width: 1280, height: 860 });
  await p.goto(`${site}/`);
  check("nothing is fetched and nothing plays before somebody wants it", !p.requests.some((r) => /\.m4a/.test(r.url)) && !(await p.evaluate("!!document.querySelector('audio')")));
  await p.click(BUTTON);
  check("the button opens the player", await p.until(`${PLAYER}?.getClientRects().length`));
  check("with six tunes", (await p.evaluate(`[...${PLAYER}.querySelectorAll('[data-song]')].filter(e=>e.tagName==='BUTTON').map(b=>b.dataset.song).join()`)) === TUNES.join());
  await sleep(300);
  check("which still doesn't start by itself", await p.evaluate(`${AUDIO}.paused`));
  await p.click(press("play"));
  check("it plays", await p.until(`${AUDIO}.currentTime>0.3`, 15000), await p.evaluate(`${AUDIO}.error?.message??'no error'`));
  await shot(p, "player");
  await p.click(press("the next one"));
  check("the next one", await p.until(`${PLAYER}.querySelector('[data-testid=song]').textContent==='moon milk'&&${AUDIO}.currentTime>0.2`, 15000));

  await p.evaluate("(window.sameDocument=true,0)");
  await p.click("document.querySelector('nav a[href=\"/photos\"]')");
  await p.until("location.pathname==='/photos'&&!!document.querySelector('[data-photo-id]')");
  const before = await p.evaluate(`${AUDIO}.currentTime`);
  check("it plays on, on the next page", (await p.evaluate("window.sameDocument")) && (await p.until(`!${AUDIO}.paused&&${AUDIO}.currentTime>${before + 0.3}`)));
  check("and the player has closed", !(await p.evaluate(`${PLAYER}.getClientRects().length`)));
  check("the button shows that something plays", await p.evaluate(`${BUTTON}.getAttribute('aria-label')==='music, playing'`));

  await p.click(BUTTON);
  await p.until(`${PLAYER}.getClientRects().length`);
  await p.key("Escape");
  check("escape closes it and leaves the music", (await p.until(`!${PLAYER}.getClientRects().length`)) && (await p.evaluate(`!${AUDIO}.paused&&document.activeElement===${BUTTON}`)));
  await p.click(BUTTON);
  await p.click(song("one-more-round"));
  check("one can be chosen from the list", await p.until(`${PLAYER}.querySelector('[data-testid=song]').textContent==='one more round'&&${AUDIO}.currentTime>0.1`, 15000));
  await p.evaluate(`(${AUDIO}.currentTime=${AUDIO}.duration-0.3,0)`);
  check("after the last one comes the first", await p.until(`${PLAYER}.querySelector('[data-testid=song]').textContent==='first cup'&&${AUDIO}.currentTime>0.1&&!${AUDIO}.paused`, 15000));
  await p.click(press("this one again and again"));
  await p.evaluate(`(${AUDIO}.currentTime=${AUDIO}.duration-0.3,0)`);
  check("or the same one again", await p.until(`${AUDIO}.currentTime<3&&${AUDIO}.currentTime>0.1&&!${AUDIO}.paused`, 15000) && (await p.evaluate(`${PLAYER}.querySelector('[data-testid=song]').textContent`)) === "first cup");
  await p.click(press("pause"));
  check("pause", await p.until(`${AUDIO}.paused&&${BUTTON}.getAttribute('aria-label')==='music'`));
  await p.goto(`${site}/games`);
  await p.click(BUTTON);
  check("next time it remembers the last one, and to repeat it", await p.until(`${PLAYER}?.querySelector('[data-testid=song]')?.textContent==='first cup'&&${press("this one again and again")}.getAttribute('aria-pressed')==='true'`));
  await p.key("Escape");
  await p.key("/");
  await p.until("document.querySelector('[data-testid=command-palette] input')===document.activeElement");
  await p.type("tunes");
  await p.key("Enter");
  check("the quick jump opens it as well", await p.until(`${PLAYER}.getClientRects().length&&!document.querySelector('[data-testid=command-palette]')`));
  const get = await fetch(`${site}/music/1/first-cup.m4a`, { headers: { range: "bytes=0-99" } });
  check("the files can be fetched in parts, and are kept for a year", get.status === 206 && /immutable/.test(get.headers.get("cache-control")), [get.status, get.headers.get("cache-control")]);
  check("no errors with music", !p.problems.length, p.problems.slice(0, 3));
}

async function onAPhone({ site, check, tab, shot }) {
  const p = await tab({ phone: true, width: 360, height: 640 });
  for (const page of ["/", "/games/moons", "/explore"]) {
    await p.goto(site + page);
    // (In a game the button is at the top, so that nothing lies on the board.)
    const button = page.startsWith("/games/") ? "document.querySelector('[data-game] button[aria-label=music]')" : BUTTON;
    await p.click(button);
    await p.until(`${PLAYER}?.getClientRects().length`);
    await sleep(300);
    const box = await p.evaluate(`(r=>({left:r.left,top:r.top,right:innerWidth-r.right,wide:document.documentElement.scrollWidth-innerWidth}))(${PLAYER}.getBoundingClientRect())`);
    check(`phone, ${page}: the player fits on the screen`, box.left >= 0 && box.top >= 0 && box.right >= 0 && box.wide <= 0, box);
    if (page === "/games/moons") await shot(p, "phone");
    if (page === "/games/moons") check("in a game there is no button in the corner", !(await p.evaluate(`${BUTTON}.getClientRects().length`)));
    await p.key("Escape");
    check(`phone, ${page}: and closes again`, await p.until(`!${PLAYER}.getClientRects().length`));
  }
  // While somebody reads on, it steps aside.
  await p.goto(`${site}/bio`);
  const seen = (el) => `getComputedStyle(${el}).opacity==='1'`;
  const corner = "document.querySelector('[data-testid=music]')", up = "document.querySelector('[data-testid=back-to-top]')";
  await p.evaluate("(document.querySelector('main').style.minHeight='4000px',scrollTo(0,0),0)");
  const down = async (to) => (await p.evaluate(`(scrollTo({top:${to},behavior:'instant'}),0)`), await sleep(120));
  for (const y of [300, 900, 1400]) await down(y);
  check("phone: reading on, the button is out of the way", await p.until(`getComputedStyle(${corner}).opacity==='0'&&getComputedStyle(${up}).opacity==='0'`));
  await down(1300);
  check("phone: a bit up, and it's back, with the one to the top", await p.until(`${seen(corner)}&&${seen(up)}`));
  await p.click(BUTTON);
  await p.until(`${PLAYER}.getClientRects().length`);
  await down(1500);
  await sleep(300);
  check("phone: the open player stays", await p.evaluate(seen(corner)));
  await p.key("Escape");

  // Held sideways there isn't much height.
  const q = await tab({ phone: true, width: 740, height: 340 });
  await q.goto(`${site}/games/melody`);
  await q.click(BUTTON);
  await q.until(`${PLAYER}?.getClientRects().length`);
  await sleep(300);
  check("held sideways, the player fits, too", await q.evaluate(`${PLAYER}.getBoundingClientRect().top>=0`), await q.evaluate(`${PLAYER}.getBoundingClientRect().top`));
  await q.click(press("play"));
  await q.until(`${AUDIO}.currentTime>0.1`, 15000);
  await q.key("Escape");
  await q.click(byText("start with sound"));
  check("a game one has to listen to makes the music wait", await q.until(`${AUDIO}.paused`));
  check("no errors on a phone", !p.problems.length, p.problems.slice(0, 3));
}

const setting = async (db) => (await db.query("select value from app_settings where key = 'music'")).rows[0]?.value;

async function ownSongs({ site, check, tab, db, backend, shot, headers }) {
  const p = await tab({ as: "admin", height: 1000 });
  const LIST = "document.querySelector('[data-testid=songs]')";
  const values = `[...(${LIST}?.querySelectorAll('input')??[])].map(i=>i.value).join('|')`;
  await p.goto(`${site}/admin/music`);
  await p.attach("input[aria-label=songs]", [path.join(FILES, "song.m4a")]);
  check("a song can be added; its name comes from the file", await p.until(`${values}==='Paper boats|Somebody Kind'`, 20000), await p.evaluate("document.querySelector('main').innerText"));
  await eventually(async () => (await setting(db))?.songs?.length === 1);
  const [first] = (await setting(db)).songs;
  const file = backend.files.get(first.url.split("/object/public/")[1]);
  check("it's stored without the notes in the file", file?.type === "video/mp4" && !/example\.org|Somebody|Paper/.test(file.body.toString("latin1")) && Math.abs(first.seconds - 3) <= 1, [file?.type, first]);
  if (await p.evaluate("(async()=>(await AudioEncoder.isConfigSupported({codec:'mp4a.40.2',sampleRate:44100,numberOfChannels:1,bitrate:128000})).supported)()")) {
    await p.attach("input[aria-label=songs]", [path.join(FILES, "02 - Tiny_waltz.mp3")]);
    check("an mp3 is converted, and named after its file", await p.until(`${values}==='Paper boats|Somebody Kind|Tiny waltz|'`, 20000), await p.evaluate("document.querySelector('main').innerText"));
    await p.click("document.querySelector('[aria-label=\"Tiny waltz: earlier\"]')");
    check("they can be put in another order", await p.until(`${values}==='Tiny waltz||Paper boats|Somebody Kind'`));
    await eventually(async () => (await setting(db)).songs[0].title === "Tiny waltz");
  }
  await p.fill("document.querySelector('[data-song-row] input[aria-label=\"who made it\"]')", "me");
  await p.key("Enter");
  check("and get other names", await eventually(async () => (await setting(db)).songs[0].by === "me"), await setting(db));
  await p.click(`${LIST}.querySelector('[data-song-row="${first.id}"]').querySelectorAll('button')[0]`);
  check("“listen” plays it in the player", await p.until(`${AUDIO}?.currentTime>0.1&&${PLAYER}.querySelector('[data-testid=song]').textContent==='Paper boats'`, 15000), await p.evaluate(`${PLAYER}?.innerText`));
  // (It is only three seconds long, and has to play on until it's deleted.)
  await p.click(press("this one again and again"));
  if (await p.evaluate(`${PLAYER}.querySelector('[data-testid=song]').textContent!=='Paper boats'`)) await p.click(song(first.id));
  await shot(p, "admin");

  const v = await tab();
  await v.goto(`${site}/blog`);
  await v.click(BUTTON);
  check("visitors have the song, before the tunes", await v.until(`${song(first.id)}&&${song("first-cup")}`));
  await v.click(song(first.id));
  check("and can play it", await v.until(`${AUDIO}.currentTime>0.1`, 15000), await v.evaluate(`${AUDIO}.error?.message??'no error'`));

  // A video with sound comes first.
  await v.click(press("this one again and again"));
  await v.evaluate("(()=>{const f=document.createElement('video');f.src=" + JSON.stringify(first.url) + ";f.id='loud';document.body.append(f);return f.play().then(()=>0)})()");
  check("a video with sound makes the music wait", await v.until(`${AUDIO}.paused`));
  await v.evaluate("(document.querySelector('#loud').pause(),0)");
  check("and then it goes on", await v.until(`!${AUDIO}.paused`));
  // From one video straight to the next, whose window is then closed.
  const film = (id, more = "") => `(()=>{const f=document.createElement('video');f.src=${JSON.stringify(first.url)};f.id='${id}';f.loop=true;${more}document.body.append(f);return f.play().then(()=>0)})()`;
  await v.evaluate("(()=>{const f=document.querySelector('#loud');f.loop=true;f.currentTime=0;return f.play().then(()=>0)})()");
  await v.until(`${AUDIO}.paused`);
  await v.evaluate(film("second"));
  await v.evaluate("(document.querySelector('#loud').remove(),0)");
  await sleep(400);
  check("it also waits for the video after that", await v.evaluate(`${AUDIO}.paused&&!document.querySelector('#second').paused`));
  await v.evaluate("(document.querySelector('#second').remove(),0)");
  check("and goes on when that one is closed while it plays", await v.until(`!${AUDIO}.paused`));
  await v.evaluate(film("silent", "f.muted=true;"));
  await sleep(300);
  check("a silent one doesn't disturb it", await v.evaluate(`!${AUDIO}.paused`));
  await v.evaluate("(document.querySelector('#silent').muted=false,0)");
  check("until it gets its sound", await v.until(`${AUDIO}.paused`));
  await v.evaluate("(document.querySelector('#silent').remove(),0)");
  await v.until(`!${AUDIO}.paused`);

  // No connection for a moment.
  await v.block("*/music/1/moon-milk.m4a");
  await v.click(BUTTON);
  if (!(await v.evaluate(`${PLAYER}.getClientRects().length`))) await v.click(BUTTON);
  await v.click(song("moon-milk"));
  check("a song that can't be fetched says so", await v.until(`${PLAYER}.innerText.includes('can’t be played')`), await v.evaluate(`${PLAYER}.innerText`));
  await v.block();
  await v.click(press("play"));
  check("and plays at the next try", await v.until(`!${AUDIO}.paused&&${AUDIO}.currentTime>0.1&&${AUDIO}.dataset.song==='moon-milk'`, 15000), await v.evaluate(`${PLAYER}.innerText`));

  // Only the admin.
  const call = p.requests.findLast((r) => r.method === "POST" && Object.keys(r.headers).some((h) => h.toLowerCase() === "next-action"));
  const action = Object.entries(call.headers).find(([h]) => h.toLowerCase() === "next-action")[1];
  const was = JSON.stringify(await setting(db));
  for (const who of [null, "visitor"]) {
    await fetch(`${site}/admin/music`, { method: "POST", redirect: "manual", headers: { "next-action": action, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", origin: site, ...headers(who) }, body: JSON.stringify([{ shown: false, tunes: false, songs: [] }, null]) });
  }
  check("nobody else can change the music", JSON.stringify(await setting(db)) === was);

  await p.click(`document.querySelector('[aria-label="delete Paper boats"]')`);
  check("deleting one asks first, and takes the file along", await eventually(() => !backend.files.has(first.url.split("/object/public/")[1])) && p.dialogs.some((d) => d.includes("Paper boats")), p.dialogs);
  check("a song that is playing stops when it's deleted", await p.until(`${AUDIO}.paused`));
  check("no errors with own songs", !p.problems.length && !v.problems.length, [...p.problems, ...v.problems].slice(0, 3));
}

async function switchedOff({ site, check, tab, db }) {
  const p = await tab({ as: "admin" });
  await p.goto(`${site}/admin/music`);
  await p.click(byText("visitors can listen", "label"));
  await eventually(async () => (await setting(db)).shown === false);
  const v = await tab();
  await v.goto(`${site}/`);
  await sleep(400);
  check("switched off, visitors have no button", !(await v.evaluate(`!!${BUTTON}`)));
  check("the admin still has", await p.until(`!!${BUTTON}`));
  await db.query("delete from app_settings where key = 'music'");
}
