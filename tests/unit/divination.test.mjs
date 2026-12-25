// The readings that have rules: which hexagram six lines make, what fallen
// moon blocks say, star signs.

import assert from "node:assert/strict";
import test from "node:test";
import * as Astronomy from "astronomy-engine";
import { changed, HEXAGRAMS, hexagramOf, partsOf } from "@/lib/divination/iching";
import { readJiaoBei } from "@/lib/divination/jiaobei";
import FIGURES from "@/lib/divination/zodiac-figures.json";
import { ascendantFromBirth, momentThere, pairReading, sunSignFromDate, ZODIAC } from "@/lib/divination/zodiac";

/** Six lines from the bottom up, written as "111000". */
const lines = (text) => [...text].map((c) => c === "1");
const all = Array.from({ length: 64 }, (_, i) => i.toString(2).padStart(6, "0"));

test("every pattern of six lines has its own hexagram, in the old order", () => {
  const known = { 111111: 1, "000000": 2, 100010: 3, "010001": 4, 111010: 5, "010111": 6, 111000: 11, "000111": 12, 101111: 13, "010010": 29, 101101: 30, 100100: 51, "001001": 52, "011011": 57, 110110: 58, 101010: 63, "010101": 64 };
  for (const [pattern, number] of Object.entries(known)) assert.equal(hexagramOf(lines(pattern)).number, number, pattern);

  const byNumber = Object.fromEntries(all.map((p) => [hexagramOf(lines(p)).number, p]));
  assert.equal(Object.keys(byNumber).length, 64);
  assert.ok(HEXAGRAMS.every((h, i) => h.number === i + 1));
  // They come in pairs: the second is the first one standing on its head, or
  // the opposite of it where that would change nothing.
  for (let n = 1; n < 64; n += 2) {
    const first = byNumber[n];
    const turned = [...first].reverse().join("");
    const opposite = [...first].map((c) => (c === "1" ? "0" : "1")).join("");
    assert.equal(byNumber[n + 1], turned === first ? opposite : turned, `${n} and ${n + 1}`);
  }
});

test("moving lines turn into their opposite", () => {
  assert.deepEqual(partsOf(lines("110010")), ["water", "lake"]);
  assert.equal(hexagramOf(changed([7, 7, 7, 7, 7, 7])).number, 1, "nothing moves");
  assert.equal(hexagramOf(changed([9, 9, 9, 9, 9, 9])).number, 2);
  assert.equal(hexagramOf(changed([7, 8, 7, 8, 7, 6])).number, 37, "63 with its top line moving");
});

test("moon blocks", () => {
  assert.equal(readJiaoBei("flat", "curved").kind, "yes");
  assert.equal(readJiaoBei("curved", "flat").kind, "yes");
  assert.equal(readJiaoBei("flat", "flat").kind, "laughing");
  assert.equal(readJiaoBei("curved", "curved").kind, "no");
});

test("a birthday has the same sign wherever one looks at it", () => {
  for (const zone of ["America/Los_Angeles", "Asia/Tokyo", "UTC"]) {
    process.env.TZ = zone;
    const signs = Object.fromEntries(["2000-03-20", "2000-03-21", "1999-04-19", "1999-04-20", "1988-12-21", "1988-12-22", "2001-01-01", "2001-01-19", "2001-01-20", "2004-02-29"].map((d) => [d, sunSignFromDate(d)?.name]));
    assert.deepEqual(Object.values(signs), ["Pisces", "Aries", "Aries", "Taurus", "Sagittarius", "Capricorn", "Capricorn", "Capricorn", "Aquarius", "Pisces"], zone);
  }
  delete process.env.TZ;
  assert.equal(sunSignFromDate(""), null);
  assert.equal(sunSignFromDate("0200-1"), null);
});

test("a birth is timed by the clocks of its place", () => {
  const at = (...a) => momentThere(...a).toISOString().slice(0, 16);
  assert.equal(at("1990-07-01", "12:00", "Asia/Tokyo"), "1990-07-01T03:00");
  assert.equal(at("1990-07-01", "12:00", "America/New_York"), "1990-07-01T16:00", "summer time");
  assert.equal(at("1990-01-01", "00:05", "America/New_York"), "1990-01-01T05:05");
  assert.equal(at("1990-01-01", "23:30", "Asia/Kolkata"), "1990-01-01T18:00");
  assert.equal(at("2024-03-10", "01:30", "America/Los_Angeles"), "2024-03-10T09:30", "just before the clocks change");
  assert.equal(at("2024-03-10", "03:30", "America/Los_Angeles"), "2024-03-10T10:30", "and just after");
});

test("the rising sign is what comes up in the east", () => {
  for (const [lat, lon] of [[37.4, -122], [35.7, 139.7], [-33.9, 18.4], [59.9, 10.7], [0, 100]]) {
    const observer = new Astronomy.Observer(lat, lon, 0);
    for (let hour = 0; hour < 24; hour += 5) {
      const birth = new Date(Date.UTC(1990 + hour, hour % 12, 3 + hour, hour, 17));
      const { sign, degInSign } = ascendantFromBirth(birth, lat, lon);
      const along = ((sign.index * 30 + degInSign) * Math.PI) / 180;
      const time = Astronomy.MakeTime(birth);
      const onEcliptic = new Astronomy.Vector(Math.cos(along), Math.sin(along), 0, time);
      const equator = Astronomy.RotateVector(Astronomy.Rotation_ECT_EQD(time), onEcliptic);
      const { lat: height, lon: azimuth } = Astronomy.HorizonFromVector(Astronomy.RotateVector(Astronomy.Rotation_EQD_HOR(time, observer), equator), "");
      const text = `${birth.toISOString()} at ${lat}, ${lon}: ${height.toFixed(2)}° up in ${azimuth.toFixed(0)}°`;
      assert.ok(Math.abs(height) < 0.1, text);
      assert.ok(azimuth > 0 && azimuth < 180, text);
    }
  }
});

test("two signs together", () => {
  const sign = (name) => ZODIAC.find((z) => z.name === name);
  assert.equal(pairReading(sign("Aries"), sign("Leo")).angularDistance, 120);
  assert.equal(pairReading(sign("Aries"), sign("Pisces")).angularDistance, 30);
  // Every two elements have something to say to each other, whichever is asked first.
  for (const a of ZODIAC) for (const b of ZODIAC) assert.ok(pairReading(a, b).elementRelation.length > 10 && pairReading(a, b).elementRelation === pairReading(b, a).elementRelation, `${a.name} and ${b.name}`);
});

test("every sign has its stars", () => {
  for (const { name } of ZODIAC) {
    const figure = FIGURES[name];
    assert.ok(figure?.lines.startsWith("M") && figure.stars.length > 3, name);
    for (const [x, y] of figure.stars) assert.ok(x >= 20 && x <= 180 && y >= 10 && y <= 120, `${name}: ${x}, ${y}`);
  }
});
