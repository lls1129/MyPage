// The games: the overview, whether they fit, and the first six of them, played from the start to the end: with a mouse, a finger or
// the keyboard.

import { eventually, sleep } from "../support/patience.mjs";
import { byText } from "../support/browser.mjs";

const SLUGS = ["pairs", "tea", "moons", "yarn", "sweets", "longcat", "puzzle", "quilt", "stars", "naps", "melody", "starfall"];
const board = "document.querySelector('[data-board]')";
const count = (label) => `[...document.querySelectorAll('[data-game] .label')].find(e=>e.textContent===${JSON.stringify(label)})?.nextElementSibling.textContent`;
const ending = "document.querySelector('[data-ending]')";
const kept = (what) => `JSON.parse(localStorage.getItem('mw_games')??'{}')[${JSON.stringify(what)}]`;
const calm = (p) => p.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });

export default async function (ctx) {
  await ctx.together(overview, pairs, puzzle, moons, stars);
  await ctx.together(sweets, starfall, sounds);
  await ctx.together(sizes);
}

/** From a point to another one: a swipe on a phone, a drag with a mouse. */
async function drag(p, from, to) {
  await p.stroke([from, ...[0.3, 0.6, 1].map((t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }))]);
}

async function overview({ site, check, tab, shot }) {
  const p = await tab();
  await p.goto(`${site}/games`);
  const links = await p.evaluate("[...document.querySelectorAll('a[data-to]')].map(a=>a.dataset.to)");
  check("twelve games to choose from", links.join() === SLUGS.join(), links);
  check("nothing about results before one has played", !(await p.evaluate("document.querySelector('[data-best]')")));
  await p.evaluate(`localStorage.setItem('mw_games',${JSON.stringify(JSON.stringify({ moons: 640, "moons:level": 6, "pairs:8": 14, "pairs:6": 8, "stars:easy": 9, "yarn:5": 3, "yarn:6": 1, tea: 4, "naps:small": 2, "longcat:fence": 7, melody: 6, strange: "x" }))}),dispatchEvent(new Event('mw-games'))`);
  const best = await p.evaluate("Object.fromEntries([...document.querySelectorAll('[data-best]')].map(e=>[e.dataset.best,e.textContent]))");
  check("then the best ones are on the cards", best.moons === "★ 640 points, harvest moon" && best.pairs === "★ 8 pairs in 14 turns" && best.stars === "★ 9 of 10, the famous ones" && best.yarn === "★ 1 untangled, 6 × 6" && best.tea === "★ level 4 served" && best.naps === "★ 7 cats, 2 of 3 treats left" && best.longcat === "★ 7 points" && best.melody === "★ 6 notes" && Object.keys(best).length === 8, best);
  await shot(p, "overview");
  await p.click("document.querySelector('a[data-to=moons]')");
  check("a card opens its game", await p.until(`location.pathname==='/games/moons'&&!!${board}`));
  await p.click("document.querySelector('[data-game] a[aria-label=\"all games\"]')");
  check("and the arrow leads back", await p.until("location.pathname==='/games'&&!!document.querySelector('a[data-to]')"));

  await p.goto(`${site}/`);
  check("six of them are on the home page", (await p.evaluate("[...new Set([...document.querySelectorAll('main a[href^=\"/games/\"]')].map(a=>a.pathname))].length")) === 6);
  await p.key("/");
  await p.until("document.querySelector('[data-testid=command-palette] input')===document.activeElement");
  await p.type("sweet sw");
  await p.until("document.querySelector('[data-testid=command-palette]').innerText.includes('sweet swap')");
  await p.key("Enter");
  check("quick jump knows them", await p.until("location.pathname==='/games/sweets'"));
  await p.goto(`${site}/search?q=constellation`);
  check("and so does the search", await p.until("!!document.querySelector('main a[href=\"/games/stars\"]')"));
  const map = await (await fetch(`${site}/sitemap.xml`)).text();
  check("and the sitemap", SLUGS.every((s) => map.includes(`/games/${s}<`)));
  check("no errors around the games", !p.problems.length, p.problems.slice(0, 3));
}

