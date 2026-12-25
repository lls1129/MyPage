// When the Sun and the Moon rise and set, and which night "tonight" is.

import assert from "node:assert/strict";
import test from "node:test";
import * as Astronomy from "astronomy-engine";
import { constellationName } from "@/lib/astronomy/constellations";
import { CATALOG, properName, shortName } from "@/lib/astronomy/deepsky";
import { placeTitle } from "@/lib/astronomy/location";
import { moonDistance } from "@/lib/astronomy/overhead";
import { pickRecommendation } from "@/lib/astronomy/recommendation";
import { restOfTonight } from "@/lib/astronomy/tonight";
import { darkNear, dayStart, moonHeight, moonRiseAndSet, moonUpShare, nextSun, nightNear } from "@/lib/astronomy/times";
import { clockTime, duration, fromNow, monthDay } from "@/lib/clock";

const HOME = { lat: 37.3541, lon: -121.9552 };
const PLACES = [HOME, { lat: 35.69, lon: 139.69 }, { lat: -33.9, lon: 18.4 }, { lat: 59.9, lon: 10.7 }];
const at = (iso) => new Date(iso);
const apart = (a, b) => Math.abs(a - b) / 60_000;

test("the night that is on, at any hour", () => {
  // 24 December 2026 in California: sunset 4:56 pm, sunrise 7:21 am.
  const hours = { "in the afternoon": "2026-12-24T22:00:00Z", "in the evening": "2026-12-25T05:00:00Z", "after midnight": "2026-12-25T09:30:00Z", "before sunrise": "2026-12-25T15:00:00Z" };
  for (const [when, now] of Object.entries(hours)) {
    const night = nightNear(at(now), HOME);
    assert.ok(apart(night.start, at("2026-12-25T00:56:00Z")) < 3, `sunset, ${when}: ${night.start.toISOString()}`);
    assert.ok(apart(night.end, at("2026-12-25T15:21:00Z")) < 3, `sunrise, ${when}: ${night.end.toISOString()}`);
    const dark = darkNear(at(now), HOME);
    if (when !== "before sunrise") assert.ok(dark.start > night.start && dark.end < night.end, `dark, ${when}`);
  }
  // After sunrise the next one counts.
  assert.ok(apart(nightNear(at("2026-12-25T16:00:00Z"), HOME).start, at("2026-12-26T00:57:00Z")) < 3);
});

test("the next sunrise or sunset", () => {
  assert.equal(nextSun(at("2026-12-24T22:00:00Z"), HOME).kind, "sunset");
  const night = nextSun(at("2026-12-25T09:30:00Z"), HOME);
  assert.equal(night.kind, "sunrise", "at half past one at night");
  assert.ok(apart(night.at, at("2026-12-25T15:21:00Z")) < 3);
});

test("near the poles the Sun may stay up or down", () => {
  const north = { lat: 78.2, lon: 15.6 };
  assert.equal(nightNear(at("2026-06-21T12:00:00Z"), north), null);
  assert.equal(darkNear(at("2026-06-21T12:00:00Z"), north), null, "no dark in summer");
  assert.equal(nightNear(at("2026-12-21T12:00:00Z"), north), null);
  assert.ok(darkNear(at("2026-12-21T12:00:00Z"), north), "dark in winter");
  assert.ok(darkNear(at("2026-12-21T12:00:00Z"), { lat: 89.9, lon: 0 }), "dark around the clock at the pole");
});

test("the Moon rises, stands and sets when a real library says so", () => {
  for (const spot of PLACES) {
    const observer = new Astronomy.Observer(spot.lat, spot.lon, 0);
    for (let day = 0; day < 28; day += 3) {
      const from = new Date(Date.UTC(2026, 11, 20 + day, 3));
      const { rise, set } = moonRiseAndSet(from, spot);
      for (const [found, direction, name] of [[rise, 1, "rises"], [set, -1, "sets"]]) {
        const real = Astronomy.SearchRiseSet("Moon", observer, direction, from, 1)?.date;
        if (!real || !found) continue; // once a month it skips a day
        assert.ok(apart(found, real) < 8, `${name} over ${spot.lat}, ${spot.lon}: ${found.toISOString()}, really ${real.toISOString()}`);
      }
      const q = Astronomy.Equator("Moon", from, observer, true, true);
      const height = Astronomy.Horizon(from, observer, q.ra, q.dec).altitude;
      assert.ok(Math.abs(moonHeight(from, spot) - height) < 0.9, `height ${from.toISOString()}`);
      assert.ok(Math.abs(moonDistance(from) - Astronomy.Illumination("Moon", from).geo_dist * 149_597_870.7) < 1200, `distance ${from.toISOString()}`);
    }
  }
});

test("how long the Moon is up in a night", () => {
  // Full Moon on 24 December 2026, new Moon on 7 January 2027.
  assert.ok(moonUpShare(darkNear(at("2026-12-25T05:00:00Z"), HOME), HOME) > 0.95);
  assert.ok(moonUpShare(darkNear(at("2027-01-08T05:00:00Z"), HOME), HOME) < 0.1);
});

test("a day begins at midnight there", () => {
  assert.equal(dayStart(at("2026-12-25T05:23:45Z"), "America/Los_Angeles").toISOString(), "2026-12-24T08:00:00.000Z");
  assert.equal(dayStart(at("2026-12-25T15:00:00Z"), "Asia/Tokyo").toISOString(), "2026-12-25T15:00:00.000Z");
});

