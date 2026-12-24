import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BIO, linkAddress, readBio } from "../../lib/bio.ts";

test("typed addresses become links", () => {
  assert.equal(linkAddress("github.com/someone"), "https://github.com/someone");
  assert.equal(linkAddress(" https://letterboxd.com/x/ "), "https://letterboxd.com/x/");
  assert.equal(linkAddress("http://old.example/a?b=c"), "http://old.example/a?b=c");
  assert.equal(linkAddress("me@example.com"), "mailto:me@example.com");
  assert.equal(linkAddress("mailto:me@example.com"), "mailto:me@example.com");
  assert.equal(linkAddress("example.com:8080/x"), "https://example.com:8080/x");
  assert.equal(linkAddress(""), "");
});

test("anything else is refused", () => {
  for (const bad of ["javascript:alert(1)", "JaVaScript:alert(1)", "data:text/html,x", "just words", "github", "#", "file:///etc/passwd", "vbscript:x", "//"]) {
    assert.equal(linkAddress(bad), null, bad);
  }
});

test("nothing saved yet: the texts that came with the site, without dead links", () => {
  assert.equal(readBio(null), DEFAULT_BIO);
  assert.ok(DEFAULT_BIO.links.every((l) => l.href === ""));
});

test("whatever is stored, the page gets something it can show", () => {
  for (const odd of [42, "x", [], {}, { links: "no", facts: [null, 3, { label: 5 }], chips: [1, " a ", ""], text: 9, greeting: "  " }]) {
    const b = readBio(odd);
    assert.ok(b.greeting && Array.isArray(b.links) && Array.isArray(b.facts) && Array.isArray(b.chips) && typeof b.text === "string", JSON.stringify(odd));
  }
  const b = readBio({ links: [{ label: "x", href: "javascript:alert(1)" }, { label: "", href: "https://a.b" }], facts: [], chips: [], text: "", picture: "javascript:1" });
  assert.deepEqual(b.links, [{ label: "x", href: "" }]);
  assert.deepEqual([b.facts, b.chips, b.text, b.picture], [[], [], "", null]);
  // Saving what was read changes nothing.
  assert.deepEqual(readBio(readBio(b)), b);
});