async function pairs({ site, check, tab, shot }) {
  const p = await tab({ width: 390, height: 664, phone: true });
  await p.goto(`${site}/games/pairs`);
  const card = (i) => `${board}.querySelectorAll('[data-card]')[${i}]`;
  check("sixteen cards, face down", await p.until(`${board}.querySelectorAll('[data-card=down]').length===16&&${board}.getAttribute('aria-busy')==='false'`));
  check("and the page doesn't give away what is on them", !(await p.evaluate(`${board}.querySelector('img')`)));
  // (Written down the moment a card opens: on a busy computer it may be closed again when we look.)
  await p.evaluate(`(()=>{window.faces_={};new MutationObserver(()=>${board}.querySelectorAll('[data-card=up]').forEach((e)=>{const i=[...${board}.querySelectorAll('[data-card]')].indexOf(e),what=e.querySelector('img')?.src??e.getAttribute('aria-label').split(': ')[1]?.replace(', found','');if(what&&!(faces_[i]??=[]).includes(what))faces_[i].push(what)})).observe(${board},{subtree:true,childList:true,attributes:true})})()`);

  // Somebody with a perfect memory.
  const seen = new Map();
  const wrong = [];
  let turns = 0;
  const turn = async (i) => {
    await p.click(card(i));
    const faces = await eventually(() => p.evaluate(`window.faces_[${i}]`));
    if (faces?.length !== 1) wrong.push([i, faces]);
    seen.set(i, faces?.[0]);
    return faces?.[0];
  };
  const found = new Set();
  const partner = (what, not) => [...seen].find(([i, w]) => w === what && i !== not && !found.has(i))?.[0];
  for (let next = 0; found.size < 16 && turns < 40; turns++) {
    const known = [...seen].find(([i, w]) => !found.has(i) && partner(w, i) !== undefined);
    const first = known ? known[0] : next++;
    const what = await turn(first);
    const second = partner(what, first) ?? next++;
    if ((await turn(second)) === what) found.add(first).add(second);
    if (turns === 2) await shot(p, "pairs");
  }
  check("every card has one partner, and stays the same", found.size === 16 && !wrong.length && new Set(seen.values()).size === 8, wrong.slice(0, 3));
  check("the end says how many turns it took", await p.until(`${ending}?.innerText.includes('${turns} turns for 8 pairs')`), await p.evaluate(`${ending}?.innerText`));
  check("and it's kept as the best result", (await p.evaluate(kept("pairs:8"))) === turns, turns);

  await p.click(byText("12 pairs"));
  check("more pairs", await p.until(`${board}.querySelectorAll('[data-card=down]').length===24&&!${ending}`));
  await p.click(byText("with drawings"));
  await p.until(`${board}.getAttribute('aria-busy')==='false'`);
  await p.click(card(0));
  check("with drawings instead of photos", await p.until(`${card(0)}.querySelector('svg')&&!${card(0)}.querySelector('img')&&/^card 1: [a-z ]+$/.test(${card(0)}.getAttribute('aria-label'))`));

  // Two that don't match turn back by themselves.
  const name = (i) => p.evaluate(`${card(i)}.getAttribute('aria-label').split(': ')[1]`);
  const first = await name(0);
  await p.click(card(1));
  const second = await name(1);
  check("two different ones turn back by themselves", second === `${first}, found` || (await p.until(`${board}.querySelectorAll('[data-card=up]').length===0`)));
  check("no errors with the cards", !p.problems.length, p.problems.slice(0, 3));
}

/** The shortest way to put 3 × 3 pieces together, as arrow keys. */
function solve(start) {
  const goal = "012345678";
  const before = new Map([[start.join(""), null]]);
  const queue = [start.join("")];
  for (const now of queue) {
    if (now === goal) break;
    const gap = now.indexOf("8");
    for (const [key, from, fine] of [["ArrowLeft", gap + 1, gap % 3 < 2], ["ArrowRight", gap - 1, gap % 3 > 0], ["ArrowUp", gap + 3, gap < 6], ["ArrowDown", gap - 3, gap > 2]]) {
      if (!fine) continue;
      const s = [...now];
      [s[gap], s[from]] = [s[from], s[gap]];
      const next = s.join("");
      if (!before.has(next)) before.set(next, [now, key, from]), queue.push(next);
    }
  }
  const way = [];
  for (let s = goal; before.get(s); s = before.get(s)[0]) way.unshift(before.get(s).slice(1));
  return way;
}

