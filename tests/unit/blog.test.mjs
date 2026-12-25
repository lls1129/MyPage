import test from "node:test";
import assert from "node:assert/strict";
import { byDate, excerptOf, isAutoSlug, parseTags, picturesIn, readMinutes, slugForTitle } from "../../lib/blog.ts";
import { insertBlock, link, pictureMark, prefixLines, wrap } from "../../lib/markdown-edit.ts";
import { slugify } from "../../lib/slug.ts";

test("addresses come from titles", () => {
  assert.equal(slugify("On staying soft, in a Sharp year!"), "on-staying-soft-in-a-sharp-year");
  assert.equal(slugify("Café à Paris"), "cafe-a-paris");
  assert.equal(slugForTitle("夜空", "2026-12-24"), "note-2026-12-24");
  assert.ok(slugify("x".repeat(200)).length <= 60);
});

test("an address made from the title is told apart from a typed one", () => {
  assert.ok(isAutoSlug("night-sky", "Night sky"));
  assert.ok(isAutoSlug("night-sky-2", "Night sky"));
  assert.ok(isAutoSlug("top-10", "Top 10"));
  assert.ok(isAutoSlug("note-2026-12-24", ""));
  assert.ok(isAutoSlug("note-2026-12-24-3", "夜空"));
  assert.ok(!isAutoSlug("my-own", "Night sky"));
  assert.ok(!isAutoSlug("my-own", ""));
});

test("tags", () => {
  assert.deepEqual(parseTags(" Soft, night sky ,soft,, 星空、旅行 "), ["soft", "night sky", "星空", "旅行"]);
  assert.deepEqual(parseTags(""), []);
});

test("the summary is the first real paragraph, as a reader sees it", () => {
  const body = "## Hello\n\n![](https://x/y.jpg#10x20)\n\n- a list\n\nThis is **the** first [paragraph](https://a.b/c), with _style_.\n\nSecond.";
  assert.equal(excerptOf(body), "This is the first paragraph, with style.");
  const long = excerptOf("word ".repeat(100));
  assert.ok(long.length <= 181 && long.endsWith("word…"));
  assert.equal(excerptOf("---\n\n## only a heading"), "");
  assert.equal(excerptOf("今天的天空很清楚。"), "今天的天空很清楚。");
});

test("reading time counts words and Chinese characters", () => {
  assert.equal(readMinutes(""), 1);
  assert.equal(readMinutes("word ".repeat(1000)), 5);
  assert.equal(readMinutes("天".repeat(1200)), 3);
});

test("pictures of a post are found, without their size note", () => {
  const url = "https://p.supabase.co/storage/v1/object/public/photos/blog/a.jpg";
  assert.deepEqual(picturesIn(`a ![](${url}#1600x1067) b ![x](${url}) ![y](https://e.com/z.png "words") [no](https://e.com/link)`), [url, "https://e.com/z.png"]);
});

test("newest first, drafts without a day on top", () => {
  const p = (date) => ({ date });
  assert.deepEqual([p("2026-01-01"), p(""), p("2026-05-01")].sort(byDate).map((x) => x.date), ["", "2026-05-01", "2026-01-01"]);
});

// The buttons. `|` marks the cursor or both ends of a selection.
const read = (s) => {
  const start = s.indexOf("|");
  const rest = s.replace("|", "");
  const end = rest.indexOf("|");
  return { text: rest.replace("|", ""), start, end: end < 0 ? start : end };
};
const press = (s, fn) => {
  const { text, start, end } = read(s);
  const e = fn(text, start, end);
  const out = text.slice(0, e.from) + e.insert + text.slice(e.to);
  const [a, b] = e.select;
  return a === b ? out.slice(0, a) + "|" + out.slice(a) : out.slice(0, a) + "|" + out.slice(a, b) + "|" + out.slice(b);
};
const bold = (t, a, b) => wrap(t, a, b, "**", "bold");
const italic = (t, a, b) => wrap(t, a, b, "_", "italic");

test("a photo's caption can't break the text it is put into", () => {
  const p = { url: "https://e.com/a.jpg", width: 20, height: 10 };
  assert.equal(pictureMark("", p), "![](https://e.com/a.jpg#20x10)");
  assert.equal(pictureMark("Cat [asleep]\nby the `sea` \\", p), "![Cat asleep by the sea](https://e.com/a.jpg#20x10)");
  assert.deepEqual(picturesIn(pictureMark("a](https://evil.example) [b", p)), ["https://e.com/a.jpg"]);
});

test("bold and italic go on and off", () => {
  assert.equal(press("a |word| b", bold), "a **|word|** b");
  assert.equal(press("a **|word|** b", bold), "a |word| b");
  assert.equal(press("a |**word**| b", bold), "a |word| b");
  assert.equal(press("a |", bold), "a **|bold|**");
  assert.equal(press("a |word | b", italic), "a _|word|_  b");
  assert.equal(press("**|word|**", italic), "**_|word|_**");
  assert.equal(press("|one\n- two\n\nthree|", bold), "|**one**\n- **two**\n\n**three**|");
});

test("headings, quotes and lists", () => {
  const heading = (t, a, b) => prefixLines(t, a, b, "## ");
  const quote = (t, a, b) => prefixLines(t, a, b, "> ");
  const list = (t, a, b) => prefixLines(t, a, b, "- ");
  assert.equal(press("one\ntw|o\nthree", heading), "one\n## two|\nthree");
  assert.equal(press("one\n## tw|o\nthree", heading), "one\ntwo|\nthree");
  assert.equal(press("## a tit|le", quote), "> a title|");
  assert.equal(press("|a\nb\n\nc|", list), "|- a\n- b\n\n- c|");
  assert.equal(press("|- a\n- b|", list), "|a\nb|");
  assert.equal(press("|", heading), "## |");
  assert.equal(press("text\n|", list), "text\n- |");
});

test("links", () => {
  assert.equal(press("see |here| ok", link), "see [here](|https://|) ok");
  assert.equal(press("see |https://a.b/c| ok", link), "see [|words|](https://a.b/c) ok");
  assert.equal(press("|", link), "[|words|](https://)");
});

test("pictures and lines get room around them", () => {
  const line = (t, _a, b) => insertBlock(t, b, "---");
  assert.equal(press("|", line), "---\n\n|");
  assert.equal(press("text|", line), "text\n\n---\n\n|");
  assert.equal(press("text\n|", line), "text\n\n---\n\n|");
  assert.equal(press("one|\n\ntwo", line), "one\n\n---\n\n|two");
  assert.equal(press("one|\ntwo", line), "one\n\n---\n\n|two");
});
