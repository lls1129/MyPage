import test from "node:test";
import assert from "node:assert/strict";
import { atlasLight, atlasSpot, skyFrom } from "../../lib/astronomy/sky-brightness.ts";

/** A made-up atlas file, packed the way the real ones are. */
const value = (row, column) => 300 + Math.round(60 * Math.sin(row / 37) + 45 * Math.cos(column / 23));
function pack() {
  const out = new Int8Array(600 * 600 + 1);
  out[0] = Math.floor(value(0, 0) / 128);
  out[1] = value(0, 0) % 128;
  for (let r = 0; r < 600; r++)
    for (let c = 0; c < 600; c++) {
      if (r || c) out[600 * r + 1 + c] = c ? value(r, c) - value(r, c - 1) : value(r, 0) - value(r - 1, 0);
    }
  return out;
}

/** How the atlas's own page finds a point (1-based), kept as its author wrote it. */
function asTheAtlasPageDoes(lat, lon) {
  const mod = (n, m) => ((n % m) + m) % m;
  const lonFromDateLine = mod(lon + 180.0, 360.0);
  const latFromStart = lat + 65.0;
  const tilex = Math.floor(lonFromDateLine / 5.0) + 1;
  const tiley = Math.floor(latFromStart / 5.0) + 1;
  const ix = Math.round(120 * (lonFromDateLine - 5.0 * (tilex - 1) + 1 / 240));
  const iy = Math.round(120 * (latFromStart - 5.0 * (tiley - 1) + 1 / 240));
  return { file: `binary_tile_${tilex}_${tiley}.dat.gz`, row: iy - 1, column: ix - 1 };
}

test("places are found like on the atlas's own page", () => {
  assert.equal(atlasSpot(37.3541, -121.9552).file, "binary_tile_12_21.dat.gz");
  for (let i = 0; i < 2000; i++) {
    const lat = -65 + ((i * 0.618034) % 1) * 139.99;
    const lon = -180 + ((i * 0.754877) % 1) * 360;
    assert.deepEqual(atlasSpot(lat, lon), asTheAtlasPageDoes(lat, lon), `${lat}, ${lon}`);
  }
});

test("the edges of the map work, and places outside it are left out", () => {
  for (const [lat, lon] of [[0, 180], [0, -180], [0, 179.99999999], [74.99999999, 0], [-65, 0], [5, 5]]) {
    const s = atlasSpot(lat, lon);
    assert.ok(s.row >= 0 && s.row < 600 && s.column >= 0 && s.column < 600, JSON.stringify({ lat, lon, s }));
  }
  assert.deepEqual(atlasSpot(0, 180), atlasSpot(0, -180));
  assert.equal(atlasSpot(78.2, 15.6), null); // Svalbard
  assert.equal(atlasSpot(-77.8, 166.7), null); // Antarctica
});

test("a packed file gives back every value", () => {
  const data = pack();
  for (const [r, c] of [[0, 0], [0, 599], [599, 0], [599, 599], [123, 456], [300, 1]]) {
    const light = (5 / 195) * (Math.exp(0.0195 * value(r, c)) - 1);
    assert.ok(Math.abs(atlasLight(data, r, c) - light) < 1e-9, `${r}, ${c}`);
  }
});

test("light turns into sensible skies", () => {
  const dark = skyFrom(0);
  assert.equal(dark.mag, 22);
  assert.equal(dark.times, 1);
  assert.ok(dark.nakedEye > 6.5 && dark.nakedEye < 6.8);
  const city = skyFrom(126); // the middle of Manhattan
  assert.ok(city.mag > 16.5 && city.mag < 17);
  assert.ok(city.nakedEye > 2 && city.nakedEye < 3.5);
  assert.ok(city.faintest < dark.faintest);
});