async function puzzle({ site, check, tab, shot }) {
  const p = await tab();
  await p.goto(`${site}/games`);
  await p.evaluate("(()=>{localStorage.setItem('mw_pet',JSON.stringify({name:'mochi',kind:'cat',fur:'honey',mark:'plain',likes:'fish',born:Date.now(),at:Date.now(),petals:40}))})()");
  await p.goto(`${site}/games/puzzle`);
  check("the photo comes, cut up", await p.until(`${board}.getAttribute('aria-busy')==='false'&&${board}.querySelectorAll('[data-piece]').length===8`));
  const places = `(()=>{const at=Array(9).fill(8);for(const e of ${board}.querySelectorAll('[data-piece]')){const [x,y]=e.style.transform.match(/-?\\d+/g).map(Number);at[y/100*3+x/100]=+e.dataset.piece}return at})()`;
  await sleep(300);
  await shot(p, "puzzle");
  const start = await p.evaluate(places);
  check("eight different pieces and a gap, not in order", new Set(start).size === 9 && start.join("") !== "012345678", start);
  const way = solve(start);
  // The first ones with the mouse, one by dragging, the others with the keys.
  for (const [i, [key, from]] of way.entries()) {
    const piece = `${board}.querySelector('[data-piece="${(await p.evaluate(places))[from]}"]')`;
    if (i === 0) await p.click(piece);
    else if (i === 1) {
      const at = await p.box(piece);
      const [dx, dy] = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[key];
      await drag(p, at, { x: at.x + dx, y: at.y + dy });
      await sleep(100);
    } else await p.key(key);
  }
  check("put together, it says so, with the number of moves", await p.until(`${ending}?.innerText.includes('whole again')&&${ending}.innerText.includes('${way.length} moves')`), [way.length, await p.evaluate(`[${count("moves")},${places}.join()]`)]);
  check("and it's kept as the best one", (await p.evaluate(kept("puzzle:3"))) === way.length);
  check("the pet gets its petals here, too", await p.until(`${ending}.querySelector('[data-petals]')?.textContent==='3 ✿ for mochi'`), await p.evaluate(`${ending}.innerText`));
  await sleep(700);
  await shot(p, "puzzle-done");
  const photo = await p.evaluate(`${board}.dataset.photo`);
  check("the photo can be opened", (await p.evaluate(`${ending}.querySelector('a:not([data-petals])').getAttribute('href')`)) === photo && /^\/(photos\?photo=|astronomy\/photo\/)/.test(photo), photo);
  await p.click(byText("another one"));
  check("then there's another photo, mixed again", await p.until(`${board}.dataset.photo!==${JSON.stringify(photo)}&&!${ending}&&${count("moves")}==='0'`));
  await p.click(byText("4 × 4"));
  check("fifteen pieces for the patient", await p.until(`${board}.querySelectorAll('[data-piece]').length===15`));
  await p.click(byText("peek"));
  check("a peek at the whole photo", await p.until(`!!${board}.querySelector('button[aria-label="back to the pieces"]')`));
  await p.click(`${board}.querySelector('button[aria-label="back to the pieces"]')`);
  check("and back", await p.until(`!${board}.querySelector('button')`));
  check("no errors with the puzzle", !p.problems.length, p.problems.slice(0, 3));
}

