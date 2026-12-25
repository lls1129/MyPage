// The six ways to ask: what's drawn and what's written belong together.

import { eventually } from "../support/patience.mjs";

const card = (name) => `document.querySelector('[data-tool^=${JSON.stringify(name)}]')`;
const title = (name) => `${card(name)}.querySelector('h2').textContent`;
const text = (name) => `${card(name)}.innerText`;
/** The big button at the bottom. */
const draw = (name) => `[...${card(name)}.querySelectorAll('button')].at(-1)`;
const advanced = (name) => `${card(name)}.querySelector('button[aria-pressed]')`;
const HALVES = { 111: "heaven", 110: "lake", 101: "fire", 100: "thunder", "011": "wind", "010": "water", "001": "mountain", "000": "earth" };

export default async function (ctx) {
  await ctx.together(cards, blocks, stars, onPhones);
}

async function cards({ site, check, tab, shot }) {
  const p = await tab();
  await p.goto(`${site}/divination`);
  check("six cards", (await p.evaluate("document.querySelectorAll('[data-tool]').length")) === 6);
  check("each with a picture and a reading", await p.until("[...document.querySelectorAll('[data-tool]')].every(c=>c.querySelector('svg')&&c.querySelector('h2').textContent.length>2&&c.innerText.length>90)"));

  const seen = new Set([await p.evaluate(title("tarot"))]);
  let same = 0;
  for (let i = 0; i < 6; i++) {
    const before = await p.evaluate(title("tarot"));
    await p.click(draw("tarot"));
    const now = await p.evaluate(title("tarot"));
    if (now === before) same++;
    seen.add(now);
  }
  check("a new card is never the same as before", same === 0 && seen.size > 2, [...seen]);
  check("the picture shows the card that's described", (await p.evaluate(`${card("tarot")}.querySelector('svg').getAttribute('aria-label').toLowerCase().replace(', reversed','')`)) === (await p.evaluate(title("tarot"))));
  await p.click(advanced("tarot"));
  const three = await p.evaluate(`[...${card("tarot")}.querySelectorAll('svg')].map(s=>s.getAttribute('aria-label').toLowerCase())`);
  check("three different cards when asked for more", three.length === 3 && new Set(three.map((t) => t.replace(", reversed", ""))).size === 3, three);
  const told = (await p.evaluate(text("tarot"))).toLowerCase();
  check("all of them explained, also which are upside down", ["past:", "present:", "future:"].every((w) => told.includes(w)) && three.every((t) => told.includes(t)), three);

  // The hexagram that is named has to be the one that is drawn.
  const drawn = () => p.evaluate(`[...${card("i ching")}.querySelectorAll('svg')].map(s=>[...s.querySelectorAll('g')].map(g=>g.querySelectorAll('rect').length===1?1:0).join(''))`);
  const halves = (l) => `${HALVES[l.slice(3)]} over ${HALVES[l.slice(0, 3)]}`;
  const wrong = [];
  for (let i = 0; i < 5; i++) {
    const [first] = await drawn();
    if (!(await p.evaluate(text("i ching"))).includes(halves(first))) wrong.push(first);
    await p.click(draw("i ching"));
  }
  check("the hexagram's name fits its lines", !wrong.length, wrong);
  await p.click(advanced("i ching"));
  const moved = await eventually(async () => ((await drawn()).length === 2 ? await drawn() : (await p.click(draw("i ching")), null)));
  const lines = await p.evaluate(`${card("i ching")}.querySelector('strong').textContent.match(/\\d/g).map(Number)`);
  check("the lines that move are the ones that differ afterwards", !!moved && [...moved[0]].flatMap((c, i) => (c === moved[1][i] ? [] : [i + 1])).join() === lines.join(), [moved, lines]);

  await p.click(draw("bagua"));
  check("the wheel names what it points at", (await p.evaluate(`${card("bagua")}.querySelector('svg').getAttribute('aria-label')`)).includes(await p.evaluate(title("bagua"))));
  await p.click(draw("fortune"));
  const [stick, number] = await p.evaluate(`[${card("fortune")}.querySelector('[role=img]').getAttribute('aria-label').match(/\\d+/)[0], ${text("fortune")}.match(/stick no. (\\d+)/)[1]]`);
  check("the stick has the number that is read", stick === number, [stick, number]);
  await shot(p, "cards");
  check("no errors", !p.problems.length, p.problems.slice(0, 3));
}

