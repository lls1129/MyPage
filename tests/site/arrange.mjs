// The order of the albums: dragged by the admin, the same for everyone.

export default async function ({ site, tab, check, db }) {
  const p = await tab({ as: "admin", width: 1280, height: 900 });
  const visitor = await tab();
  const NAMES = `[...document.querySelectorAll('a[href^="/photos/album/"]')].map(a=>decodeURIComponent(a.getAttribute('href').split('/').pop()))`;
  const TILES = `[...document.querySelectorAll('[data-testid=arrange] ol button')]`;
  const order = () => p.evaluate(`${TILES}.map(b=>b.getAttribute('aria-label').split(',')[0])`);
  const button = (name) => `[...document.querySelectorAll('button')].find(b=>b.textContent.includes('${name}'))`;
  const stored = async () => (await db.query("select value from app_settings where key = 'photos_album_order'")).rows[0]?.value;

  try {
    await p.goto(site + "/photos");
    const byName = await p.evaluate(NAMES);
    await p.click(button("arrange"));
    await p.until(`${TILES}.length`);
    const names = await order();
    check("the albums become tiles, by name at first", names.length === byName.length && names.join() === [...names].sort((a, b) => a.localeCompare(b)).join(), names.join(", "));

    // With the mouse: the first one to the third place.
    const [from, to] = await p.evaluate(`[0,2].map(i=>{const r=${TILES}[i].getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})`);
    await p.mouse("mousePressed", ...from);
    for (let i = 1; i <= 8; i++) await p.mouse("mouseMoved", from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8);
    await p.until(`!${TILES}.some(b=>b.parentElement.getAnimations().length)`);
    await p.mouse("mouseMoved", to[0] + 3, to[1]);
    await p.mouse("mouseReleased", to[0] + 3, to[1]);
    await p.until(`${TILES}[2].getAttribute('aria-label').startsWith(${JSON.stringify(names[0])})`, 4000).catch(() => {});
    const dragged = await order();
    check("a tile can be dragged to another place", dragged[2] === names[0] && dragged.length === names.length, dragged.join(", "));

    // With the keys: the last one to the front, and it keeps the focus.
    await p.evaluate(`${TILES}.at(-1).focus()`);
    await p.key("Home");
    await p.until(`${TILES}[0].getAttribute('aria-label').startsWith(${JSON.stringify(names.at(-1))})`, 4000).catch(() => {});
    const keyed = await order();
    check("or moved with the keys, keeping the focus", keyed[0] === names.at(-1) && (await p.evaluate(`document.activeElement===${TILES}[0]`)), keyed.join(", "));
    check("nothing is stored before “save”", (await stored()) === undefined);

    await p.click(button("save this order"));
    await p.until(`!document.querySelector('[data-testid=arrange]')`);
    await p.until(`document.querySelector('a[href^="/photos/album/"]')?.textContent.includes(${JSON.stringify(keyed[0])})`, 5000).catch(() => {});
    const cards = await p.evaluate(`[...document.querySelectorAll('a[href^="/photos/album/"]')].map(a=>a.textContent)`);
    check("the page shows the new order", cards.length === keyed.length && cards.every((text, i) => text.includes(keyed[i])), cards.join(" | "));
    check("it is stored as a list of ids", (await stored())?.length === keyed.length);

    await visitor.goto(site + "/photos");
    const seen = await visitor.evaluate(`[...document.querySelectorAll('a[href^="/photos/album/"]')].map(a=>a.textContent)`);
    const expected = keyed.filter((name) => seen.some((text) => text.includes(name)));
    check("visitors see the same order", seen.length > 2 && seen.every((text, i) => text.includes(expected[i])), seen.join(" | "));
    check("and can't change it", !(await visitor.evaluate(`!!${button("arrange")}`)));

    await p.click(button("arrange"));
    await p.until(`${TILES}.length`);
    await p.click(button("back to a–z"));
    await p.click(button("save this order"));
    await p.until(`!document.querySelector('[data-testid=arrange]')`);
    check("back to a–z leaves the order open for new albums", (await stored())?.length === 0);
  } finally {
    await db.query("delete from app_settings where key = 'photos_album_order'");
  }
}