async function moons({ site, check, tab, shot }) {
  const p = await tab({ width: 390, height: 664, phone: true });
  await p.goto(`${site}/games/moons`);
  const cells = `(()=>{const at=Array(16).fill(0);for(const e of ${board}.querySelectorAll('[data-moon]'))at[e.dataset.at]=+e.dataset.moon;return at.join()})()`;
  check("it starts with two moons", await p.until(`${board}.querySelectorAll('[data-moon]').length===2`));

  // A board where we know what has to happen.
  const place = async (rows, score = 0) => {
    const moons = rows.flat().flatMap((level, at) => (level ? [{ id: at + 1, level, at }] : []));
    await p.evaluate(`localStorage.setItem('mw_game_moons',${JSON.stringify(JSON.stringify({ moons, score, lastId: 99 }))})`);
    await p.goto(`${site}/games/moons`);
    return p.until(`${cells}==='${rows.flat().join()}'`);
  };
  check("a game goes on where it was left", await place([[4, 4, 0, 1], [0, 0, 0, 0], [0, 0, 0, 0], [2, 0, 0, 2]], 40));
  const at = await p.box(board);
  await drag(p, at, { x: at.x - 90, y: at.y + 10 });
  check("a swipe pushes them together", await p.until(`(a=>a[0]===5&&a[1]===1&&a[12]===3&&a.filter(Boolean).length===4)(${cells}.split(',').map(Number))`), await p.evaluate(cells));
  check("which gives points", (await p.evaluate(count("points"))) === String(40 + 32 + 8));
  check("the first full moon is celebrated", await p.until(`${board}.innerText.includes('full moon')`));
  await shot(p, "moons");
  await p.click(byText("undo"));
  check("one step back", await p.until(`${cells}==='4,4,0,1,0,0,0,0,0,0,0,0,2,0,0,2'&&${count("points")}==='40'`), await p.evaluate(cells));
  check("the page didn't scroll meanwhile", (await p.evaluate("scrollY")) < 200);

  // One push fills the last gap, and nothing equal lies side by side then.
  await place([[3, 4, 5, 6], [7, 8, 3, 4], [5, 6, 7, 8], [3, 4, 5, 0]], 5000);
  await p.key("ArrowRight");
  check("when nothing goes any more, it says so", await p.until(`${ending}?.innerText.includes('no more room')&&${ending}.innerText.includes('blue moon')`), await p.evaluate(`${ending}?.innerText??${cells}`));
  check("the best result is kept", (await p.evaluate(kept("moons"))) >= 5000 && (await p.evaluate(kept("moons:level"))) >= 8);
  await p.click(byText("play again"));
  check("and a new game begins", await p.until(`${board}.querySelectorAll('[data-moon]').length===2&&${count("points")}==='0'&&!${ending}`));
  await p.key("ArrowLeft", 4);
  check("no errors with the moons", !p.problems.length, p.problems.slice(0, 3));
}

async function stars({ site, check, tab, shot }) {
  const p = await tab();
  await p.goto(`${site}/games/stars`);
  await p.until(`!!${board}.dataset.shape`);
  const seen = [];
  const odd = [];
  for (let i = 1; i <= 10; i++) {
    const shape = await p.evaluate(`${board}.dataset.shape`);
    seen.push(shape);
    const names = await p.evaluate("[...document.querySelectorAll('[data-answer]')].map(b=>b.dataset.answer)");
    if (names.length !== 4 || !names.includes(shape)) odd.push([shape, names]);
    const right = i !== 3; // once it's wrong
    const n = names.findIndex((x) => (x === shape) === right);
    if (i % 2) await p.click(`document.querySelectorAll('[data-answer]')[${n}]`);
    else await p.key(String(n + 1));
    const said = `document.querySelector('[data-game] [role=status]').textContent`;
    if (!(await p.until(`${said}.startsWith(${JSON.stringify(right ? "yes!" : "it’s ")})`))) odd.push([shape, await p.evaluate(said)]);
    if (i === 3) await shot(p, "stars");
    // The button that leads on is ready for the enter key.
    if (!(await p.until("/next|and/.test(document.activeElement.textContent)"))) odd.push([shape, "no next"]);
    await p.key("Enter");
    await p.until(i < 10 ? `${count("shape")}==='${i + 1} of 10'` : `!!${ending}`);
    if (i < 10 && !(await p.evaluate(`document.activeElement.getAttribute('aria-label')?.startsWith('shape ${i + 1} of 10')`))) odd.push([shape, "the focus is lost"]);
  }
  check("ten different constellations, each with its name among four", !odd.length && new Set(seen).size === 10, odd.slice(0, 3));
  check("nine of ten were right", (await p.evaluate(`${ending}.innerText`)).includes("9 of 10") && (await p.evaluate(kept("stars:easy"))) === 9, await p.evaluate(`${ending}.innerText`));
  await p.click(byText("without lines"));
  check("without lines there are only stars", await p.until(`!${ending}&&${board}.querySelectorAll('circle').length>5&&!${board}.querySelector('polyline')`));
  await p.click("document.querySelector('[data-answer]')");
  check("the lines come with the answer", await p.until(`!!${board}.querySelector('polyline')`));
  check("no errors with the stars", !p.problems.length, p.problems.slice(0, 3));
}

