// Things that change what everybody sees on the globe: the settings for the
// cards on it, and deleting all pins at once. So nothing else runs meanwhile.

import { byText } from "../support/browser.mjs";
import { ids } from "../support/content.mjs";
import { eventually } from "../support/patience.mjs";

export const alone = true;

export default async function ({ site, tab, check, db, shot }) {
  for (const [key, value] of [["explore_pin_mode", "popup"], ["explore_pin_display", "card"], ["explore_card_photo", "always"]]) {
    await db.query("insert into app_settings (key, value) values ($1, to_jsonb($2::text)) on conflict (key) do update set value = excluded.value", [key, value]);
  }
  await db.query("delete from pins where body = 'moon'");
  // The first picture is hidden, the second an astrophoto.
  const pins = [
    ["Bright rays", [ids.photo(15), ids.astro(2), ids.photo(9)]],
    ["Old lava", []],
  ].map(([note, photos], i) => db.query("insert into pins (body, type, position_x, position_y, position_z, note, photo_ids) values ('moon', 'diary', $1, $2, 0.1, $3, $4) returning id", [0.9 - i * 0.3, i * 0.6, note, photos]).then((r) => r.rows[0].id));
  const [rays] = await Promise.all(pins);
  const live = async () => (await db.query("select count(*)::int as n from pins where body = 'moon' and removed_at is null")).rows[0].n;

  const p = await tab({ as: "admin" });
  await p.goto(`${site}/explore?pin=${rays}`);
  const cover = "document.querySelector('button[title=\"Bright rays\"] img')?.src";
  check("the card on the globe shows the first picture that visitors can see", await p.until(`${cover}?.includes('astro-2')`, 20000), await p.evaluate(cover));
  check("in the popup, too, a pin can be moved", await p.until("!!document.querySelector('canvas')?.parentElement.parentElement.querySelector('[aria-label=\"move pin\"]')||!!document.querySelector('[aria-label=\"move pin\"]')"));
  await p.click("document.querySelector('[aria-label=\"move pin\"]')");
  check("then the popup and the cards make room", await p.until(`!document.querySelector('[aria-label="move pin"]')&&!${cover}&&!!${byText("tap the new spot", "p")}`));
  await p.click(byText("cancel", "button"));
  check("and come back afterwards", await p.until(`!!document.querySelector('[aria-label="move pin"]')&&!!${cover}`));
  await shot(p, "popup");

  await p.click(byText("clear pins on moon", "button"));
  check("clearing all pins says how many, and that there is a way back", /ALL 2 pins on the moon.*bring it back/.test(p.dialogs.at(-1)), p.dialogs);
  check("then they are gone", await eventually(async () => (await live()) === 0));
  check("the note counts them", await p.until("document.querySelector('[data-testid=deleted-notice]')?.innerText.includes('2 pins deleted')"));
  await p.click(byText("undo", "[data-testid=deleted-notice] button"));
  check("and brings all of them back", await eventually(async () => (await live()) === 2));
  check("the globe shows them again", await p.until(`!!${byText("moon 2", "button")}||/moon\\s*2/.test(document.querySelector('main').innerText)`));
  check("no errors while clearing", !p.problems.length, p.problems.slice(0, 3));
}