async function blocks({ site, check, tab }) {
  const p = await tab();
  await p.goto(`${site}/divination`);
  check("the moon blocks wait for a question", (await p.evaluate(draw("moon") + ".textContent")).includes("toss the blocks"));
  const answers = { 1: "one flat, one round", 2: "both flat side up", 0: "both round side up" };
  const words = { 1: "yes", 2: "laughing", 0: "no" };
  const flats = `[...${card("moon")}.querySelectorAll('svg')].slice(0,2).filter(s=>s.getAttribute('aria-label')==='flat side up').length`;
  const wrong = [];
  for (let i = 0; i < 4; i++) {
    await p.click(draw("moon"));
    await p.until(`${text("moon")}.includes('side up')||${text("moon")}.includes('one flat, one round')&&!${text("moon")}.includes('hold')`);
    await p.until(`!${card("moon")}.querySelector('.blocks-fly')`);
    const [n, said] = [await p.evaluate(flats), await p.evaluate(text("moon"))];
    if (!said.includes(answers[n]) || !said.includes(`· ${words[n]}`)) wrong.push([n, said.slice(0, 120)]);
  }
  check("the answer is what lies there", !wrong.length, wrong);

  await p.click(advanced("moon"));
  for (let i = 1; i <= 3; i++) {
    check(`toss ${i} of 3`, await p.until(`${draw("moon")}.textContent.includes(${JSON.stringify(i === 1 ? "toss the blocks" : `toss ${i} of 3`)})`));
    await p.click(draw("moon"));
    await p.until(`${card("moon")}.querySelectorAll('ol li svg').length===${i * 2}`);
  }
  const each = await p.evaluate(`[...${card("moon")}.querySelectorAll('ol li')].map(l=>l.innerText.trim())`);
  const yes = each.filter((e) => e === "yes").length;
  const sum = await p.evaluate(text("moon"));
  check("three tosses are counted together", sum.includes(yes === 3 ? "three yeses" : yes ? `${yes} of three said yes` : "not one yes"), [each, sum.slice(-160)]);
  await p.click(draw("moon"));
  check("and then it starts again", await p.until(`${card("moon")}.querySelectorAll('ol li svg').length===2`));
}

async function stars({ site, check, tab }) {
  // Somebody in California who was born in Tokyo.
  const p = await tab({ timezone: "America/Los_Angeles" });
  const asked = [];
  await p.pretend("https://geocoding-api.open-meteo.com/v1/search", (url) => {
    asked.push(url.searchParams.get("name"));
    return url.searchParams.get("name") === "Tokyo" ? { results: [{ name: "Tokyo", country: "Japan", latitude: 35.6895, longitude: 139.6917, timezone: "Asia/Tokyo" }] } : {};
  });
  await p.goto(`${site}/divination`);
  const [day, time, place] = ["date", "time", "text"].map((t) => `${card("zodiac")}.querySelector('input[type=${t}]')`);
  await p.until(day);
  await p.choose(day, "1990-06-21");
  check("a birthday on the first day of a sign", await p.until(`${title("zodiac")}==='cancer'`), await p.evaluate(title("zodiac")));
  await p.click(advanced("zodiac"));
  const find = `[...${card("zodiac")}.querySelectorAll('button')].find(b=>b.textContent.includes('find it'))`;
  await p.click(find);
  check("it says what's missing", await p.until(`${text("zodiac")}.includes('this needs the time and the place')`));
  await p.choose(time, "12:00"); // (by Californian clocks it would be gemini)
  await p.fill(place, "Atlantis");
  await p.click(find);
  check("places nobody knows", await p.until(`${text("zodiac")}.includes('couldn’t find')||${text("zodiac")}.includes("couldn't find")`));
  await p.fill(place, "Tokyo");
  await p.click(find);
  check("the rising sign goes by the clocks of the birthplace", await p.until(`/libra\\s+was coming up in the east over tokyo, japan/i.test(${text("zodiac")})`), await p.evaluate(text("zodiac")));
  check("only the place is asked for elsewhere", asked.join() === "Atlantis,Tokyo", asked);

  await p.choose(`${card("zodiac")}.querySelectorAll('input[type=date]')[1]`, "1991-11-05");
  check("two people together", await p.until(`/cancer and scorpio/.test(${text("zodiac")})&&${text("zodiac")}.includes('shared element')`));
  await p.click(draw("zodiac"));
  check("another sign clears the birthday", await p.until(`${title("zodiac")}!=='cancer'&&${day}.value===''`));
  check("no errors with the stars", !p.problems.length, p.problems.slice(0, 3));
}

async function onPhones({ site, check, tab, shot }) {
  const p = await tab({ width: 360, height: 760, phone: true });
  await p.goto(`${site}/divination`);
  for (const name of ["tarot", "i ching", "bagua", "fortune", "moon", "zodiac"]) await p.click(advanced(name));
  await p.click(draw("moon"));
  await p.until(`${card("moon")}.querySelectorAll('ol li svg').length===2`);
  check("nothing sticks out on a phone", (await p.evaluate("document.documentElement.scrollWidth")) <= 360, await p.evaluate("[...document.querySelectorAll('[data-tool] *')].filter(e=>e.getBoundingClientRect().right>361).slice(0,3).map(e=>e.outerHTML.slice(0,120))"));
  await shot(p, "phone");
}