const PLATE = `[...${board}.querySelectorAll('[data-sweet]')].sort((a,b)=>a.dataset.place-b.dataset.place).map(e=>e.dataset.kind).join('')`;
/** Neighbours that make three of a kind, or, with `not`, that don't. */
function swapOf(kinds, not = false) {
  const three = (k) => [...k].some((c, i) => (i % 7 < 5 && c === k[i + 1] && c === k[i + 2]) || (i < 35 && c === k[i + 7] && c === k[i + 14]));
  for (let i = 48; i >= 0; i--) {
    for (const j of [i - 1, i - 7]) {
      if (j < 0 || (j === i - 1 && i % 7 === 0)) continue;
      const k = [...kinds];
      [k[i], k[j]] = [k[j], k[i]];
      if (three(k) !== not) return [i, j];
    }
  }
  return null;
}

async function sweets({ site, check, tab, shot }) {
  const p = await tab({ width: 390, height: 664, phone: true });
  await calm(p);
  await p.goto(`${site}/games/sweets`);
  const quiet = `!${board}.dataset.busy&&${board}.querySelectorAll('[data-sweet]').length===49`;
  await p.until(quiet);
  await sleep(400);
  const middle = (place) => p.evaluate(`(r=>({x:r.x+r.width/2,y:r.y+r.height/2}))(${board}.querySelector('[data-place="${place}"]').getBoundingClientRect())`);
  const swap = async (from, to) => drag(p, await middle(from), await middle(to));

  const first = await p.evaluate(PLATE);
  await swap(...swapOf(first, true));
  await sleep(150);
  check("what doesn't make three goes back, and costs nothing", (await p.until(`${quiet}&&${PLATE}==='${first}'`)) && (await p.evaluate(count("turns"))) === "25");

  // By tapping one and then the other.
  const [a, b] = swapOf(first);
  await p.click(`${board}.querySelector('[data-place="${a}"]')`);
  await p.click(`${board}.querySelector('[data-place="${b}"]')`);
  check("three of a kind are eaten, and new ones fall down", (await p.until(`${count("turns")}==='24'&&${quiet}`)) && Number(await p.evaluate(count("points"))) >= 30);
  await shot(p, "sweets");
  const odd = [];
  let points = Number(await p.evaluate(count("points")));
  for (let left = 23; left >= 0; left--) {
    const now = await p.evaluate(PLATE);
    if (!/^[0-5]{49}$/.test(now)) odd.push(now);
    const move = swapOf(now);
    if (!move) {
      odd.push(`nothing to swap: ${now}`);
      break;
    }
    await swap(...move);
    if (!(await p.until(`${count("turns")}==='${left}'&&${quiet}`))) odd.push([left, move, now]);
    const next = Number(await p.evaluate(count("points")));
    if (next < points + 30) odd.push([left, points, next]);
    points = next;
  }
  check("25 turns, each with points, and always something to swap", !odd.length, odd.slice(0, 3));
  check("the end counts them", await p.until(`${ending}?.innerText.includes('${points} points')`), [points, await p.evaluate(`${ending}?.innerText`)]);
  check("and keeps the best", (await p.evaluate(kept("sweets"))) === points);
  await p.click(byText("play again"));
  check("then the plate is full again", await p.until(`${count("turns")}==='25'&&${count("points")}==='0'&&!${ending}&&${quiet}`));

  // The same with keys: walk there, pick it up, push it over. (The button
  // that was pressed last doesn't get the space.)
  await p.click(byText("new game"));
  await p.until(quiet);
  const fresh = await p.evaluate(PLATE);
  const [to, from] = swapOf(fresh);
  await p.key("ArrowRight"); // the middle one
  for (let i = Math.floor(from / 7); i < 3; i++) await p.key("ArrowUp");
  for (let i = 3; i < Math.floor(from / 7); i++) await p.key("ArrowDown");
  for (let i = from % 7; i < 3; i++) await p.key("ArrowLeft");
  for (let i = 3; i < from % 7; i++) await p.key("ArrowRight");
  await p.key(" ");
  await p.key(to - from === 1 ? "ArrowRight" : "ArrowDown");
  check("it can be played with the keyboard", await p.until(`${count("turns")}==='24'&&${quiet}`), [fresh, from, to]);
  check("no errors with the sweets", !p.problems.length, p.problems.slice(0, 3));
}

