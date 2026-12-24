// Draws small PNG pictures from scratch, so the repository doesn't need any
// binary test files. `takenAt` ("2026:12:20 10:00:00") adds a camera date.

import zlib from "node:zlib";

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(zlib.crc32(body) >>> 0, body.length + 4);
  return out;
}

/** The smallest EXIF block that carries DateTimeOriginal. */
function exifDate(text) {
  const b = Buffer.alloc(26 + 18 + 20);
  b.write("MM\0*", 0, "latin1");
  b.writeUInt32BE(8, 4);
  const entry = (at, tag, type, count, value) => {
    b.writeUInt16BE(tag, at);
    b.writeUInt16BE(type, at + 2);
    b.writeUInt32BE(count, at + 4);
    b.writeUInt32BE(value, at + 8);
  };
  b.writeUInt16BE(1, 8);
  entry(10, 0x8769, 4, 1, 26); // → the camera block
  b.writeUInt16BE(1, 26);
  entry(28, 0x9003, 2, 20, 44); // DateTimeOriginal
  b.write(text + "\0", 44, "latin1");
  return b;
}

/** A diagonal blend of two colours with a lighter disc, so rotations, flips
 *  and crops all give a visibly different picture. */
export function picture({ width = 480, height = 360, from = [212, 83, 126], to = [250, 199, 117], takenAt = null } = {}) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      const t = (x / width + y / height) / 2;
      const inDisc = (x - width * 0.28) ** 2 + (y - height * 0.32) ** 2 < (Math.min(width, height) * 0.16) ** 2;
      for (let c = 0; c < 3; c++) {
        const v = from[c] + (to[c] - from[c]) * t;
        raw[row + 1 + x * 3 + c] = Math.round(inDisc ? v + (255 - v) * 0.7 : v);
      }
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    ...(takenAt ? [chunk("eXIf", exifDate(takenAt))] : []),
    chunk("IDAT", zlib.deflateSync(raw, { level: 6 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Put the notes a camera leaves (date, and here a place) into a JPEG. */
export function withCameraNotes(jpeg, place = "37.3541,-121.9552") {
  const notes = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), exifDate("2026:12:20 10:00:00"), Buffer.from(`PLACE ${place}`, "latin1")]);
  const head = Buffer.alloc(4);
  head.writeUInt16BE(0xffe1, 0);
  head.writeUInt16BE(notes.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, notes, jpeg.subarray(2)]);
}
