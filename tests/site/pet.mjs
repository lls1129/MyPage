// The virtual pet: chosen, named, and looked after for a while, with a finger
// and with the keyboard.

import { sleep } from "../support/patience.mjs";
import { byText } from "../support/browser.mjs";

const PHONE = { width: 390, height: 760, phone: true };
const pet = "JSON.parse(localStorage.getItem('mw_pet')??'null')";
const board = "document.querySelector('[data-board]')";
const onIt = `${board}.querySelector('button')`;
const need = (n) => `Number(document.querySelector('[data-need="${n}"]').getAttribute('aria-valuenow'))`;
const says = `${board}.querySelector('[role=status]').innerText`;
const act = (name) => byText(name, "[data-game] [role=group] button");
const petals = "Number([...document.querySelectorAll('[data-game] .label')].find(e=>e.textContent==='petals').nextElementSibling.textContent.replace(/\\D/g,''))";

/** Somebody who has been here for a while. */
const someone = (more = {}) => {
  const now = Date.now();
  return { name: "mochi", kind: "cat", fur: "honey", mark: "plain", likes: "fish", born: now - 5 * 864e5, at: now, tummy: 40, fun: 62, fresh: 70, energy: 80, asleep: false, love: 10, petals: 40, owns: [], has: {}, found: [], stroked: 0, rounds: { day: "", n: 0 }, diary: [{ at: now - 5 * 864e5, what: "home" }], ...more };
};
/** (`gift`: today's present has been given already, by the page's own calendar.) */
const letIn = (p, who, gift = true) =>
  p.evaluate(`(()=>{const w=${JSON.stringify(who)};if(${gift}){const d=new Date();w.gift=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}localStorage.setItem('mw_pet',JSON.stringify(w))})()`);

export default async function (ctx) {
  await ctx.together(adopting, caring, shopping, moving);
  await ctx.together(coming, sizes);
}

async function adopting({ site, check, tab, shot }) {
  const p = await tab(PHONE);
  await p.goto(`${site}/pets`);
  check("the pets page leads to it", await p.until("document.querySelector('[data-pet-door]')?.innerText.includes('a pet of your own')"));
  await p.click("document.querySelector('[data-pet-door]')");
  check("one can choose", await p.until("location.pathname==='/pets/yours'&&!!document.querySelector('form')"));
  await p.click(byText("bunny"));
  await p.click("document.querySelector('button[aria-label=mint]')");
  await p.click(byText("with a star"));
  check("the picture follows", await p.until("document.querySelector('svg[role=img]').getAttribute('aria-label')==='a mint bunny'"));
  await p.fill("document.querySelector('form input')", "Klößchen");
  await shot(p, "adopt");
  await p.click(byText("take klößchen home"));
  check("it moves in", await p.until(`document.querySelector('h1').innerText==='Klößchen'&&!!${board}`));
  const it = await p.evaluate(pet);
  check("as it was chosen", it.kind === "bunny" && it.fur === "mint" && it.mark === "star", it);
  await p.click(act("diary"));
  check("the diary begins", await p.until("document.querySelector('[data-diary]').innerText.includes('Klößchen moved in')"));
  await p.fill("document.querySelector('[data-game] form input')", "Mo");
  await p.click(byText("save", "[data-game] form button"));
  check("it can be called something else", await p.until("document.querySelector('h1').innerText==='Mo'"));
  await p.goto(`${site}/pets`);
  check("the door knows its name", await p.until("document.querySelector('[data-pet-door]')?.innerText.includes('Mo is waiting for you')"));
  await p.goto(`${site}/pets/yours`);
  await p.click(act("diary"));
  p.answerDialogs(false);
  await p.click(byText("say goodbye"));
  check("“no” keeps it", !!(await p.evaluate(pet)));
  p.answerDialogs(true);
  await p.click(byText("say goodbye"));
  check("“yes” lets it go", (await p.until("!!document.querySelector('form')&&!document.querySelector('[data-board]')")) && (await p.evaluate("localStorage.getItem('mw_pet')===null")));
  check("no errors while adopting", !p.problems.length, p.problems.slice(0, 3));
}

