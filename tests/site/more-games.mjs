// The six games that came later, played from the start to the end: with a
// finger, a mouse or the keyboard.

import { eventually, sleep } from "../support/patience.mjs";
import { byText } from "../support/browser.mjs";

const board = "document.querySelector('[data-board]')";
const count = (label) => `[...document.querySelectorAll('[data-game] .label')].find(e=>e.textContent===${JSON.stringify(label)})?.nextElementSibling.textContent`;
const ending = "document.querySelector('[data-ending]')";
const kept = (what) => `JSON.parse(localStorage.getItem('mw_games')??'{}')[${JSON.stringify(what)}]`;
const act = (label) => `document.querySelector('[data-game] button[aria-label="${label}"]')`;
const PHONE = { width: 390, height: 664, phone: true };

export default async function (ctx) {
  await ctx.together(yarn, tea, naps);
  await ctx.together(quilt, melody, longcat);
}

/* ---- yarn and cats ---- */

const around = (side, i) => [i - side, i + side, ...(i % side ? [i - 1] : []), ...(i % side < side - 1 ? [i + 1] : [])].filter((j) => j >= 0 && j < side * side);

/** Finds a way for every thread. */
function untangle(side, ends) {
  const taken = Array(side * side).fill(false);
  ends.flat().forEach((i) => (taken[i] = true));
  const ways = [];
  const go = (c, at, way) => {
    for (const n of around(side, at)) {
      if (n === ends[c][1]) {
        ways[c] = [...way, n];
        if (c + 1 === ends.length ? taken.every(Boolean) : go(c + 1, ends[c + 1][0], [ends[c + 1][0]])) return true;
      } else if (!taken[n]) {
        taken[n] = true;
        // (A spot nobody can get into any more: not this way.)
        if (go(c, n, [...way, n])) return true;
        taken[n] = false;
      }
    }
    return false;
  };
  return go(0, ends[0][0], [ends[0][0]]) ? ways : null;
}

