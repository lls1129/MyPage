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
export const LAST_RUN = 38;

const FOR_ADMIN = [
  "/photos", "/photos/album/workshop", "/astronomy", "/explore", "/meals", "/pets", "/blog", "/bio", "/admin",
  "/admin/photos/upload", "/admin/astrophotos/upload", "/admin/blog", "/admin/blog/edit", "/admin/comments", "/admin/bio", "/admin/music", "/admin/deleted", "/admin/backup",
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

/** 0038: the sky full of wishes. */
async function wishes({ site, tab, check, db }, when, possible) {
  const v = await tab();
  await v.goto(`${site}/`);
  const strip = "!!document.querySelector('[data-testid=wish-strip]')";
  check(`${when}: the home page ${possible ? "has its sky" : "has no sky yet"}`, possible ? await v.until(strip) : (await sleep(500), !(await v.evaluate(strip))));
  await v.goto(`${site}/wishes`);
  const form = "!!document.querySelector('[data-testid=wish-form]')";
  if (!possible) {
    check(`${when}: visitors are asked to come back`, await v.until(`document.querySelector('main')?.textContent.includes('opens soon')&&!${form}`));
    const p = await tab({ as: "admin" });
    await p.goto(`${site}/wishes`);
    check(`${when}: the admin reads what's needed`, await p.until("document.querySelector('main')?.textContent.includes('0038_wishes.sql')"));
    return;
  }
  await v.fill("document.querySelector('[data-testid=wish-form] textarea')", "tea");
  await v.click("document.querySelector('[data-testid=wish-form] button[type=submit]')");
  check(`${when}: a wish arrives`, await eventually(async () => (await db.query("select body from wishes")).rows[0]?.body === "tea"));
}

export default async function (ctx) {
  const everything = (when, done) =>
    ctx.together(
      function visitors(c) { return openAll(c, when, null, [...PAGES, "/explore"]); },
      function admin(c) { return openAll(c, when, "admin", FOR_ADMIN); },
      function sky(c) { return wishes(c, when, done); }
    );
  await everything("before the SQL", false);
  // Somebody pastes it into Supabase while the site is running.
  await migrate(ctx.db, { from: LAST_RUN + 1 });
  ctx.backend.reloadSchema();
  await everything("after the SQL", true);
}