async function caring({ site, check, tab, shot }) {
  const p = await tab(PHONE);
  await p.goto(`${site}/games`);
  await letIn(p, someone());
  await p.goto(`${site}/pets/yours`);
  await p.until(`!!${onIt}`);
  await p.click("document.querySelector('[data-food=rice]')");
  check("a rice ball fills it", await p.until(`${need("tummy")}>=60`), await p.evaluate(need("tummy")));
  await p.click("document.querySelector('[data-food=fish]')");
  check("fish is what it likes best", await p.until(`${says}.includes('favorite')`), await p.evaluate(says));
  check("that costs three petals", (await p.evaluate(petals)) === 37);
  check("and is marked from now on", await p.until("document.querySelector('[data-food=fish]').innerText.includes('♥')"));
  await p.evaluate(`document.querySelector('[data-food=fish]').scrollIntoView({block:'end'})`);

  const love = await p.evaluate(`${pet}.love`);
  const r = await p.box(onIt);
  await p.stroke(Array.from({ length: 8 }, (_, i) => ({ x: r.x - 28 + i * 8, y: r.y - 10 + (i % 2) * 8 })));
  check("being stroked is love", await p.until(`${pet}.love>${love}&&${board}.querySelectorAll('.floats').length>0`));

  await p.click(act("bath"));
  await p.until(`${onIt}.getAttribute('aria-label')==='wash mochi'`);
  await sleep(700); // (it climbs in)
  const tub = await p.box(onIt);
  // Two fingers, far apart, that hardly move.
  const touch = (type, ...at) => p.cdp("Input.dispatchTouchEvent", { type, touchPoints: at.map(([x, y], id) => ({ x: tub.x + x, y: tub.y + y, id })) });
  const dirty = await p.evaluate(need("fresh"));
  await touch("touchStart", [-60, 0]);
  await touch("touchStart", [-60, 0], [60, 0]);
  for (let i = 1; i < 14; i++) await touch("touchMove", [-60, i % 3], [60, i % 3]);
  await touch("touchEnd");
  await sleep(100);
  check("two fingers that rest aren't a bath", (await p.evaluate(need("fresh"))) <= dirty + 6, [dirty, await p.evaluate(need("fresh"))]);
  for (let n = 0; n < 6 && (await p.evaluate(need("fresh"))) < 100; n++)
    await p.stroke(Array.from({ length: 16 }, (_, i) => ({ x: tub.x + (i % 2 ? 40 : -40), y: tub.y - 50 + i * 6 })));
  check("rubbing makes it clean", await p.until(`${need("fresh")}===100&&${says}.includes('squeaky clean')`), await p.evaluate(need("fresh")));
  check("and that's worth something", (await p.evaluate(petals)) === 40, await p.evaluate(petals));
  await p.stroke(Array.from({ length: 12 }, (_, i) => ({ x: tub.x + (i % 2 ? 40 : -40), y: tub.y - 40 + i * 6 })));
  check("rubbing on doesn't hide that, and brings no more", (await p.evaluate(says)).includes("squeaky clean") && (await p.evaluate(petals)) === 40, await p.evaluate(says));

  await p.click(act("play"));
  await p.until(`${onIt}.getAttribute('aria-label')==='throw the ball'`);
  const fun = await p.evaluate(need("fun"));
  const room = await p.box(onIt);
  await p.stroke([{ x: room.left + room.w * 0.75, y: room.top + room.h * 0.8 }]);
  check("it fetches the ball", await p.until(`${need("fun")}>${fun}`));

  await p.click(act("sleep"));
  check("the lamp goes out", await p.until(`${board}.querySelector('svg').getAttribute('aria-label')==='mochi, asleep'`));
  await p.click(act("food"));
  await p.click("document.querySelector('[data-food=rice]')");
  check("nobody eats while asleep", await p.until(`${says}.startsWith('z z z')`));
  await shot(p, "asleep");
  await p.click(act("wake"));
  check("and on again", await p.until(`${board}.querySelector('svg').getAttribute('aria-label')==='mochi, awake'`));
  check("no errors while caring", !p.problems.length, p.problems.slice(0, 3));

  // All of it with the keyboard.
  const q = await tab({ width: 1280, height: 760 });
  await q.goto(`${site}/games`);
  await letIn(q, someone({ fresh: 60, fun: 92 }));
  await q.goto(`${site}/pets/yours`);
  const press = async (el) => {
    await q.until(`!!${el}`);
    await q.evaluate(`${el}.focus()`);
    await q.key("Enter");
  };
  await press("document.querySelector('[data-food=carrot]')");
  check("keys: a carrot", await q.until(`${need("tummy")}>=54`));
  await press(onIt);
  check("keys: stroked", await q.until(`${pet}.love>=13`), await q.evaluate(`${pet}.love`));
  await press(act("bath"));
  await q.until(`${onIt}.getAttribute('aria-label')==='wash mochi'`);
  for (let i = 0; i < 3; i++) await press(onIt);
  check("keys: washed", await q.until(`${need("fresh")}===100`), await q.evaluate(need("fresh")));
  await press(act("play"));
  await q.until(`${onIt}.getAttribute('aria-label')==='throw the ball'`);
  for (const at of [98, 100]) {
    await press(onIt);
    await q.until(`${need("fun")}>=${at}&&!${board}.querySelector('.pet-ball').style.transform.includes('rotate')`);
  }
  check("keys: played until it's happy", (await q.evaluate(need("fun"))) === 100 && (await q.evaluate(petals)) === 46, [await q.evaluate(need("fun")), await q.evaluate(petals)]);
  check("no errors with the keyboard", !q.problems.length, q.problems.slice(0, 3));
}