async function yarn({ site, check, tab, shot }) {
  const p = await tab(PHONE);
  await p.goto(`${site}/games/yarn`);
  const look = () =>
    p.evaluate(`(()=>{const at=(e)=>{const [x,y]=e.getAttribute('transform').match(/[\\d.]+/g).map(Number);return Math.floor(y/20)*side+Math.floor(x/20)},side=Math.sqrt(${board}.querySelectorAll('[data-spot]').length),of=(w)=>[...${board}.querySelectorAll('['+w+']')].map(at);
      return {side,ends:of('data-ball').map((b,i)=>[b,of('data-cat')[i]]),spots:[...${board}.querySelectorAll('[data-spot]')].map(e=>(r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(e.getBoundingClientRect()))}})()`);
  check("five balls of yarn and five cats", await p.until(`${board}.querySelectorAll('[data-ball]').length===5&&${board}.querySelectorAll('[data-cat]').length===5`));
  let game = await look();
  let ways = untangle(game.side, game.ends);
  check("it can be untangled", !!ways, game.ends);

  await p.stroke(ways[0].slice(0, -1).map((i) => game.spots[i]));
  check("a thread that doesn't arrive isn't joined", await p.until(`${count("joined")}==='0 of 5'&&${count("empty")}==='${25 - 10 - ways[0].length + 2}'`), await p.evaluate(count("empty")));
  await p.click(act("undo"));
  check("undo", await p.until(`${count("empty")}==='15'`));
  // One finger leads the first thread, and another one touches the next ball.
  {
    const [mine, other] = [ways[0].map((i) => game.spots[i]), game.spots[ways[1][0]]];
    const touch = (type, ...at) => p.cdp("Input.dispatchTouchEvent", { type, touchPoints: at.map((s, id) => ({ x: s.x, y: s.y, id })) });
    await touch("touchStart", mine[0]);
    await touch("touchMove", mine[1]);
    await touch("touchStart", mine[1], other);
    for (const s of mine.slice(2)) await touch("touchMove", s, other);
    await touch("touchEnd");
    check("a second finger doesn't take the thread away", await p.until(`${count("joined")}==='1 of 5'`), await p.evaluate(count("joined")));
    await p.click(act("undo"));
    await p.until(`${count("empty")}==='15'`);
  }
  for (const way of ways.slice(0, 4)) await p.stroke(way.map((i) => game.spots[i]));
  check("four of them are joined", await p.until(`${count("joined")}==='4 of 5'`), await p.evaluate(count("joined")));
  await shot(p, "yarn");
  // The last one with a finger that is quicker than the board: only the corners.
  const last = ways[4];
  await p.stroke(last.filter((s, i) => i === 0 || i === last.length - 1 || last[i - 1] - s !== s - last[i + 1]).map((i) => game.spots[i]));
  check("all untangled", await p.until(`${ending}?.innerText.includes('all untangled')`), await p.evaluate(count("joined")));
  check("that counts", (await p.evaluate(kept("yarn:5"))) === 1);

  // A slow phone tells of several positions of the finger at once.
  await p.click(byText("another one"));
  check("there's another one", await p.until(`!${ending}&&${count("joined")}==='0 of 5'`));
  game = await look();
  await p.evaluate(`(()=>{const spots=${JSON.stringify(game.spots)},on=${board}.querySelector('svg');
    const tell=(type,at,all=[])=>on.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:1,isPrimary:true,button:type==='pointermove'?-1:0,buttons:type==='pointerup'?0:1,clientX:spots[at].x,clientY:spots[at].y,coalescedEvents:all.map(i=>new PointerEvent('pointermove',{pointerId:1,buttons:1,clientX:spots[i].x,clientY:spots[i].y}))}));
    for(const way of ${JSON.stringify(untangle(game.side, game.ends))}){tell('pointerdown',way[0]);tell('pointermove',way.at(-1),way.slice(1));tell('pointerup',way.at(-1))}})()`);
  check("no thread gets lost when positions come bundled", (await p.until(`${ending}?.innerText.includes('all untangled')`)) && (await p.evaluate(kept("yarn:5"))) === 2, await p.evaluate(count("joined")));

  // The next one with the keyboard.
  await p.click(byText("another one"));
  await p.until(`!${ending}&&${count("joined")}==='0 of 5'`);
  game = await look();
  ways = untangle(game.side, game.ends);
  const step = { [-game.side]: "ArrowUp", [game.side]: "ArrowDown", [-1]: "ArrowLeft", 1: "ArrowRight" };
  await p.key("ArrowDown"); // (the cursor appears, on the first ball)
  let cursor = game.ends[0][0];
  const walk = async (to) => {
    while (cursor !== to) {
      const [dx, dy] = [(to % game.side) - (cursor % game.side), Math.floor(to / game.side) - Math.floor(cursor / game.side)];
      const by = dx ? Math.sign(dx) : Math.sign(dy) * game.side;
      await p.key(step[by]);
      cursor += by;
    }
  };
  for (const way of ways) {
    await walk(way[0]);
    await p.key(" ");
    for (let i = 1; i < way.length; i++) await p.key(step[way[i] - way[i - 1]]);
    cursor = way.at(-1);
  }
  check("and one with the keyboard", (await p.until(`${ending}?.innerText.includes('all untangled')`)) && (await p.evaluate(kept("yarn:5"))) === 3, await p.evaluate(count("joined")));

  await p.click(byText("7 × 7", "button"));
  await p.until(`${board}.querySelectorAll('[data-ball]').length===7`);
  for (let i = 0; i < 7; i++) await p.click(byText("hint"));
  check("hints alone get there, too, but don't count", (await p.until(`${ending}?.innerText.includes('with 7 hints')`)) && (await p.evaluate(`${kept("yarn:7")}===undefined`)), await p.evaluate(count("joined")));
  check("no errors with yarn", !p.problems.length, p.problems.slice(0, 3));
}

/* ---- tea shop ---- */