async function starfall({ site, check, tab, shot }) {
  const p = await tab();
  await p.goto(`${site}/games/starfall`);
  const stage = `${board}.dataset.stage`;
  // Without luck: only stars, and all of them fall in the same place.
  await p.evaluate("(Math.random=()=>.4,0)");
  await p.click(byText("start", "[data-board] button"));
  await p.until(`${stage}==='playing'`);
  await sleep(700);
  await p.key(" ");
  check("space makes a break", await p.until(`${stage}==='paused'&&${ending}.innerText.includes('a little break')`));
  await p.click(byText("go on", "[data-ending] button"));
  await p.until(`${stage}==='playing'`);
  // The cat runs to the mouse. (Its fur is the only thing of that colour down there.)
  const cat = `(()=>{const c=${board}.querySelector('canvas'),w=c.width,y=Math.round(c.height*(432/500)),d=c.getContext('2d').getImageData(0,y,w,1).data;let s=0,n=0;for(let x=0;x<w;x++)if(d[x*4]>240&&d[x*4+1]>185&&d[x*4+1]<210&&d[x*4+2]<130&&d[x*4+3]>250)s+=x,n++;return n?s/n/w:null})()`;
  const box = await p.evaluate(`(r=>({x:r.x,y:r.y,w:r.width,h:r.height}))(${board}.getBoundingClientRect())`);
  const at = [];
  for (const part of [0.2, 0.8]) {
    await p.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x + box.w * part, y: box.y + box.h * 0.6 });
    at.push(await eventually(async () => ((v) => v !== null && Math.abs(v - part) < 0.04 && v)(await p.evaluate(cat)), 4000));
  }
  check("the cat goes where the mouse is", at.every(Boolean), [at, await p.evaluate(cat)]);
  await p.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37 });
  check("and where the keys send it", await eventually(async () => (await p.evaluate(cat)) < 0.15, 5000), await p.evaluate(cat));
  await p.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37 });
  await shot(p, "starfall");
  await p.key("/");
  check("quick jump on top of it: a break as well", await p.until(`!!document.querySelector('[data-testid=command-palette]')&&${stage}==='paused'`));
  await sleep(900);
  check("and the game doesn't take the keyboard away from it", await p.evaluate("document.querySelector('[data-testid=command-palette] input')===document.activeElement"), await p.evaluate("document.activeElement.outerHTML.slice(0,120)"));
  await p.key("Escape");
  await p.until("!document.querySelector('[data-testid=command-palette]')");

  // The rest of the night five times as fast: first below the stars, then where it rains.
  await p.evaluate("(()=>{const [frame,now]=[requestAnimationFrame.bind(window),performance.now.bind(performance)];performance.now=()=>now()*5;window.requestAnimationFrame=(f)=>frame((t)=>f(t*5))})()");
  await p.click(byText("go on", "[data-ending] button"));
  await p.until(`${stage}==='playing'`);
  const goTo = (x) => p.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x + (box.w * x) / 400, y: box.y + box.h * 0.6 });
  await goTo(24 + 352 * 0.4);
  check("stars fall into the basket", await p.until(`parseInt(${count("points")})>=3`), await p.evaluate(count("points")));
  await p.evaluate("(Math.random=()=>.1,0)");
  await goTo(24 + 352 * 0.1);
  check("rain ends it after three hearts", await eventually(() => p.evaluate(`${stage}==='over'`), 40000), await p.evaluate(`[${stage},${count("points")}]`));
  const points = Number((await p.evaluate(count("points"))).split("×")[0]);
  check("the stars that were caught are counted and kept", points > 0 && (await p.evaluate(`${ending}.innerText.includes('${points} points')`)) && (await p.evaluate(kept("starfall"))) === points, [points, await p.evaluate(`${ending}.innerText`)]);
  await p.click(byText("play again"));
  check("and it can start again", await p.until(`${stage}==='playing'`));
  check("no errors under the stars", !p.problems.length, p.problems.slice(0, 3));
}

