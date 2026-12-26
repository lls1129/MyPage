// What the buttons above a text field do. Pure text in, one change out, so
// the browser's own undo keeps working (the field applies the change).

export type TextEdit = {
  /** Replace text[from…to] … */
  from: number;
  to: number;
  insert: string;
  /** … and select this afterwards. */
  select: [number, number];
};

/** Bold, italic: marks around the selection, or off again if they're there. */
export function wrap(text: string, start: number, end: number, mark: string, placeholder: string): TextEdit {
  // Marks have to touch the words, so spaces stay outside.
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  const n = mark.length;
  const inner = text.slice(start, end);
  if (start >= n && text.slice(start - n, start) === mark && text.slice(end, end + n) === mark) {
    return { from: start - n, to: end + n, insert: inner, select: [start - n, end - n] };
  }
  if (inner.length > 2 * n && inner.startsWith(mark) && inner.endsWith(mark)) {
    return { from: start, to: end, insert: inner.slice(n, -n), select: [start, end - 2 * n] };
  }
  if (inner.includes("\n")) {
    // Marks can't reach across lines: one pair for each.
    const insert = inner.replace(/^(\s*(?:[-*>]\s+|#+\s+|\d+\.\s+)?)(\S.*?)(\s*)$/gm, `$1${mark}$2${mark}$3`);
    return { from: start, to: end, insert, select: [start, start + insert.length] };
  }
  const body = inner || placeholder;
  return { from: start, to: end, insert: mark + body + mark, select: [start + n, start + n + body.length] };
}

/** Headings, quotes, lists: a sign in front of every selected line, or off
 *  again if all of them have it. */
export function prefixLines(text: string, start: number, end: number, prefix: string): TextEdit {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  const next = text.indexOf("\n", Math.max(end, from));
  const to = next === -1 ? text.length : next;
  const lines = text.slice(from, to).split("\n");
  const on = lines.every((l) => !l.trim() || l.startsWith(prefix)) && lines.some((l) => l.trim());
  const insert = lines
    .map((l) => {
      if (on) return l.startsWith(prefix) ? l.slice(prefix.length) : l;
      if (!l.trim() && lines.length > 1) return l;
      // A line is one thing at a time: a heading turns into a quote.
      return prefix + l.replace(/^(#{1,6}\s+|>\s+|[-*]\s+)/, "");
    })
    .join("\n");
  const at = from + insert.length;
  return { from, to, insert, select: lines.length > 1 ? [from, at] : [at, at] };
}

/** A link, with the part still to be typed selected. */
export function link(text: string, start: number, end: number): TextEdit {
  const chosen = text.slice(start, end);
  if (/^(https?:\/\/|mailto:|www\.)\S+$/i.test(chosen)) {
    const url = /^www\./i.test(chosen) ? `https://${chosen}` : chosen;
    return { from: start, to: end, insert: `[words](${url})`, select: [start + 1, start + 6] };
  }
  const words = chosen || "words";
  const at = start + words.length + 3;
  return { from: start, to: end, insert: `[${words}](https://)`, select: chosen ? [at, at + 8] : [start + 1, start + 1 + words.length] };
}

/** A picture in the text, with its size for the page to reserve the space.
 *  `words` appear under it. A film also says how long it is. */
export function pictureMark(words: string, p: { url: string; width: number; height: number; seconds?: number | null }): string {
  // These would end the words early, or mean something else.
  const plain = words.replace(/[[\]\\`<>]/g, "").replace(/\s+/g, " ").trim();
  return `![${plain}](${p.url}#${p.width}x${p.height}${p.seconds ? `x${Math.max(1, Math.round(p.seconds))}` : ""})`;
}

/** What holds the place of a picture while it's on its way. */
export function uploadMark(name: string): string {
  const plain = name.replace(/[[\]()\s]+/g, " ").trim() || "picture";
  return `![uploading ${plain} ${Math.random().toString(36).slice(2, 6)}…]()`;
}

/** Text from an earlier visit: what was on its way then won't come any more. */
export const withoutUploadMarks = (text: string) => text.replace(/!\[uploading [^\]]*…\]\(\)\n{0,2}/g, "");

/** Something that stands on its own (picture, line), with empty lines around. */
export function insertBlock(text: string, at: number, block: string): TextEdit {
  const before = text.slice(0, at);
  const after = text.slice(at);
  const gapBefore = !before.trim() ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const gapAfter = after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  const insert = gapBefore + block + gapAfter;
  const cursor = at + insert.length + (gapAfter === "\n\n" ? 0 : 2 - gapAfter.length);
  return { from: at, to: at, insert, select: [cursor, cursor] };
}