const pour = (cups, a, b) => {
  const top = cups[a].at(-1);
  if (a === b || !top || cups[b].length === 4 || (cups[b] && cups[b].at(-1) !== top)) return null;
  const next = [...cups];
  while (next[a].at(-1) === top && next[b].length < 4) [next[a], next[b]] = [next[a].slice(0, -1), next[b] + top];
  return next;
};
const sorted = (cups) => cups.every((c) => !c || (c.length === 4 && new Set(c).size === 1));
function sort(cups, seen = new Set()) {
  if (sorted(cups)) return [];
  const name = [...cups].sort().join("|");
  if (seen.has(name)) return null;
  seen.add(name);
  for (let a = 0; a < cups.length; a++) {
    if (!cups[a] || (new Set(cups[a]).size === 1 && cups[a].length === 4)) continue;
    for (let b = 0; b < cups.length; b++) {
      const next = pour(cups, a, b);
      const way = next && sort(next, seen);
      if (way) return [[a, b], ...way];
    }
  }
  return null;
}

async function tea({ site, check, tab, shot }) {
  const p = await tab(PHONE);
  await p.goto(`${site}/games/tea`);
  const cups = () => p.evaluate(`[...${board}.querySelectorAll('[data-cup]')].map(e=>e.dataset.layers)`);
  const cup = (i) => `${board}.querySelector('[data-cup="${i}"]')`;
  check("the first level: three flavours, two empty cups", (await p.until(`${board}.querySelectorAll('[data-cup]').length===5`)) && (await cups()).join("").length === 12, await cups());
  const first = await cups();
  const way = sort(first);
  await p.click(cup(way[0][0]));
  await p.click(cup(way[0][1]));
  const second = pour(first, ...way[0]);
  check("a pour goes over", await eventually(async () => (await cups()).join("|") === second.join("|")), [first, second, await cups()]);
  await p.goto(`${site}/games/tea`);
  check("the shop waits until one comes back", await eventually(async () => (await cups()).join("|") === second.join("|")), await cups());
  await p.click(byText("+ cup"));
  check("one more cup from the cupboard, only once", (await p.until(`${board}.querySelectorAll('[data-cup]').length===6`)) && (await p.evaluate(`${byText("+ cup")}.disabled`)));
  await p.click(act("start over"));
  check("start over", await eventually(async () => (await cups()).join("|") === first.join("|")), await cups());
  for (const [a, b] of way) {
    await p.click(cup(a));
    await p.click(cup(b));
    if (a === way[Math.floor(way.length / 2)][0]) await shot(p, "tea");
  }
  check("everybody is served", await p.until(`${ending}?.innerText.includes('level 1, in ${way.length} pours')`), await cups());
  await p.click(byText("level 2 →"));
  check("the next level has more flavours", (await p.until(`${board}.querySelectorAll('[data-cup]').length===6&&!${ending}`)) && (await p.evaluate(kept("tea"))) === 1);

  // Only with hints and the keyboard.
  let n = 0;
  for (; n < 60 && !sorted(await cups()); n++) {
    await p.click(byText("hint"));
    const to = await p.evaluate(`[...${board}.querySelectorAll('[data-cup]')].findIndex(e=>e.querySelector('path[d^="M32-2"]'))`);
    await p.evaluate(`(${cup(to)}.focus(),0)`);
    await p.key("Enter");
  }
  check("hints lead to the end", sorted(await cups()) && (await p.until(`${ending}?.innerText.includes('level 2')`)), [n, await cups()]);
  check("no errors with tea", !p.problems.length, p.problems.slice(0, 3));
}

/* ---- sleeping cats ---- */

