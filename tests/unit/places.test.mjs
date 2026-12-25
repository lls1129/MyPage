import test from "node:test";
import assert from "node:assert/strict";
import { findOnMoon, kmBetween, spotsFrom } from "../../app/explore/spots.ts";
import { earthPlace, moonPlace, seaAt } from "../../lib/place-names.ts";
import { latLonOf, pinPositionAt } from "../../lib/pin-position.ts";

test("a pin on land gets the name of the country", () => {
  // The zones are what the weather service answers for these spots.
  for (const [name, zone, lat, lon] of [
    ["Iceland", "Atlantic/Reykjavik", 64.9, -18.6],
    ["New Zealand", "Pacific/Auckland", -41.3, 174.8],
    ["Mauritius", "Indian/Mauritius", -20.2, 57.5],
    ["United States", "Pacific/Honolulu", 19.8, -155.5],
    ["Argentina", "America/Argentina/Ushuaia", -54.8, -68.3],
    ["China", "Asia/Shanghai", 39.47, 75.99],
    ["Hong Kong", "Asia/Hong_Kong", 22.3, 114.2],
    ["Antarctica", "Antarctica/Vostok", -75, 100],
    // The same clocks as in Bangkok, and yet not Thailand:
    ["Vietnam", "Asia/Bangkok", 21.03, 105.85],
    ["Vietnam", "Asia/Bangkok", 22.34, 103.84],
    ["Thailand", "Asia/Bangkok", 13.75, 100.5],
    ["Thailand", "Asia/Bangkok", 18.79, 98.98],
    ["Thailand", "Asia/Bangkok", 15.24, 104.85],
  ]) {
    assert.equal(earthPlace(zone, lat, lon), name);
  }
});

test("at sea it gets the name of the sea", () => {
  for (const [name, lat, lon] of [
    ["Pacific Ocean", 0, -140], ["Pacific Ocean", 40, 135], ["Pacific Ocean", -38, 160], ["Pacific Ocean", 10, 179.9], ["Pacific Ocean", 12, -95],
    ["Atlantic Ocean", 30, -40], ["Atlantic Ocean", -30, 0], ["Atlantic Ocean", 25, -90], ["Atlantic Ocean", 40, -70],
    ["Indian Ocean", -20, 80], ["Indian Ocean", 14, 88], ["Indian Ocean", -35, 110],
    ["Arctic Ocean", 90, 0], ["Southern Ocean", -65, 100],
    ["Mediterranean Sea", 38.5, 6], ["Caribbean Sea", 15, -75], ["Black Sea", 43.5, 34], ["Red Sea", 20, 38.5], ["Baltic Sea", 58, 20], ["North Sea", 56.5, 3.5],
  ]) {
    assert.equal(seaAt(lat, lon), name, `${lat}, ${lon}`);
    assert.equal(earthPlace("Etc/GMT+9", lat, lon), name);
  }
});

test("no name is better than a wrong one", () => {
  assert.equal(earthPlace(null, 48.9, 2.3), "");
});

test("on the Moon it is the crater or the sea around it", () => {
  assert.equal(moonPlace(32.8, -15.6), "Mare Imbrium");
  assert.equal(moonPlace(-43.3, -11.4), "Tycho");
  assert.equal(moonPlace(-46, -12), "near Tycho");
  assert.equal(moonPlace(45, -150), "far side");
});

test("a spot is found again after it was stored", () => {
  for (const [lat, lon] of [[0, 0], [35.01, 135.77], [-54.8, -68.3], [89, 10], [-33.9, 179.99]]) {
    const back = latLonOf(pinPositionAt(lat, lon));
    assert.ok(Math.abs(back.lat - lat) < 1e-9 && Math.abs(back.lon - lon) < 1e-9, `${lat}, ${lon}`);
  }
});

test("places on Earth: the best known first, and each only once", () => {
  const found = (name, importance, address, lat, lon) => ({ name, display_name: `${name}, somewhere`, importance, address, lat: String(lat), lon: String(lon) });
  const spots = spotsFrom([
    found("Yosemite", 0.28, { state: "Kentucky", country: "United States" }, 37.3, -84.8),
    found("Yosemite National Park", 0.59, { state: "California", country: "United States" }, 37.84, -119.52),
    found("Yosemite National Park", 0.41, { state: "California", country: "United States" }, 37.7, -119.6),
    found("Iceland", 0.3, { country: "Iceland" }, 64.98, -18.1),
    found("Eiffel Tower", 0.2, { city: "Paris", state: "Ile-de-France", country: "France" }, 48.86, 2.29),
    { ...found("", 0.1, { city: "London", country: "United Kingdom" }, 51.52, -0.16), display_name: "221B, Baker Street, London" },
  ]);
  assert.deepEqual(
    spots.map((s) => [s.name, s.about]),
    [
      ["Yosemite National Park", "California, United States"],
      ["Iceland", ""],
      ["Yosemite", "Kentucky, United States"],
      ["Eiffel Tower", "Paris, France"],
      ["221B", "London, United Kingdom"],
    ]
  );
  assert.deepEqual([spots[0].body, spots[0].lat, spots[0].lon], ["earth", 37.84, -119.52]);
  assert.deepEqual(spotsFrom([]), []);
});

test("places on the Moon are found by both names", () => {
  assert.deepEqual(findOnMoon("tycho").map((s) => [s.body, s.name]), [["moon", "Tycho"]]);
  assert.equal(findOnMoon("sea of tranquility")[0].name, "Mare Tranquillitatis");
  assert.equal(findOnMoon("apollo 1")[0].name.slice(0, 8), "Apollo 1");
  assert.deepEqual(findOnMoon("kyoto"), []);
  assert.deepEqual(findOnMoon(""), []);
});

test("distances", () => {
  const at = (body, lat, lon) => ({ body, lat, lon });
  assert.ok(Math.abs(kmBetween(at("earth", 0, 0), at("earth", 0, 1)) - 111.19) < 0.1);
  assert.ok(Math.abs(kmBetween(at("earth", 10, 179.9), at("earth", 10, -179.9)) - 21.9) < 0.1);
  assert.equal(kmBetween(at("earth", 1, 1), at("moon", 1, 1)), Infinity);
});
