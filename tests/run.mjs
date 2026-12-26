// Runs every automatic check:  npm test
//
//   --no-build     reuse the last test build (only when the site didn't change)
//   --only=photos  just the suites whose name contains "photos" (or several: photos,blog)
//   --list         show every check, and when it was done
//
// Nothing here can reach the real Supabase project: the site is built and run
// against a stand-in (tests/support) that lives in memory.

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { LAST_RUN } from "./before-sql/before.mjs";
import { createBackend } from "./support/backend.mjs";
import { launch, openTab } from "./support/browser.mjs";
import { addContent } from "./support/content.mjs";
import { createDatabase, migrationFiles } from "./support/database.mjs";
import { patience, suitesAtATime } from "./support/patience.mjs";
import { BACKEND, BACKEND_PORT, OUTPUT, ROOT, SITE_PORT, build, start } from "./support/site.mjs";

// (So that the site and the browser that were started are stopped as well.)
for (const signal of ["SIGINT", "SIGTERM", "SIGALRM"]) process.once(signal, () => process.exit(1));

const flag = (name) => process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
const only = flag("only") && (flag("only").split("=")[1] ?? "").split(",").filter(Boolean);
const started = Date.now();
const since = (t) => `${((Date.now() - t) / 1000).toFixed(1)} s`;
const here = (...parts) => path.join(import.meta.dirname, ...parts);
let failures = 0;
let suitesRun = 0;

fs.rmSync(OUTPUT, { recursive: true, force: true });
fs.mkdirSync(OUTPUT, { recursive: true });

async function unitTests() {
  const files = fs.readdirSync(here("unit")).filter((f) => f.endsWith(".test.mjs"));
  let log = "";
  const code = await new Promise((ok) => {
    const p = spawn(process.execPath, ["--no-warnings", "--import", here("support/site-modules.mjs"), "--test", ...files.map((f) => here("unit", f))], { cwd: ROOT });
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (log += d));
    p.on("exit", ok);
  });
  if (code !== 0) failures++;
  const n = /^(?:#|ℹ) pass (\d+)/m.exec(log)?.[1];
  console.log(code === 0 ? `logic tests: ${n} passed` : `logic tests FAILED\n${log}`);
}

/** A test may fail, but never hang. */
const inTime = (work, seconds = 90) =>
  new Promise((ok, no) => {
    const began = Date.now();
    const t = setInterval(() => {
      if (Date.now() - began > seconds * 1000 * patience()) no(new Error(`still busy after ${since(began)}`));
    }, 1000);
    work.then(ok, no).finally(() => clearInterval(t));
  });

/** What each suite gets to work with. */
function context(name, { site, backend, db, chrome }) {
  const results = [];
  const tabs = [];
  const pictures = [];
  const began = Date.now();
  const cookies = (who) => (who ? [{ name: "sb-127-auth-token", value: backend.sessionCookie(who), domain: "127.0.0.1", path: "/" }] : []);
  return {
    site: site.url,
    backend,
    db,
    results,
    tabs,
    pictures,
    /** Record one check. `detail` is shown only when it fails. */
    check(what, passed, detail) {
      results.push({ what, passed: !!passed, detail, at: since(began) });
      // Show what every tab looks like at this moment.
      const n = results.filter((r) => !r.passed).length;
      if (!passed && n <= 5) {
        pictures.push(...tabs.map((t, i) => t.screenshot(path.join(OUTPUT, `${name}-failed-${n}${tabs.length > 1 ? `-tab${i + 1}` : ""}.png`)).catch(() => {})));
      }
      return !!passed;
    },
    /** Run parts of a suite at the same time. One that breaks off doesn't
     *  take the others with it. */
    async together(...parts) {
      const self = this;
      await Promise.all(
        parts.map((part) =>
          inTime(part(self)).catch((e) => self.check(`“${part.name}” ran to the end`, false, e.stack?.split("\n").slice(0, 5).join("\n        ")))
        )
      );
    },
    /** A new private window; `as: "admin"` starts signed in. */
    async tab({ as, ...options } = {}) {
      const t = await openTab(chrome, { ...options, cookies: cookies(as) });
      tabs.push(t);
      return t;
    },
    /** Request headers of a signed-in person (or a stranger). */
    headers: (who) => (who ? { cookie: `sb-127-auth-token=${backend.sessionCookie(who)}` } : {}),
    shot: (tab, file) => tab.screenshot(path.join(OUTPUT, `${name}-${file}.png`)),
  };
}

