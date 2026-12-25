// What the admin hides, visitors can't come across anywhere: single pictures,
// and everything in a hidden album.

import { randomUUID } from "node:crypto";
import { ANON_KEY } from "../support/backend.mjs";
import { ids } from "../support/content.mjs";
import { BACKEND } from "../support/site.mjs";

export default async function ({ site, check, db, headers, backend }) {
  // A hidden album of astrophotos, and one of photos that gets hidden later.
  // (Old dates, so that nothing else shows these as the newest.)
  const [sky, comet, bay, cloud] = Array.from({ length: 4 }, () => randomUUID());
  for (const [like, name] of [["astrophotos/astro-1", "astrophotos/astro-comet"], ["photos/photo-1", "photos/photo-cloud"]]) backend.files.set(`${name}.png`, backend.files.get(`${like}.png`));
  await db.query(
    `insert into albums (id, name, slug, kind, hidden) values ($1, 'Hidden sky', 'hidden-sky', 'astrophotos', true), ($2, 'Bay', 'bay', 'photos', false)`,
    [sky, bay]
  );
  await db.query(
    `insert into astrophotos (id, image_url, object_name, album_id, created_at)
     select $1, replace(image_url, 'astro-1', 'astro-comet'), 'Nameless comet', $2, '2020-01-01' from astrophotos where id = $3`,
    [comet, sky, ids.astro(1)]
  );
  await db.query(
    `insert into photos (id, image_url, caption, tags, album_id, created_at)
     select $1, replace(image_url, 'photo-1', 'photo-cloud'), 'Lonely cloud', '{bayweather}', $2, '2020-01-01' from photos where id = $3`,
    [cloud, bay, ids.photo(1)]
  );
  // A pin that everybody sees, with pictures that only some are for everybody.
  await db.query("update pins set photo_ids = $1 where id = $2", [[ids.photo(15), ids.photo(16), ids.astro(4), comet, ids.photo(1)], ids.pin(2)]);
  await db.query("insert into pins (body, type, position_x, position_y, position_z, note, removed_at) values ('earth', 'diary', 0, 1, 0, 'Thrown away', now())");

  const see = async (page, who = null) => (await fetch(site + page, { headers: headers(who) })).text();
  const ask = async (table, token) =>
    (await fetch(`${BACKEND}/rest/v1/${table}?select=*`, { headers: { apikey: ANON_KEY, authorization: `Bearer ${token}` } })).json();

  const SECRETS = {
    "a hidden photo": ["Only for me", "photo-15.png"],
    "a photo in a hidden album": ["In the secret album", "photo-16.png"],
    "a hidden astrophoto": ["Blurry test", "astro-4.png"],
    "an astrophoto in a hidden album": ["Nameless comet", "astro-comet.png"],
    "a hidden album": [">Secret<", "Hidden sky", "album/secret", "album/hidden-sky"],
    "a hidden pet": ["Shy", "hedgehog"],
    "a deleted pin": ["Thrown away"],
  };
  const where = Object.fromEntries(Object.keys(SECRETS).map((k) => [k, []]));
  const look = (text, place) => {
    for (const [what, words] of Object.entries(SECRETS)) if (words.some((w) => text.includes(w))) where[what].push(place);
  };
  const PAGES = [
    "/", "/photos", "/photos/album/cats", "/astronomy", "/explore", "/pets", "/meals", "/bio", "/blog",
    "/search?q=only", "/search?q=secret", "/search?q=blurry", "/search?q=comet", "/search?q=sky", "/search?q=hedge", "/search?q=thrown", "/sitemap.xml", "/blog/rss.xml",
    `/photos?photo=${ids.photo(16)}`, `/astronomy/photo/${comet}`, "/astronomy/album/hidden-sky",
  ];
  await Promise.all(PAGES.map(async (page) => look(await see(page), page)));
  // The database gives everybody who knows its address what the rules allow.
  for (const [who, token] of [["anybody", ANON_KEY], ["somebody signed in", backend.token("visitor")]]) {
    for (const table of ["photos", "astrophotos", "albums", "pets", "pins"]) look(JSON.stringify(await ask(table, token)).replaceAll('"name":"Secret"', ">Secret<"), `${table}, asked by ${who}`);
  }
  for (const [what, places] of Object.entries(where)) check(`visitors can't find ${what}`, !places.length, places);

  check("the admin still sees the photo in the hidden album", (await see("/photos/album/secret", "admin")).includes("In the secret album"));
  check("and the astrophoto", (await see(`/astronomy/photo/${comet}`, "admin")).includes("Nameless comet"));

  // Hiding an album takes its photos along, and showing it brings them back.
  const found = async () => (await see("/search?q=bayweather")).includes("Lonely cloud");
  const open = async () => (await see("/photos/album/bay")).includes("photo-cloud.png");
  check("a photo in a normal album can be found", (await found()) && (await open()));
  await db.query("update albums set hidden = true where id = $1", [bay]);
  check("not while the album is hidden", !(await found()) && !(await open()));
  await db.query("update albums set hidden = false where id = $1", [bay]);
  check("and again once the album is back", (await found()) && (await open()));
}