test("what tonight is good for", () => {
  const words = (more) => pickRecommendation({ cloudPct: 10, moonLit: 0.5, moonUp: 0.6, planets: ["jupiter"], light: "dark", ...more });
  const night = (more) => words(more).headline;
  assert.match(night({ cloudPct: 92 }), /stay in/);
  assert.match(night({ moonLit: 0.99, moonUp: 1 }), /moonlight/);
  assert.match(night({}), /moon-watching/);
  assert.match(night({ moonLit: 0.05 }), /dark-sky/);
  assert.match(night({ moonLit: 0.2, moonUp: 0.5 }), /planet hunt/);
  assert.match(night({ moonLit: 0.2, moonUp: 0.5, planets: [] }), /fair/);
  // Nobody is sent out for the milky way under clouds, or where it stays light.
  const best = { moonLit: 0.05, moonUp: 0 };
  assert.match(words({ ...best, cloudPct: 35 }).body, /milky way/);
  for (const more of [{ cloudPct: 45 }, { cloudPct: 75 }, { light: "twilight" }, { light: "day" }]) assert.doesNotMatch(words({ ...best, ...more }).body, /milky way/, JSON.stringify(more));
  assert.match(words({ ...best, cloudPct: 60 }).body, /60% of the sky.*jupiter may show/);
  assert.match(words({ cloudPct: 60 }).body, /jupiter and the moon may show/);
  assert.match(words({ ...best, light: "twilight" }).body, /never gets really dark. jupiter and the brightest stars will show/);
  assert.match(night({ light: "day" }), /sun stays up/);
  // Without a forecast nothing is said about clouds.
  assert.doesNotMatch(words({ ...best, cloudPct: null, planets: [] }).body, /cloud|clear/);
});

test("only what is left of the night counts", () => {
  // The night of 24 December in California: Saturn sets at midnight, Jupiter
  // rises at nine, Venus at half past three. The clouds go away at two.
  const forecast = Array.from({ length: 16 }, (_, i) => ({ iso: new Date(Date.UTC(2026, 11, 25, 1 + i)).toISOString(), cloudCoverPct: 1 + i < 10 ? 100 : 20 }));
  const tonight = (iso) => restOfTonight(at(iso), HOME, forecast.filter((h) => at(h.iso).getTime() + 3_600_000 > at(iso)), 100);
  const evening = tonight("2026-12-25T04:00:00Z");
  assert.deepEqual(evening.planets, ["venus", "jupiter", "mars", "saturn"]);
  assert.equal(evening.cloudPct, 68, "six hours of 100% until two, then four of 20%");
  const late = tonight("2026-12-25T10:10:00Z");
  assert.deepEqual(late.planets, ["venus", "jupiter", "mars"]);
  assert.equal(late.cloudPct, 20);
  assert.equal(late.moonUp, 1);
  // In the last darkness, and at dawn, when the next night is meant.
  assert.deepEqual(tonight("2026-12-25T13:40:00Z").planets, ["venus", "jupiter", "mars"]);
  const dawn = tonight("2026-12-25T15:00:00Z");
  assert.ok(dawn.planets.includes("saturn"));
  assert.equal(dawn.light, "dark");
  // No forecast: the clouds of this moment.
  assert.equal(restOfTonight(at("2026-12-25T04:00:00Z"), HOME, [], 35).cloudPct, 35);
  // At the North Cape: nights that stay light, a day without one, and one without a day.
  const cape = { lat: 71.17, lon: 25.78 };
  const light = (iso) => restOfTonight(at(iso), cape, [], null).light;
  assert.deepEqual(["2026-04-25T20:00:00Z", "2026-06-21T20:00:00Z", "2026-12-21T10:00:00Z"].map(light), ["twilight", "day", "dark"]);
});

test("names of deep-sky things and of their constellations", () => {
  const find = (m) => CATALOG.find((d) => d.m === m);
  assert.equal(properName(find(31)), "andromeda galaxy");
  assert.equal(properName(find(34)), null, "“Open cluster in Perseus” isn't a name");
  assert.equal(shortName(find(34)), "M34");
  assert.equal(shortName(CATALOG.find((d) => d.id === "NGC752")), "NGC 752");
  for (const { con, id } of CATALOG) assert.match(constellationName(con), /^\p{Ll}{4,}|^\p{Ll}+ \p{Ll}+|^ara$|^leo$/u, `${id}: ${con}`);
  assert.equal(constellationName("Se1"), "serpens");
});

test("places are written as one writes them", () => {
  assert.equal(placeTitle("santa clara, ca"), "Santa Clara, CA");
  assert.equal(placeTitle("rio de janeiro, brazil"), "Rio de Janeiro, Brazil");
  assert.equal(placeTitle("stratford-upon-avon, uk"), "Stratford-Upon-Avon, UK");
  assert.equal(placeTitle("my location"), "my location");
  assert.equal(placeTitle("37.35°, -121.96°"), "37.35°, -121.96°");
  assert.equal(placeTitle("東京, japan"), "東京, Japan");
});

test("times and days in words", () => {
  assert.equal(clockTime("2026-12-25T05:15:00Z", "America/Los_Angeles"), "9:15 pm");
  assert.equal(clockTime(new Date(NaN)), "—");
  assert.equal(clockTime(null), "—");
  assert.equal(monthDay("2026-12-25T05:15:00Z", "America/Los_Angeles"), "dec 24");
  assert.equal(duration(678), "11 h 18 min");
  assert.equal(duration(60), "1 h");
  assert.deepEqual([0, 40, -200, 1500, -1500, 8640].map(fromNow), ["right now", "in 40 min", "3.5 h ago", "tomorrow", "yesterday", "in 6 days"]);
});