async function shopping({ site, check, tab, shot }) {
  const p = await tab(PHONE);
  await p.goto(`${site}/games`);
  await letIn(p, someone({ petals: 34 }));
  await p.goto(`${site}/pets/yours`);
  await p.click(act("things"));
  const thing = (id) => `document.querySelector('[data-thing="${id}"]')`;
  await p.click(thing("bow"));
  check("a bow is bought and put on", await p.until(`${thing("bow")}.getAttribute('aria-pressed')==='true'&&${petals}===24`));
  await p.click(thing("sprout"));
  check("a sprout takes its place", await p.until(`${thing("sprout")}.getAttribute('aria-pressed')==='true'&&${thing("bow")}.getAttribute('aria-pressed')==='false'&&${petals}===12`));
  await p.click(thing("bow"));
  await p.click(thing("bow"));
  check("what it has costs nothing any more, and can be put away", await p.until(`${thing("bow")}.getAttribute('aria-pressed')==='false'&&${petals}===12`));
  await p.click(thing("crown"));
  check("a crown has to wait", (await p.until(`${says}.includes('68')`)) && (await p.evaluate(petals)) === 12, await p.evaluate(says));
  await p.click(byText("for the room"));
  await p.until(`!!${thing("flags")}`);
  check("furniture is there, too", (await p.evaluate("document.querySelectorAll('[data-thing]').length")) === 12);
  await shot(p, "shop");

  check("no errors in the shop", !p.problems.length, p.problems.slice(0, 3));
}

async function moving({ site, check, tab }) {
  const p = await tab({ width: 1280, height: 800 });
  await p.goto(`${site}/games`);
  await letIn(p, someone({ name: "Pünktchen", owns: ["crown"], has: { head: "crown" }, found: ["shell"] }));
  await p.goto(`${site}/pets/yours`);
  await p.click(act("diary"));
  // (Here the clipboard is locked, so the link is shown.)
  await p.evaluate("(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('no'))},configurable:true})})()");
  await p.click(byText("to another device"));
  check("there's a link to take along", await p.until("document.querySelector('input[aria-label=\"the link\"]')?.value.includes('/pets/yours#pet=')"));
  const link = await p.evaluate("document.querySelector('input[aria-label=\"the link\"]').value");

  const q = await tab(PHONE);
  await q.goto(link);
  check("on the other one it stands at the door", await q.until("document.querySelector('h1')?.innerText==='Pünktchen is at the door'"));
  check("the address is clean again", (await q.evaluate("location.hash")) === "");
  check("nothing about it was sent to the site", !q.requests.some((r) => JSON.stringify(r).includes("pet=")));
  check("nobody moves in without being asked", await q.evaluate("localStorage.getItem('mw_pet')===null"));
  await q.click(byText("let Pünktchen in"));
  check("it moves in with all it has", await q.until(`${pet}?.has.head==='crown'&&${pet}.found[0]==='shell'&&document.querySelector('h1').innerText==='Pünktchen'`));

  await letIn(q, someone({ name: "Bo" }));
  await q.goto(`${site}/pets`);
  await q.goto(link);
  check("whoever lives here already is mentioned", await q.until("document.body.innerText.includes('Bo has to leave')"));
  await q.click(byText("no, keep Bo"));
  check("and may stay", (await q.until("document.querySelector('h1').innerText==='Bo'")) && (await q.evaluate(`${pet}.name`)) === "Bo");
  await q.goto(`${site}/pets`);
  await q.goto(link.slice(0, -30));
  check("half a link says so", await q.until("document.querySelector('[role=alert]')?.innerText.includes('missing')&&document.querySelector('h1').innerText==='Bo'"));
  check("no errors while moving", !p.problems.length && !q.problems.length, [...p.problems, ...q.problems].slice(0, 3));
}