async function naps({ site, check, tab, shot }) {
  const p = await tab(PHONE);
  await p.goto(`${site}/games/naps`);
  const cushion = (i) => `${board}.querySelector('[data-cushion="${i}"]')`;
  const all = (state) => p.evaluate(`[...${board}.querySelectorAll('[data-state=${state}]')].map(e=>+e.dataset.cushion)`);
  await p.click(cushion(24));
  check("the first look opens some around it", await eventually(async () => (await all("open")).length >= 9), (await all("open")).length);
  const [shut] = await all("shut");
  const box = await p.evaluate(`(r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(${cushion(shut)}.getBoundingClientRect())`);
  await p.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [box] });
  await sleep(520);
  await p.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  check("a finger that rests on a cushion marks it", (await eventually(async () => (await all("marked")).join() === `${shut}`)) && (await p.evaluate(count("to find"))) === "6", await all("marked"));
  await p.click(cushion(shut));
  check("a marked one isn't looked under by accident", (await all("marked")).join() === `${shut}`);
  await p.click(byText("z z mark"));
  await p.click(cushion(shut));
  check("the mark goes again", await eventually(async () => !(await all("marked")).length));
  await p.click(byText("z z mark"));
  // Marked where nobody sleeps: a hint puts that right.
  const free = (await p.evaluate(`(()=>{const shut=new Set([...${board}.querySelectorAll('[data-state=shut]')].map(e=>+e.dataset.cushion)),side=7,near=(i)=>[-1,0,1].flatMap(y=>[-1,0,1].map(x=>[i%side+x,Math.floor(i/side)+y])).filter(([x,y])=>x>=0&&y>=0&&x<side&&y<side).map(([x,y])=>y*side+x).filter(j=>j!==i);
    return [...shut].filter(i=>!near(i).some(j=>!shut.has(j)))})()`)).slice(0, 12);
  await p.click(byText("z z mark"));
  for (const i of free) await p.click(cushion(i));
  await p.click(byText("z z mark"));
  const many = (await all("marked")).length;
  await p.click(byText("hint"));
  // (Seven cats can't be under all of those.)
  if (many > 7) check("a mark in the wrong place is taken away by a hint", (await p.until(`${board}.querySelector('.ring-3')?.dataset.state==='shut'`)) && (await all("marked")).length === many - 1, [many, await all("marked")]);
  await p.click(byText("z z mark"));
  for (const i of await all("marked")) await p.click(cushion(i));
  await p.click(byText("z z mark"));
  await shot(p, "naps");
  let n = 0;
  const [tip, hint] = [`${board}.querySelector('.ring-3')`, byText("hint")];
  for (; n < 45 && !(await p.evaluate(`${hint}.disabled`)); n++) {
    await p.click(hint);
    if (!(await p.until(`${tip}?.dataset.state==='shut'`))) break;
    const at = await p.evaluate(`+${tip}.dataset.cushion`);
    await p.click(cushion(at));
    await p.until(`${cushion(at)}.dataset.state!=='shut'`);
  }
  check("everything can be worked out, and nobody wakes up", (await p.until(`${ending}?.innerText.includes('nobody woke up')`)) && !(await all("awake")).length && (await p.evaluate(kept("naps:small"))) === 3, [n, await all("awake")]);

  const q = await tab({ width: 1280, height: 800 });
  await q.goto(`${site}/games/naps`);
  await q.click(byText("14 cats"));
  await q.until(`${board}.querySelectorAll('[data-cushion]').length===81`);
  await q.click(cushion(0));
  await q.until(`${board}.querySelectorAll('[data-state=open]').length>=4`);
  // Somebody who looks everywhere.
  for (let i = 0; i < 81 && (await q.evaluate(`${board}.querySelectorAll('[data-state=awake]').length`)) < 3; i++) {
    if (await q.evaluate(`${cushion(i)}.dataset.state==='shut'`)) await q.click(cushion(i));
  }
  check("three who wake up end it", await q.until(`${ending}?.innerText.includes('everybody is awake')`));
  await q.click(byText("once more"));
  await q.until(`!${ending}`);
  await q.evaluate(`(${cushion(0)}.focus(),0)`);
  await q.key("ArrowRight");
  await q.key("ArrowDown");
  await q.key("Enter");
  check("with the keyboard", await q.until(`${cushion(10)}.dataset.state==='open'&&document.activeElement===${cushion(10)}`));
  const [there] = await q.evaluate(`[...${board}.querySelectorAll('[data-state=shut]')].map(e=>+e.dataset.cushion)`);
  await q.evaluate(`(${cushion(there)}.focus(),0)`);
  await q.key("f");
  check("f marks", await q.until(`${cushion(there)}.dataset.state==='marked'`));
  check("no errors with the cushions", !p.problems.length && !q.problems.length, [...p.problems, ...q.problems].slice(0, 3));
}

/* ---- patchwork ---- */

