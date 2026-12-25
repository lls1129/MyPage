// The arithmetic behind looking at the globe (app/explore/globe/view.ts).

import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { VIEW_ANGLE, angleBetween, angleOf, distanceToFit, distanceToPart, groupPins, lookFrom, middleOf } from "@/app/explore/globe/view";
import { latLonOf, pinPositionAt } from "@/lib/pin-position";

/** Where a spot is in the picture, as three.js would draw it: pixels from the middle, up is positive. */
function seenFrom(from, distance, spot, width, height) {
  const camera = new THREE.PerspectiveCamera(VIEW_ANGLE, width / height, 0.05, 100);
  camera.position.set(...from).multiplyScalar(distance);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const { x, y } = new THREE.Vector3(...spot).project(camera);
  return [(x * width) / 2, (y * height) / 2];
}

test("the globe fills the wanted share of the picture", () => {
  for (const [width, height] of [[1036, 672], [350, 437], [1280, 800]]) {
    const distance = distanceToFit(width, height, 0.86);
    // The edge of a ball is where the line of sight just touches it.
    const edge = Math.acos(1 / distance);
    const [x] = seenFrom([0, 0, 1], distance, [Math.sin(edge), 0, Math.cos(edge)], width, height);
    assert.ok(Math.abs((2 * x) / Math.min(width, height) - 0.86) < 0.005, `${width}×${height}: ${(2 * x) / Math.min(width, height)}`);
  }
});

test("a spot can be shown higher up, with room for its window below", () => {
  for (const [lat, lon] of [[35, 135.8], [-33.9, 151.2], [0, 0], [-60, -100]]) {
    const spot = pinPositionAt(lat, lon);
    for (const lift of [0, 40, 120]) {
      const [x, y] = seenFrom(lookFrom(spot, 2.8, 672, lift), 2.8, spot, 1036, 672);
      assert.ok(Math.abs(x) < 0.5 && Math.abs(y - lift) < 1, `${lat}, ${lon} by ${lift}: ${x}, ${y}`);
    }
  }
});

test("near the pole it does what it can, without turning upside down", () => {
  const from = lookFrom(pinPositionAt(-84, 20), 2.8, 672, 200);
  assert.ok(latLonOf(from).lat >= -85.01);
});

test("a distance on the ground has the right size in the picture", () => {
  const angle = angleOf(34, 2.8, 672);
  const [x] = seenFrom([1, 0, 0], 2.8, pinPositionAt(0, (angle * 180) / Math.PI), 1036, 672);
  assert.ok(Math.abs(x - 34) < 0.5, x);
});

const pin = (id, lat, lon, alone = false) => ({ id, at: pinPositionAt(lat, lon), alone });
const ids = (groups) => groups.map((g) => g.map((p) => p.id).join("+")).join(" ");

test("pins that would cover each other become one, but never the chosen one", () => {
  const pins = [pin("home", 37.35, -121.95), pin("kyoto", 35, 135.8), pin("bridge", 37.8, -122.4), pin("valley", 37.7, -119.6)];
  assert.equal(ids(groupPins(pins, 0.08)), "home+bridge+valley kyoto");
  assert.equal(ids(groupPins(pins, 0.02)), "home+bridge kyoto valley");
  assert.equal(ids(groupPins(pins, 0.001)), "home kyoto bridge valley");
  pins[2].alone = true;
  assert.equal(ids(groupPins(pins, 0.08)), "home+valley kyoto bridge");
  assert.equal(ids(groupPins(pins, 0)), "home kyoto bridge valley");
});

test("coming closer pulls a group apart, as far as that is possible", () => {
  const [a, b] = [pinPositionAt(37.35, -121.95), pinPositionAt(37.73, -119.57)];
  const distance = distanceToPart([a, b], 34, 1.2, 672);
  const between = angleBetween(a, b);
  assert.ok(between > angleOf(34, distance, 672), "far enough apart from there");
  assert.equal(distanceToPart([a, a], 34, 1.2, 672), null, "the very same place");
  assert.equal(distanceToPart([a, pinPositionAt(37.36, -121.96)], 34, 1.2, 672), null, "next door");
});

test("the middle of several spots, also across the date line", () => {
  const { lat, lon } = latLonOf(middleOf([pinPositionAt(10, 170), pinPositionAt(10, -170)]));
  assert.ok(Math.abs(Math.abs(lon) - 180) < 1e-6 && Math.abs(lat - 10) < 0.5, `${lat}, ${lon}`);
  const opposite = [pinPositionAt(0, 0), pinPositionAt(0, 180)];
  assert.deepEqual(middleOf(opposite), opposite[0]);
});