async function coming({ site, check, tab, shot }) {
  const p = await tab(PHONE);
  await p.goto(`${site}/games`);
  const now = Date.now();
  await letIn(p, someone({ at: now - 3 * 864e5, gift: "2020-01-01", petals: 5, tummy: 90, fun: 90, fresh: 90, energy: 90 }), false);
  await p.goto(`${site}/pets/yours`);
  check("after three days there's a present", await p.until("document.querySelector('[data-gift]')?.innerText.includes('found')"));
  check("with petals", (await p.evaluate(petals)) === 15, await p.evaluate(petals));
  check("it got hungry, but it's still there", (await p.evaluate(need("tummy"))) < 34 && (await p.evaluate(need("tummy"))) >= 8);
  await shot(p, "present");
  await p.click(byText("aww"));
  check("the present is put away", await p.until("!document.querySelector('[data-gift]')"));
  await p.goto(`${site}/pets/yours`);
  await p.until(`!!${onIt}`);
  await sleep(400);
  check("one a day", !(await p.evaluate("!!document.querySelector('[data-gift]')")) && (await p.evaluate(petals)) === 15);
  await p.click(act("diary"));
  check("the diary tells of it", await p.until("document.querySelector('[data-diary]').innerText.includes('came home with')"));

  // A round of a game: petals for it.
  await p.goto(`${site}/games/yarn`);
  await p.until(`${board}.querySelectorAll('[data-ball]').length===5`);
  for (let i = 0; i < 5; i++) await p.click(byText("hint"));
  check("a round of a game brings petals", (await p.until("document.querySelector('[data-petals]')?.innerText==='3 ✿ for mochi'")) && (await p.evaluate(`${pet}.petals`)) === 18, await p.evaluate(`${pet}.petals`));
  await p.click("document.querySelector('[data-petals]')");
  check("and leads to it", await p.until(`location.pathname==='/pets/yours'&&${petals}===18`));
  check("no errors when coming back", !p.problems.length, p.problems.slice(0, 3));

  // Where nothing can be kept, it still works until the page is closed.
  const q = await tab(PHONE);
  await q.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')}" });
  await q.goto(`${site}/pets/yours`);
  await q.click(byText("take mochi home"));
  check("it moves in even where nothing can be kept", await q.until(`document.querySelector('h1')?.innerText==='mochi'`));
  await q.click("document.querySelector('[data-food=rice]')");
  check("and eats", await q.until(`${need("tummy")}>70`));
}

async function sizes({ site, check, tab }) {
  for (const [width, height, phone] of [[320, 568, true], [390, 664, true], [768, 1024, true], [844, 390, true], [1280, 720, false], [1920, 1080, false]]) {
    const p = await tab({ width, height, phone });
    await p.goto(`${site}/games`);
    await letIn(p, someone({ name: "Wilhelmine Mau" }));
    await p.goto(`${site}/pets/yours`);
    await p.until(`!!${onIt}`);
    const o = await p.evaluate(`(()=>{const r=${board}.getBoundingClientRect(),b=[...document.querySelectorAll('[data-game] [role=group] button')].map(e=>e.getBoundingClientRect());return {wide:document.documentElement.scrollWidth-innerWidth,board:Math.round(r.width),bottom:Math.round(Math.max(...b.slice(0,6).map(x=>x.bottom))),low:Math.round(Math.min(...b.slice(0,6).map(x=>x.height)))}})()`);
    check(`${width} × ${height}: nothing sticks out`, o.wide <= 0, o);
    check(`${width} × ${height}: the room is big enough`, o.board >= 250, o);
    if (height >= 660) check(`${width} × ${height}: room and buttons fit on the screen`, o.bottom <= height, o);
    check(`${width} × ${height}: buttons for fingers`, o.low >= 40, o);
    await p.close();
  }
}