const patch = (i) => `${board}.querySelector('[data-patch="${i}"]')`;
const sewn = `${board}.querySelectorAll('[data-square]').length`;
const quiltWith = (quilt, patches, points = 0) => `localStorage.setItem('mw_game_quilt',${JSON.stringify(JSON.stringify({ quilt, patches, points, streak: 0 }))}),0`;

async function quilt({ site, check, tab, shot }) {
  // The first row has room for one more, and so has the first column.
  const cells = Array.from({ length: 64 }, (_, i) => (i !== 0 && (i < 8 || i % 8 === 0) ? 1 + (i % 6) : 0));
  const middle = (e) => `(r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(${e}.getBoundingClientRect())`;
  const place = (x, y) => `(r=>({x:r.x+r.width*${(x + 0.5) / 8},y:r.y+r.height*${(y + 0.5) / 8}}))(${board}.querySelector('[data-quilt]').getBoundingClientRect())`;
  for (const [device, phone] of [[PHONE, true], [{ width: 1280, height: 800 }, false]]) {
    const who = phone ? "with a finger" : "with a mouse";
    const p = await tab(device);
    await p.goto(`${site}/games/quilt`);
    await p.until(`!!${patch(2)}?.querySelector('span')`);
    check(`${who}: an empty quilt and three patches`, (await p.evaluate(sewn)) === 0);
    await p.evaluate(quiltWith(cells, [{ shape: 0, fabric: 0 }, { shape: 9, fabric: 1 }, { shape: 0, fabric: 2 }], 50));
    await p.goto(`${site}/games/quilt`);
    check(`${who}: the quilt waited`, (await p.until(`${sewn}===14&&!!${patch(1)}?.querySelector('span')`)) && (await p.evaluate(count("points"))) === "50");
    const from = await p.evaluate(middle(patch(1)));
    // (Shape 9 is 2 × 2. Under a finger it flies above it.)
    const to = await p.evaluate(place(3.5, 3.5));
    const size = await p.evaluate(`${board}.querySelector('[data-quilt]').getBoundingClientRect().width/8`);
    if (phone) to.y += size * 1.9;
    const steps = [0.3, 0.6, 1].map((t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }));
    await p.stroke([from, ...steps]);
    check(`${who}: a patch is sewn on where it's dropped`, await p.until(`${sewn}===18&&[27,28,35,36].every(i=>${board}.querySelectorAll('[data-quilt]>span')[i].dataset.square==='2')`), await p.evaluate(`[...${board}.querySelectorAll('[data-quilt]>span')].map(e=>e.dataset.square??'.').join('')`));
    const back = await p.evaluate(middle(patch(0)));
    await p.stroke([back, { x: back.x + 9, y: back.y - 9 }, { x: back.x + 4, y: back.y + 6 }]);
    await sleep(80);
    check(`${who}: dropped beside it, it comes back`, (await p.evaluate(sewn)) === 18 && (await p.evaluate(`!!${patch(0)}`)));
    if (phone) await shot(p, "quilt");
    // Tap it, tap the place.
    await p.click(patch(0));
    await p.evaluate("(scrollTo(0,0),0)");
    const corner = await p.evaluate(place(0, 0));
    await p.stroke([corner, corner]);
    check(`${who}: a full row and a full column go together`, await p.until(`${sewn}===4&&${count("points")}==='${50 + 4 + 1 + 40}'`), [await p.evaluate(sewn), await p.evaluate(count("points"))]);
    if (phone) {
      await p.click(byText("↶ undo"));
      check("undo", await p.until(`${sewn}===18&&${count("points")}==='54'&&!!${patch(0)}`));
    } else {
      await p.key("3");
      await p.key("ArrowLeft");
      await p.key("ArrowUp");
      await p.key("Enter");
      check("with the keyboard, and then there are three new ones", await p.until(`${sewn}===5&&!!${patch(0)}&&!!${patch(1)}&&!!${patch(2)}`), await p.evaluate(sewn));
    }
    // Only one hole is left, and one patch that fits into it.
    const full = Array.from({ length: 64 }, (_, i) => ((i % 8) + Math.floor(i / 8)) % 2 && i !== 1 ? 1 : 0);
    await p.evaluate(quiltWith(full, [{ shape: 0, fabric: 0 }, { shape: 10, fabric: 1 }, { shape: 10, fabric: 1 }], 900));
    await p.goto(`${site}/games/quilt`);
    await p.until(`${sewn}===31&&!!${patch(0)}?.querySelector('span')`);
    await p.click(patch(0));
    await p.evaluate("(scrollTo(0,0),0)");
    const hole = await p.evaluate(place(1, 0));
    await p.stroke([hole, hole]);
    check(`${who}: it ends when nothing fits`, (await p.until(`${ending}?.innerText.includes('901 points')`)) && (await p.evaluate(kept("quilt"))) === 901, await p.evaluate(`${ending}?.innerText`));
    await p.click(byText("play again"));
    check(`${who}: and begins anew`, await p.until(`${sewn}===0&&!${ending}`));
    check(`${who}: no errors with the quilt`, !p.problems.length, p.problems.slice(0, 3));
  }
}