async function runSuite({ name, run }, world) {
  const t = Date.now();
  const ctx = context(name, world);
  try {
    await inTime(run(ctx), 100);
  } catch (e) {
    ctx.check("ran to the end", false, e.stack?.split("\n").slice(0, 4).join("\n        "));
  }
  if (!ctx.results.length) ctx.check("checks something", false);
  const bad = ctx.results.filter((r) => !r.passed);
  await Promise.all(ctx.pictures);
  await Promise.all(ctx.tabs.map((t) => t.close()));
  failures += bad.length;
  console.log(`\n${name}: ${ctx.results.length - bad.length} passed${bad.length ? `, ${bad.length} FAILED` : ""} (${since(t)})`);
  for (const r of flag("list") ? ctx.results : bad) {
    const why = r.passed || r.detail === undefined ? "" : `\n        ${typeof r.detail === "string" ? r.detail : JSON.stringify(r.detail)}`;
    console.log(`  ${r.passed ? "ok  " : "FAIL"}  ${flag("list") ? `${r.at.padStart(7)}  ` : ""}${r.what}${why}`);
  }
}

/** Start a database, the site and a browser, and run a folder of suites. */
async function runGroup(folder, { upTo } = {}) {
  const suites = [];
  for (const f of fs.readdirSync(here(folder))) {
    if (!f.endsWith(".mjs") || (only && !only.some((part) => f.includes(part)))) continue;
    const { default: run, alone = false } = await import(here(folder, f));
    suites.push({ name: f.replace(".mjs", ""), run, alone, size: fs.statSync(here(folder, f)).size });
  }
  if (!suites.length) return;
  suitesRun += suites.length;

  const db = await createDatabase({ upTo });
  const backend = createBackend(db);
  await backend.listen(BACKEND_PORT);
  await addContent(db, backend, BACKEND);
  const [site, chrome] = await Promise.all([start(SITE_PORT), launch()]);

  // All at once would overload the computer, and then things take so long
  // that tests fail for no reason. The biggest suites go first.
  const world = { site, backend, db, chrome };
  const queue = suites.filter((s) => !s.alone).sort((a, b) => b.size - a.size);
  await Promise.all(
    Array.from({ length: atATime }, async () => {
      for (let next; (next = queue.shift()); ) await runSuite(next, world);
    })
  );
  // `export const alone = true`: a suite that looks at everything there is,
  // so nothing may change meanwhile.
  for (const s of suites.filter((s) => s.alone)) await runSuite(s, world);

  const outside = fs.readFileSync(site.logFile, "utf8").match(/\[tests\].*/g) ?? [];
  const unanswered = backend.problems.map((p) => `the stand-in backend couldn't answer: ${p}`);
  for (const problem of new Set([...unanswered, ...outside])) {
    failures++;
    console.log(`\n${problem}`);
  }
  await Promise.all([chrome.close(), site.stop()]);
  await backend.close();
}

const t0 = Date.now();
const atATime = suitesAtATime(); // looked up before the build keeps the computer busy
await Promise.all([
  only ? null : unitTests(),
  flag("no-build") ? null : build().then(() => console.log(`site builds (${since(t0)})`)),
]);
await runGroup("site");
if (migrationFiles().some((f) => Number(f.slice(0, 4)) > LAST_RUN)) await runGroup("before-sql", { upTo: LAST_RUN });

// A typo in --only must not look like success.
if (!suitesRun) {
  failures++;
  console.log("\nno suite was run: is the name after --only right?");
}

console.log(failures ? `\n${failures} FAILED — pictures of the failures are in tests/output` : `\neverything passed (${since(started)})`);
process.exit(failures ? 1 : 0);
