// Everything that changes the site, or shows what visitors may not see, has
// to check who is asking by itself. This reads the code, so a new page or
// action that forgets it is caught before anybody can use it.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(import.meta.dirname, "../..");
const code = ["app", "lib"]
  .flatMap((dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).map((f) => path.join(dir, f)))
  .filter((f) => /\.tsx?$/.test(f))
  .map((file) => ({ file, text: fs.readFileSync(path.join(ROOT, file), "utf8") }));

/** Open to everybody on purpose: signing in and out, reading public things,
 *  and what visitors may do under a post or wish for. */
const OPEN = ["leaveComment", "setLike", "makeWish", "signOut", "requestOtp", "verifyOtp", "getPinFeed", "getFavoritePhotos"];

test("every action that changes something checks for the admin first", () => {
  const actions = [];
  for (const { file, text } of code) {
    if (!/^\s*"use server"/.test(text)) {
      assert.ok(!text.includes('"use server"'), `${file}: put actions in a file of their own, so that this test sees them`);
      continue;
    }
    assert.ok(!/^export (const|let|default|\{)/m.test(text), `${file}: write actions as "export async function", so that this test sees them`);
    for (const part of text.split(/^export async function /m).slice(1)) {
      const name = /^\w+/.exec(part)[0];
      const body = part.slice(0, part.indexOf("\n}\n") + 1 || undefined);
      actions.push(name);
      if (OPEN.includes(name)) continue;
      const check = body.indexOf("await requireAdmin()");
      const use = body.search(/create(Admin)?Client\(/);
      assert.ok(check >= 0 && (use < 0 || check < use), `${file}: ${name}() doesn't check for the admin before it starts`);
    }
  }
  assert.ok(actions.length > 80, `only found ${actions.length} actions`);
  for (const name of OPEN) assert.ok(actions.includes(name), `${name} is gone; take it off the list`);
});

test("every admin page checks for the admin first", () => {
  const pages = code.filter(({ file }) => file.startsWith("app/admin/") && file.endsWith("/page.tsx"));
  assert.ok(pages.length >= 7, `only found ${pages.length} pages`);
  for (const { file, text } of pages) {
    const body = text.slice(text.indexOf("export default async function"));
    const first = /\n {2}(await [^\n]+|const [^\n]+|return[^\n]*)/.exec(body)?.[1];
    assert.equal(first, "await requireAdminPage();", `${file} starts with something else`);
  }
});