/* ---- music box ---- */

async function melody({ site, check, tab, shot }) {
  const p = await tab(PHONE);
  await p.goto(`${site}/games/melody`);
  await p.until(`!!${board}.querySelector('[data-singer]')`);
  await p.evaluate(`(()=>{window.sung=[];new MutationObserver((all)=>{for(const m of all)if(m.target.dataset.singing&&${board}.dataset.stage==='listen')sung.push(+m.target.dataset.singer)}).observe(${board},{subtree:true,attributes:true,attributeFilter:['data-singing']})})()`);
  await p.click(byText("start quietly"));
  const singer = (i) => `${board}.querySelector('[data-singer="${i}"]')`;
  const turn = () => p.until(`${board}.dataset.stage==='sing'`, 15000);
  for (const long of [2, 3, 4]) {
    await turn();
    const tune = await p.evaluate("sung.splice(0)");
    check(`a tune of ${long}`, tune.length === long && (await p.evaluate(count("notes"))) === `${long}`, tune);
    if (long === 3) await shot(p, "melody");
    for (const n of tune) await p.click(singer(n));
    await p.until(`${board}.dataset.stage!=='sing'`);
  }
  check("the best one is kept", (await p.evaluate(kept("melody"))) === 4);
  for (const left of [2, 1, 0]) {
    await turn();
    const [first] = await p.evaluate("sung.splice(0)");
    await p.click(singer((first + 1) % 5));
    check(`a wrong note: ${left} hearts left`, await p.until(`!!document.querySelector('[data-game] [aria-label="${left} of 3"]')`));
  }
  check("then it ends, with what was sung back", await p.until(`${ending}?.innerText.includes('you sang 4 notes back')`), await p.evaluate(`${ending}?.innerText`));
  check("quietly means quietly", (await p.evaluate("localStorage.getItem('mw_game_sound')")) !== "on");

  const q = await tab({ width: 1280, height: 800 });
  await q.goto(`${site}/games/melody`);
  await q.until(`!!${board}.querySelector('[data-singer]')`);
  await q.evaluate(`(()=>{window.sung=[];new MutationObserver((all)=>{for(const m of all)if(m.target.dataset.singing&&${board}.dataset.stage==='listen')sung.push(+m.target.dataset.singer)}).observe(${board},{subtree:true,attributes:true,attributeFilter:['data-singing']})})()`);
  await q.click(byText("start with sound"));
  check("with sound, the sounds are on", (await q.evaluate("localStorage.getItem('mw_game_sound')")) === "on");
  await q.until(`${board}.dataset.stage==='sing'`, 15000);
  for (const n of await q.evaluate("sung.splice(0)")) await q.key(`${n + 1}`);
  check("the keys 1 to 5 sing", await q.until(`${count("notes")}==='3'`, 15000));
  await q.key("/");
  check("it waits while something else is open", await q.until(`${board}.dataset.stage==='paused'`));
  check("no errors with the choir", !p.problems.length && !q.problems.length, [...p.problems, ...q.problems].slice(0, 3));
}

/* ---- long cat ---- */

