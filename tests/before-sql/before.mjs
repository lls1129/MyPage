// A push goes live at once; the SQL that belongs to it may be run in Supabase
// some time later, by hand. In between the site has to work as well as it did
// before, and the SQL can arrive while people are using it. This suite runs
// only while there is SQL newer than LAST_RUN.
//
// When adding SQL, also check here what the new thing says and does while its
// table or column is missing (and that it starts working once it's there).

import { migrate } from "../support/database.mjs";
import { sleep } from "../support/patience.mjs";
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

export default async function (ctx) {
  const everything = (when) =>
    ctx.together(
      function visitors(c) { return openAll(c, when, null, [...PAGES, "/explore"]); },
      function admin(c) { return openAll(c, when, "admin", FOR_ADMIN); }
    );
  await everything("before the SQL");
  // Somebody pastes it into Supabase while the site is running.
  await migrate(ctx.db, { from: LAST_RUN + 1 });
  ctx.backend.reloadSchema();
  await everything("after the SQL");
}