async function sounds({ site, check, tab }) {
  const p = await tab({ width: 390, height: 664, phone: true });
  const count = "(()=>{const make=AudioContext.prototype.createOscillator;window.notes_=0;AudioContext.prototype.createOscillator=function(){notes_++;return make.call(this)}})()";
  const button = "document.querySelector('[data-game] button[aria-label=sounds]')";
  const open = async () => {
    await p.goto(`${site}/games/pairs`);
    await p.evaluate(count);
    await p.until(`${board}.getAttribute('aria-busy')==='false'`);
  };
  const turn = (i) => p.click(`${board}.querySelectorAll('[data-card]')[${i}]`);
  await open();
  await turn(0);
  check("quiet until one asks for sounds", (await p.evaluate("notes_")) === 0 && (await p.evaluate(`${button}.getAttribute('aria-pressed')`)) === "false");
  await p.click(button);
  check("then there's one at once", await p.until(`notes_>0&&${button}.getAttribute('aria-pressed')==='true'`));
  await open();
  // The first touch wakes it up, the next one is heard for sure.
  await turn(0);
  await turn(1);
  check("it's remembered", await p.until(`notes_>0&&${button}.getAttribute('aria-pressed')==='true'`));
  await p.click(button);
  await p.evaluate("(notes_=0)");
  await turn(2);
  check("and quiet again", (await p.evaluate("notes_")) === 0 && !p.problems.length, p.problems.slice(0, 2));
}

/** Without scrolling the whole board is on the screen. (Heights without the browser's own bars.) */
async function sizes({ site, check, tab }) {
  const SCREENS = [["a small old phone", 320, 454, true], ["a small phone", 375, 548, true], ["a phone", 390, 664, true], ["a phone held sideways", 844, 340, true], ["a tablet", 768, 954, false], ["a tablet held sideways", 1024, 698, false], ["a laptop", 1280, 680, false]];
  await Promise.all(
    SCREENS.map(async ([name, width, height, phone]) => {
      const p = await tab({ width, height, phone });
      const wrong = [];
      for (const slug of SLUGS) {
        await p.goto(`${site}/games/${slug}`);
        const what = slug === "stars" ? "[...document.querySelectorAll('[data-board],[data-answer]')]" : `[${board}]`;
        await p.until(slug === "stars" ? "!!document.querySelector('[data-answer]')" : `!!${board}`);
        const seen = await p.evaluate(`({bottom:Math.max(...${what}.map(e=>e.getBoundingClientRect().bottom)),size:${board}.getBoundingClientRect().width,wide:document.documentElement.scrollWidth})`);
        // On the very small ones a little may be missing, but nothing gets too small to be used.
        const slack = height < 460 ? 140 : height < 600 && slug === "stars" ? 60 : 0;
        if (seen.bottom > height + slack || seen.wide > width || seen.size < 199) wrong.push([slug, seen]);
      }
      check(`${name}: every board fits, nothing sticks out`, !wrong.length && !p.problems.length, [...wrong, ...p.problems.slice(0, 2)]);
    })
  );
}
