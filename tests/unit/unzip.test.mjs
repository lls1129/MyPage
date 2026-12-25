// Reading ZIP files (lib/unzip.ts).

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { downloadZip } from "client-zip";
import { NotAZip, openZip } from "../../lib/unzip.ts";

const FILES = { "data/files.json": "[]", "photos/京都 ✿ été/1.jpg": "\xff\xd8 picture", "README.txt": "hello ".repeat(500), "empty.txt": "" };
const contents = async (zip) => Object.fromEntries(await Promise.all((await openZip(zip)).map(async (f) => [f.name, await f.text()])));

test("a ZIP the site made", async () => {
  const zip = await downloadZip(Object.entries(FILES).map(([name, input]) => ({ name, input }))).blob();
  assert.deepEqual(await contents(zip), FILES);
  assert.deepEqual((await openZip(zip)).map((f) => f.size), Object.values(FILES).map((t) => Buffer.byteLength(t)));
});

test("one that another program packed again: compressed, in a folder, with a comment", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "unzip-"));
  try {
    for (const [name, text] of Object.entries(FILES)) {
      fs.mkdirSync(path.join(dir, "my-world", path.dirname(name)), { recursive: true });
      fs.writeFileSync(path.join(dir, "my-world", name), text);
    }
    execFileSync("zip", ["-qrz", "again.zip", "my-world"], { cwd: dir, input: "packed by hand\n.\n" });
    const zip = new Blob([fs.readFileSync(path.join(dir, "again.zip"))]);
    assert.deepEqual(await contents(zip), Object.fromEntries(Object.entries(FILES).map(([name, text]) => [`my-world/${name}`, text])));
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});

test("files that aren't one, or only a part of one", async () => {
  await assert.rejects(openZip(new Blob(["just text"])), NotAZip);
  await assert.rejects(openZip(new Blob([])), NotAZip);
  const zip = await downloadZip([{ name: "a.txt", input: "a".repeat(1000) }]).blob();
  await assert.rejects(openZip(zip.slice(0, zip.size - 30)), NotAZip, "the download broke off");
  await assert.rejects(contents(zip.slice(500)), NotAZip, "the beginning is missing");
});

/** A file of any size: zeros, except for these pieces. */
function mostlyEmpty(size, pieces) {
  const cut = (from, to) => ({
    size: to - from,
    slice: (a = 0, b = to - from) => cut(from + Math.min(a, to - from), from + Math.min(b, to - from)),
    async arrayBuffer() {
      const out = Buffer.alloc(to - from);
      for (const [at, bytes] of pieces) {
        const [a, b] = [Math.max(from, at), Math.min(to, at + bytes.length)];
        if (a < b) bytes.copy(out, a - from, a - at, b - at);
      }
      return out.buffer.slice(out.byteOffset, out.byteOffset + out.length);
    },
    async text() { return Buffer.from(await this.arrayBuffer()).toString(); },
  });
  return cut(0, size);
}

test("one of more than 4 GB", async () => {
  const [at, name, body] = [6_000_000_000, Buffer.from("last.txt"), Buffer.from("beyond 4 GB")];
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(name.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt32LE(body.length, 20);
  entry.writeUInt32LE(body.length, 24);
  entry.writeUInt16LE(name.length, 28);
  entry.writeUInt16LE(5 + 12, 30);
  entry.writeUInt32LE(0xffffffff, 42);
  const extra = Buffer.alloc(17); // something unknown first, then the real place
  extra.writeUInt16LE(0x5455, 0);
  extra.writeUInt16LE(1, 2);
  extra.writeUInt16LE(1, 5);
  extra.writeUInt16LE(8, 7);
  extra.writeBigUInt64LE(BigInt(at), 9);
  const file = Buffer.concat([local, name, body]);
  const list = Buffer.concat([entry, name, extra]);
  const listAt = at + file.length;
  const end64 = Buffer.alloc(56);
  end64.writeUInt32LE(0x06064b50, 0);
  end64.writeBigUInt64LE(1n, 32);
  end64.writeBigUInt64LE(BigInt(list.length), 40);
  end64.writeBigUInt64LE(BigInt(listAt), 48);
  const pointer = Buffer.alloc(20);
  pointer.writeUInt32LE(0x07064b50, 0);
  pointer.writeBigUInt64LE(BigInt(listAt + list.length), 8);
  const end = Buffer.alloc(22, 0xff);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 20);
  const tail = Buffer.concat([list, end64, pointer, end]);
  const files = await openZip(mostlyEmpty(listAt + tail.length, [[at, file], [listAt, tail]]));
  assert.deepEqual(files.map((f) => f.name), ["last.txt"]);
  assert.equal(await files[0].text(), "beyond 4 GB");
});
