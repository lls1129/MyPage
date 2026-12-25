import test from "node:test";
import assert from "node:assert/strict";
import { fetchHourlyForecast, fetchTonightWeather } from "../../lib/astronomy/weather.ts";

const HERE = { label: "Somewhere", lat: 10, lon: 20, timezone: "UTC" };
const minutesAgo = (n) => new Date(Date.now() - n * 60_000).toUTCString();
const hour = Math.floor(Date.now() / 3600_000) * 3600;
const answer = (clouds, date) =>
  new Response(JSON.stringify({ current: { cloud_cover: clouds, temperature_2m: 5 }, hourly: { time: [hour], cloud_cover: [clouds] } }), { headers: date ? { date } : {} });

/** What the page says when Next.js has kept `kept`, and the service answers `now`. */
async function clouds(kept, now) {
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (_, how) => {
    asked.push(how);
    return how.cache === "no-store" ? now() : kept.clone();
  };
  try {
    const { cloudCoverPct } = await fetchTonightWeather(HERE);
    const again = asked.length;
    const [first] = await fetchHourlyForecast(HERE, new Date().toISOString(), new Date(Date.now() + 3600_000).toISOString());
    assert.equal(first.cloudCoverPct, cloudCoverPct, "both say the same");
    return { cloudCoverPct, asked: asked.slice(0, again) };
  } finally {
    globalThis.fetch = real;
  }
}

test("weather that was kept too long is asked for again", async () => {
  const { cloudCoverPct, asked } = await clouds(answer(100, minutesAgo(9 * 60)), () => answer(8, minutesAgo(0)));
  assert.equal(cloudCoverPct, 8);
  assert.equal(asked.length, 2);
  assert.ok(asked[1].signal, "without a signal, the page gets the old answer again");
});

test("weather from a moment ago is used as it is", async () => {
  for (const date of [minutesAgo(0), minutesAgo(12), null]) {
    const { cloudCoverPct, asked } = await clouds(answer(40, date), () => assert.fail("asked again"));
    assert.equal(cloudCoverPct, 40);
    assert.equal(asked.length, 1);
  }
});

test("old weather is better than none", async () => {
  for (const now of [() => Promise.reject(new Error("no connection")), () => new Response("busy", { status: 503 })]) {
    assert.equal((await clouds(answer(70, minutesAgo(90)), now)).cloudCoverPct, 70);
  }
});
