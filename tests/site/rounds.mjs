// How many times a page asks the database something, waits for the answer
// and only then asks the next thing. Every round keeps a visitor waiting
// about 50 to 100 ms longer, so a page should ask for all it needs at once.

import { ids } from "../support/content.mjs";

const LIMITS = {
  "/": 1,
  "/photos": 1,
  "/photos/album/cats": 1,
  "/astronomy": 1,
  "/astronomy/album/moon": 1,
  [`/astronomy/photo/${ids.astro(1)}`]: 2, // the photo, then its other versions
  "/explore": 2, // the pins, then their photos
  "/meals": 1,
  "/pets": 1,
  "/pets/yours": 1,
  [`/pets/${ids.pets.miso}`]: 1,
  "/bio": 1,
  "/blog": 1,
  "/blog/staying-soft": 2, // (the comments come after the post)
  "/divination": 1,
  "/games": 1,
  "/games/pairs": 1,
  "/games/puzzle": 1,
  "/search?q=cat": 1,
};

export default async function ({ site, backend, check, headers }) {
  for (const [page, limit] of Object.entries(LIMITS)) {
    // On a busy computer a page can look worse than it is, but never better:
    // count again when it seems too much.
    let rounds;
    for (let i = 0; i < 6 && !(rounds?.length <= limit); i++) {
      rounds = await backend.rounds(async () => (await fetch(site + page, { headers: headers("counted") })).text());
    }
    check(`${page}: ${rounds.length} round(s) of questions (at most ${limit})`, rounds.length > 0 && rounds.length <= limit, rounds);
  }
}
