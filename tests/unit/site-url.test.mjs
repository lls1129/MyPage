// After signing in: only places on this site.

import assert from "node:assert/strict";
import test from "node:test";
import { pathOnThisSite } from "../../lib/site-url.ts";

test("places on this site are kept", () => {
  assert.equal(pathOnThisSite("/admin/photos/upload?album=1#top"), "/admin/photos/upload?album=1#top");
  assert.equal(pathOnThisSite("/photos/album/caf%C3%A9"), "/photos/album/caf%C3%A9");
  assert.equal(pathOnThisSite(null), "/admin");
  assert.equal(pathOnThisSite(""), "/admin");
});

test("anything that leads elsewhere becomes the admin page", () => {
  for (const next of ["https://evil.example", "//evil.example", "/\\evil.example", "\\\\evil.example", "https:evil.example", " //evil.example", "/\t/evil.example", "javascript:alert(1)", "data:text/html,x", "http://", "http://here.evil.example/", "http://here//evil.example", "/.//evil.example", "/admin/..//evil.example"]) {
    const path = pathOnThisSite(next);
    assert.ok(path.startsWith("/") && !path.startsWith("//") && !path.includes("evil"), `${JSON.stringify(next)} → ${path}`);
  }
});
