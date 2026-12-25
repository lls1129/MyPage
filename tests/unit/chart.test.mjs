// The sky chart: stars, the Moon and planets in the right spots over a place.

import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import * as Astronomy from "astronomy-engine";
import { altitudeOf, between, directionOf, fromChart, onChart, seenFrom, standingAt, starVector } from "@/lib/astronomy/chart";
import { nightBetween } from "@/lib/astronomy/night";
import { readFigures, readStars } from "@/lib/astronomy/stars";

const file = (name) => fs.readFileSync(new URL(`../../public/globe/1/${name}`, import.meta.url));
const data = file("stars.bin");
const stars = readStars(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
const names = JSON.parse(file("sky.json"));
const PLACES = [[37.35, -121.96], [-33.9, 151.2], [64.1, -21.9], [0, 0]];
const TIMES = ["2026-12-25T05:00:00Z", "2026-06-21T18:30:00Z", "2031-03-02T00:10:00Z"].map((t) => new Date(t));
const degrees = (a, b) => (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI;

/** East, north, up, from a real astronomy library. */
function truly(ra, dec, at, [lat, lon]) {
  const h = Astronomy.Horizon(at, new Astronomy.Observer(lat, lon, 0), ra / 15, dec);
  const [alt, az] = [h.altitude, h.azimuth].map((d) => (d * Math.PI) / 180);
  return [Math.cos(alt) * Math.sin(az), Math.cos(alt) * Math.cos(az), Math.sin(alt)];
}

test("stars stand where they should", () => {
  for (const at of TIMES) {
    for (const place of PLACES) {
      for (const [ra, dec] of [[101.29, -16.72], [279.23, 38.78], [37.95, 89.26], [186.65, -63.1]]) {
        const seen = seenFrom(standingAt(at, ...place), starVector(ra, dec));
        assert.ok(degrees(seen, truly(ra, dec, at, place)) < 0.3, `${ra} ${dec} over ${place} at ${at.toISOString()}`);
      }
    }
  }
});

test("so do the Sun, the Moon and the planets, all night long", () => {
  const start = TIMES[0];
  const night = nightBetween(start, new Date(+start + 14.4 * 3_600_000), { lat: 37.35, lon: -121.96, name: "", timezone: "UTC" });
  assert.equal(night.wanderers.length, 7);
  const observer = new Astronomy.Observer(37.35, -121.96, 0);
  for (const w of night.wanderers) {
    for (const minutes of [0, 95, 400, 864]) {
      const at = new Date(+start + minutes * 60_000);
      const i = Math.floor(minutes / 60);
      const place = between(w.path[i], w.path[i + 1] ?? w.path[i], (minutes % 60) / 60);
      const seen = seenFrom(standingAt(at, 37.35, -121.96), place);
      const name = w.id[0].toUpperCase() + w.id.slice(1);
      const q = Astronomy.Equator(name, at, observer, true, true);
      assert.ok(degrees(seen, truly(q.ra * 15, q.dec, at, [37.35, -121.96])) < 0.6, `${w.id} after ${minutes} minutes`);
    }
  }
});

test("the round map: north up, east left, and back again", () => {
  assert.deepEqual(onChart([0, 0, 1]).map(Math.abs), [0, 0]);
  const north = onChart([0, 1, 0]);
  const east = onChart([1, 0, 0]);
  assert.ok(north[1] < -0.99 && east[0] < -0.99, `${north} ${east}`);
  for (const v of [[0.6, 0.48, 0.64], [-0.8, 0, 0.6], [0, -0.28, 0.96]]) {
    fromChart(...onChart(v)).forEach((n, i) => assert.ok(Math.abs(n - v[i]) < 1e-9));
  }
  assert.equal(directionOf([1, 0, 0.2]), "east");
  assert.equal(directionOf([-0.5, -0.5, 0.2]), "south-west");
  assert.equal(directionOf([-0.05, 1, 0.2]), "north");
  assert.ok(Math.abs(altitudeOf([0, 0.8, 0.6]) - 36.87) < 0.01);
});

test("the file of stars holds the real ones, under their right names", () => {
  assert.ok(stars.count > 2800);
  const find = (name) => names.stars.find(([, n]) => n === name)[0];
  for (const [name, ra, dec, magnitude] of [["sirius", 101.29, -16.72, -1.46], ["vega", 279.23, 38.78, 0.03], ["polaris", 37.95, 89.26, 2.02], ["antares", 247.35, -26.43, 0.96], ["alcyone", 56.87, 24.11, 2.87]]) {
    const i = find(name);
    assert.ok(degrees(stars.places.slice(i * 3, i * 3 + 3), starVector(ra, dec)) < 0.05, name);
    assert.ok(Math.abs(stars.magnitudes[i] - magnitude) < 0.15, `${name}: ${stars.magnitudes[i]}`);
  }
  // Betelgeuse is orange, Rigel blue.
  const [red, blue] = [find("betelgeuse"), find("rigel")].map((i) => stars.tints[i * 3] - stars.tints[i * 3 + 2]);
  assert.ok(red > 0.3 && blue < -0.1, `${red} ${blue}`);
});

test("all 88 constellations have a name, a meaning and lines that run from star to star", () => {
  const figures = readFigures(names);
  assert.equal(figures.length, 88);
  for (const f of figures) {
    assert.ok(f.name && /^(the |berenice)/.test(f.meaning) && f.lines.length && f.lines.every((l) => l.length > 1), f.name);
  }
  const orion = figures.find((f) => f.name === "orion");
  const rigel = starVector(78.63, -8.2);
  assert.ok(orion.lines.flat().some((p) => degrees(p, rigel) < 0.3));
});
