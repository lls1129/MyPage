import test from "node:test";
import assert from "node:assert/strict";
import * as Astronomy from "astronomy-engine";
import { earthOverMoon, moonOverEarth, starTurn, sunOverEarth, sunOverMoon } from "../../lib/astronomy/overhead.ts";
import { latLonOf, pinPositionAt } from "../../lib/pin-position.ts";

// The short formulas that light the globes, against a real astronomy library.

const DAYS = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2024, 0, 1, i * 7) + i * 23.7 * 86_400_000));

/** How far apart two spots are, in degrees. */
function apart(a, b) {
  const [p, q] = [pinPositionAt(a.lat, a.lon), pinPositionAt(b.lat, b.lon)];
  return (Math.acos(Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])) * 180) / Math.PI;
}

/** Where on Earth something stands straight overhead. */
function overEarth(body, at) {
  const { ra, dec } = Astronomy.EquatorFromVector(
    Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(at), Astronomy.GeoVector(body, at, true))
  );
  return { lat: dec, lon: (ra - Astronomy.SiderealTime(at)) * 15 };
}

test("the Sun and the Moon stand over the right spot on Earth", () => {
  for (const at of DAYS) {
    const [sun, moon] = [apart(sunOverEarth(at), overEarth("Sun", at)), apart(moonOverEarth(at), overEarth("Moon", at))];
    assert.ok(sun < 0.1, `sun, ${at.toISOString()}: ${sun}`);
    assert.ok(moon < 0.7, `moon, ${at.toISOString()}: ${moon}`);
  }
});

test("the Moon is lit from the right side, and the Earth hangs in its sky where it should", () => {
  for (const at of DAYS) {
    const { elat, elon } = Astronomy.Libration(at); // the spot below the Earth
    const phase = Astronomy.MoonPhase(at); // 0 new, 180 full
    assert.ok(apart(earthOverMoon(at), { lat: elat, lon: elon }) < 2.2, `earth, ${at.toISOString()}`);
    assert.ok(apart(sunOverMoon(at), { lat: 0, lon: elon + 180 - phase }) < 1.2, `sun, ${at.toISOString()}`);
  }
});

/** The spot under a star, by turning the ball of stars. */
function under(body, at, { ra, dec }) {
  const [x, y, z] = pinPositionAt(dec, ra);
  const { tilt, turn } = starTurn(body, at);
  const [y1, z1] = [y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)];
  return latLonOf([x * Math.cos(turn) + z1 * Math.sin(turn), y1, z1 * Math.cos(turn) - x * Math.sin(turn)]);
}

test("the stars stand where they are", () => {
  const at = new Date("2026-12-25T04:00:00Z");
  const sirius = { ra: 101.287, dec: -16.716 };
  assert.ok(apart(under("earth", at, sirius), { lat: -16.7, lon: 101.65 - Astronomy.SiderealTime(at) * 15 }) < 0.6);
  // Regulus is close to the path of the Sun, so the Sun stands next to it in late August.
  const august = new Date("2026-08-23T12:00:00Z");
  const regulus = { ra: 152.09, dec: 11.97 };
  for (const [body, sun] of [["earth", sunOverEarth(august)], ["moon", sunOverMoon(august)]]) {
    assert.ok(apart(under(body, august, regulus), sun) < 1.5, `${body}: ${apart(under(body, august, regulus), sun)}`);
  }
});
