// Reads ZIP files in the browser without loading them whole: a backup can be
// bigger than the memory. (client-zip, which makes them, can only write.)

export type ZipFile = {
  name: string;
  size: number;
  blob: () => Promise<Blob>;
  text: () => Promise<string>;
};

export class NotAZip extends Error {}

const view = async (blob: Blob) => new DataView(await blob.arrayBuffer());
/** (Sizes beyond 4 GB. Numbers in JavaScript are exact up to 8 million GB.) */
const big = (v: DataView, at: number) => v.getUint32(at, true) + v.getUint32(at + 4, true) * 2 ** 32;

/** The files in a ZIP, from the list at its end. */
export async function openZip(zip: Blob): Promise<ZipFile[]> {
  // The end: 22 bytes, then perhaps a comment.
  const tailAt = Math.max(0, zip.size - 65_600);
  const tail = await view(zip.slice(tailAt));
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new NotAZip("not a zip file, or only a part of one");
  let count = tail.getUint16(end + 10, true);
  let size = tail.getUint32(end + 12, true);
  let at = tail.getUint32(end + 16, true);
  if (count === 0xffff || size === 0xffffffff || at === 0xffffffff) {
    // A second end for big ones, and a pointer to it just before the first.
    if (end < 20 || tail.getUint32(end - 20, true) !== 0x07064b50) throw new NotAZip("damaged zip file");
    const start = big(tail, end - 12);
    const more = await view(zip.slice(start, start + 56));
    if (more.byteLength < 56 || more.getUint32(0, true) !== 0x06064b50) throw new NotAZip("damaged zip file");
    count = big(more, 32);
    size = big(more, 40);
    at = big(more, 48);
  }

  const list = await view(zip.slice(at, at + size));
  const names = new TextDecoder();
  const files: ZipFile[] = [];
  for (let i = 0, p = 0; i < count; i++) {
    if (p + 46 > list.byteLength || list.getUint32(p, true) !== 0x02014b50) throw new NotAZip("damaged zip file");
    const method = list.getUint16(p + 10, true);
    let packed = list.getUint32(p + 20, true);
    let full = list.getUint32(p + 24, true);
    const [nameLength, extraLength, commentLength] = [28, 30, 32].map((o) => list.getUint16(p + o, true));
    let start = list.getUint32(p + 42, true);
    // (Some computers write "é" as two characters, or "\\" for "/".)
    const name = names.decode(new Uint8Array(list.buffer, p + 46, nameLength)).replaceAll("\\", "/").normalize("NFC");
    for (let e = p + 46 + nameLength; e + 4 <= p + 46 + nameLength + extraLength; ) {
      const [id, length] = [list.getUint16(e, true), list.getUint16(e + 2, true)];
      if (id === 1) {
        // Only the numbers that didn't fit, in this order.
        let q = e + 4;
        if (full === 0xffffffff) (full = big(list, q)), (q += 8);
        if (packed === 0xffffffff) (packed = big(list, q)), (q += 8);
        if (start === 0xffffffff) start = big(list, q);
      }
      e += 4 + length;
    }
    p += 46 + nameLength + extraLength + commentLength;
    if (name.endsWith("/")) continue;

    const blob = async () => {
      const head = await view(zip.slice(start, start + 30));
      if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) throw new NotAZip("damaged zip file");
      const from = start + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const body = zip.slice(from, from + packed);
      if (body.size < packed) throw new NotAZip("the zip file is cut off");
      if (method === 0) return body;
      // Packed again by another program.
      if (method === 8) return new Response(body.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
      throw new NotAZip("packed in a way this page can’t read");
    };
    files.push({ name, size: full, blob, text: async () => (await blob()).text() });
  }
  return files;
}
