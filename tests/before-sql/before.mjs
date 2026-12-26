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
export const LAST_RUN = 37;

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

/** 0037: comments, hearts and a set time for posts. */
async function blogExtras({ site, tab, check, db }, when, possible) {
  const slug = possible ? "with-the-sql" : "without-the-sql";
  const p = await tab({ as: "admin" });
  const save = async () => {
    await p.click("[...document.querySelectorAll('[data-bar] button')].find(b=>/^(publish|save changes)/.test(b.textContent.trim()))");
    return p.until("/published ✿|saved ✿|goes online/.test([...document.querySelectorAll('[data-bar] [role=status]')].map(e=>e.textContent).join())");
  };
  await p.goto(`${site}/admin/blog/edit`);
  await p.fill("document.querySelector('input[aria-label=title]')", slug.replaceAll("-", " "));
  await p.fill("document.querySelector('textarea[aria-label=text]')", "Some words.");
  const field = "[...document.querySelectorAll('label')].some(l=>l.textContent.startsWith('goes online'))";
  check(`${when}: the editor ${possible ? "offers" : "doesn't offer"} a set time`, (await p.evaluate(field)) === possible);
  check(`${when}: a post can be published`, await save(), await p.evaluate("document.querySelector('[data-bar]').textContent"));
  const v = await tab();
  await v.goto(`${site}/blog/${slug}`);
  check(`${when}: visitors can read it`, await v.until("document.querySelector('#post-body')?.textContent.includes('Some words.')"));
  const parts = "['[data-testid=like]','[data-testid=comment-form]'].filter(s=>document.querySelector(s)).length";
  check(`${when}: ${possible ? "with" : "without"} hearts and comments`, possible ? await v.until(`${parts}===2`) : (await sleep(500), (await v.evaluate(parts)) === 0));
  await p.goto(`${site}/admin/comments`);
  check(`${when}: the comments page ${possible ? "is ready" : "says what it still needs"}`, (await p.evaluate("document.body.textContent.includes('0037_blog_extras.sql')")) === !possible);
  if (!possible) return;
  // A post from before the SQL gets both as well.
  await v.goto(`${site}/blog/without-the-sql`);
  await v.click("document.querySelector('[data-testid=like]')");
  check(`${when}: older posts get their hearts too`, await eventually(async () => (await db.query("select likes from blog_posts where slug = 'without-the-sql'")).rows[0]?.likes === 1));
}

export default async function (ctx) {
  const everything = (when, done) =>
    ctx.together(
      function visitors(c) { return openAll(c, when, null, [...PAGES, "/explore"]); },
      function admin(c) { return openAll(c, when, "admin", FOR_ADMIN); },
      function posts(c) { return blogExtras(c, when, done); }
    );
  await everything("before the SQL", false);
  // Somebody pastes it into Supabase while the site is running.
  await migrate(ctx.db, { from: LAST_RUN + 1 });
  ctx.backend.reloadSchema();
  await everything("after the SQL", true);
}
