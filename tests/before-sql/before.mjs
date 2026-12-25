// A push goes live at once; the SQL that belongs to it may be run in Supabase
// some time later, by hand. In between the site has to work as well as it did
// before, and the SQL can arrive while people are using it. This suite runs
// only while there is SQL newer than LAST_RUN.
//
// When adding SQL, also check here what the new thing says and does while its
// table or column is missing (and that it starts working once it's there).

import { migrate } from "../support/database.mjs";
import { eventually, sleep } from "../support/patience.mjs";
import { PAGES } from "../site/pages.mjs";

/** The newest SQL file that has been run on the real site's database.
 *  Raise it when newer ones have been run there. */
export const LAST_RUN = 34;

const FOR_ADMIN = [
  "/photos", "/photos/album/workshop", "/astronomy", "/explore", "/meals", "/pets", "/blog", "/bio", "/admin",
  "/admin/photos/upload", "/admin/astrophotos/upload", "/admin/blog", "/admin/blog/edit", "/admin/bio", "/admin/deleted", "/admin/backup",
];

async function openAll({ site, tab, check }, when, as, pages) {
  const p = await tab({ as });
  for (const page of pages) {
    p.problems.length = 0;
    const ready = await p.goto(site + page);
    await sleep(100);
    check(`${when}: no errors on ${page}${as ? " for the admin" : ""}`, ready && !p.problems.length, ready ? p.problems.slice(0, 3) : "never became usable");
  }
}

/** 0035: a deleted pin can be brought back. */
async function deletePin({ site, tab, check, db }, when, undoable) {
  const id = (await db.query("insert into pins (body, type, position_x, position_y, position_z, note) values ('earth', 'diary', 0, 0.6, 0.8, 'Short stay') returning id")).rows[0].id;
  const p = await tab({ as: "admin", flat: true });
  await p.goto(`${site}/explore?pin=${id}`);
  await p.click("document.querySelector('[aria-label=\"delete pin\"]')");
  check(`${when}: deleting a pin says ${undoable ? "there is a way back" : "it's for good"}`, p.dialogs.at(-1)?.includes(undoable ? "bring it back" : "can't be undone"), p.dialogs);
  const row = async () => (await db.query("select * from pins where id = $1", [id])).rows[0];
  check(`${when}: and that's true`, await eventually(async () => { const r = await row(); return undoable ? r?.removed_at : !r; }), await row());
  const note = "!!document.querySelector('[data-testid=deleted-notice]')";
  check(`${when}: a note ${undoable ? "offers to undo it" : "isn't shown"}`, undoable ? await p.until(note) : (await sleep(500), !(await p.evaluate(note))));
}

export default async function (ctx) {
  const everything = (when, done) =>
    ctx.together(
      function visitors(c) { return openAll(c, when, null, [...PAGES, "/explore"]); },
      function admin(c) { return openAll(c, when, "admin", FOR_ADMIN); },
      function pins(c) { return deletePin(c, when, done); }
    );
  await everything("before the SQL", false);
  // Somebody pastes it into Supabase while the site is running.
  await migrate(ctx.db, { from: LAST_RUN + 1 });
  ctx.backend.reloadSchema();
  await everything("after the SQL", true);
}