/** Leads the cat to the fish, on the shortest way, by the arrow keys. */
const PILOT = `(()=>{const el=${board}.querySelector('canvas');new MutationObserver(()=>{const [h,f]=[+el.dataset.head,+el.dataset.fish],[dx,dy]=[f%13-h%13,Math.floor(f/13)-Math.floor(h/13)];
  const key=window.last_==='x'?(dy?(dy<0?'ArrowUp':'ArrowDown'):dx<0?'ArrowLeft':'ArrowRight'):(dx?(dx<0?'ArrowLeft':'ArrowRight'):dy<0?'ArrowUp':'ArrowDown');
  window.last_=/Up|Down/.test(key)?'y':'x';document.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}))}).observe(el,{attributes:true,attributeFilter:['data-head']})})()`;

async function longcat({ site, check, tab, shot }) {
  await breaks({ site, check, tab });
  const p = await tab({ width: 1280, height: 800 });
  await p.goto(`${site}/games/longcat`);
  await p.until(`${board}.dataset.stage==='before'`);
  await p.evaluate(PILOT);
  await p.key("ArrowUp");
  check("an arrow key starts it", await p.until(`${board}.dataset.stage==='playing'`));
  check("the cat finds fish and gets longer", await p.until(`+${count("points")}>=4&&+${count("as long as")}>=7`, 60000), await p.evaluate(count("points")));
  await shot(p, "longcat");
  await p.key(" ");
  check("space: a break", await p.until(`${board}.dataset.stage==='paused'`));
  const points = await p.evaluate(count("points"));
  await sleep(500);
  check("in which nothing happens", (await p.evaluate(count("points"))) === points);

  const q = await tab(PHONE);
  await q.goto(`${site}/games/longcat`);
  await q.click(byText("with a fence"));
  await q.until(`${board}.dataset.stage==='before'`);
  const b = await q.evaluate(`(r=>({x:r.x+r.width/2,y:r.y+r.height*.3}))(${board}.getBoundingClientRect())`);
  await q.stroke([b, { x: b.x, y: b.y - 12 }, { x: b.x, y: b.y - 30 }]);
  check("a stroke starts it as well, and there's a fence", await q.until(`${ending}?.innerText.includes('bonk')||${ending}?.innerText.includes('longest cat')`, 15000), await q.evaluate(`${board}.dataset.stage`));
  await q.click(byText("play again"));
  check("and once more", await q.until(`${board}.dataset.stage==='playing'`));
  check("no errors with the cat", !p.problems.length && !q.problems.length, [...p.problems, ...q.problems].slice(0, 3));
}

/** A break isn't the end of a round. */
async function breaks({ site, check, tab }) {
  const p = await tab({ width: 1280, height: 800 });
  await p.goto(`${site}/games`);
  await p.evaluate("(()=>{localStorage.setItem('mw_pet',JSON.stringify({name:'mochi',kind:'cat',fur:'honey',mark:'plain',likes:'fish',born:Date.now(),at:Date.now(),petals:40}))})()");
  await p.goto(`${site}/games/longcat`);
  await p.click(byText("▶ start"));
  await p.until(`${board}.dataset.stage==='playing'`);
  await p.key("p");
  await p.until(`${board}.dataset.stage==='paused'`);
  await sleep(500);
  check("a break brings no petals", await p.evaluate(`!!${ending}&&!document.querySelector('[data-petals]')&&JSON.parse(localStorage.getItem('mw_pet')).petals===40`));
  await p.evaluate("(()=>{for(let i=0;i<3;i++)document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'p',repeat:true,bubbles:true,cancelable:true}))})()");
  await sleep(100);
  check("a key that's held down doesn't go back and forth", await p.evaluate(`${board}.dataset.stage==='paused'`));
  await p.key("p");
  await p.until(`${board}.dataset.stage==='playing'`);
  await p.evaluate("(()=>{window.dispatchEvent(new CustomEvent('mw-music',{detail:null}))})()");
  check("the music player on top of it makes a break, too", await p.until(`${board}.dataset.stage==='paused'`));
  check("no errors with breaks", !p.problems.length, p.problems.slice(0, 3));
}
