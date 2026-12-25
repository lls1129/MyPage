// The made-up site content every test starts from.

import { picture } from "./pictures.mjs";

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const ids = {
  albums: { cats: uuid(101), travels: uuid(102), secret: uuid(103), moon: uuid(104), workshop: uuid(105), nebulae: uuid(106), attic: uuid(107), darkroom: uuid(108) },
  photo: (n) => uuid(200 + n),
  astro: (n) => uuid(300 + n),
  pets: { miso: uuid(401), shy: uuid(402), mochi: uuid(403) },
  meals: (n) => uuid(500 + n),
  pin: (n) => uuid(600 + n),
};

/** Today's date some years ago, in the site's home time zone. */
export function yearsAgo(years) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value])
  );
  return `${Number(p.year) - years}-${p.month}-${p.day}`;
}

const COLOURS = [
  [[212, 83, 126], [250, 199, 117]],
  [[83, 74, 183], [159, 225, 203]],
  [[15, 110, 86], [250, 238, 218]],
  [[153, 53, 86], [206, 203, 246]],
  [[186, 117, 23], [251, 234, 240]],
  [[38, 33, 92], [237, 147, 177]],
];

export async function addContent(db, backend, origin) {
  const put = (bucket, name, options) => {
    backend.files.set(`${bucket}/${name}`, { body: picture(options), type: "image/png" });
    return `${origin}/storage/v1/object/public/${bucket}/${name}`;
  };
  const insert = async (table, rows) => {
    for (const row of rows) {
      const cols = Object.keys(row);
      await db.query(
        `insert into ${table} (${cols.map((c) => `"${c}"`).join(", ")})
         select ${cols.map((c) => `"${c}"`).join(", ")} from json_populate_record(null::${table}, $1::json)`,
        [JSON.stringify(row)]
      );
    }
  };

  await insert("albums", [
    { id: ids.albums.cats, name: "Cats", slug: "cats", kind: "photos", created_at: "2026-05-01T10:00:00Z" },
    { id: ids.albums.travels, name: "Travels", slug: "travels", kind: "photos", created_at: "2026-05-02T10:00:00Z" },
    { id: ids.albums.secret, name: "Secret", slug: "secret", kind: "photos", hidden: true, created_at: "2026-05-03T10:00:00Z" },
    { id: ids.albums.moon, name: "Moon", slug: "moon", kind: "astrophotos", created_at: "2026-05-04T10:00:00Z" },
    // Albums for tests that change things, so the others don't notice.
    { id: ids.albums.workshop, name: "Workshop", slug: "workshop", kind: "photos", created_at: "2026-05-05T10:00:00Z" },
    { id: ids.albums.attic, name: "Attic", slug: "attic", kind: "photos", created_at: "2026-05-05T10:00:00Z" },
    { id: ids.albums.darkroom, name: "Darkroom", slug: "darkroom", kind: "photos", created_at: "2026-05-05T10:00:00Z" },
    { id: ids.albums.nebulae, name: "Nebulae", slug: "nebulae", kind: "astrophotos", created_at: "2026-05-06T10:00:00Z" },
  ]);

  // 1–8 uncategorized, 9–12 cats, 13–14 travels, 15 hidden, 16 in the hidden
  // album, 21–23 workshop, 24–26 attic, 27–29 darkroom.
  const photo = (n, extra = {}) => {
    const [width, height] = [[640, 480], [480, 640], [600, 600], [800, 450]][n % 4];
    const [from, to] = COLOURS[n % COLOURS.length];
    return {
      id: ids.photo(n),
      image_url: put("photos", `photo-${n}.png`, { width, height, from, to }),
      caption: "",
      tags: [],
      width,
      height,
      created_at: `2026-06-${String(30 - n).padStart(2, "0")}T18:00:00Z`,
      ...extra,
    };
  };
  await insert("photos", [
    photo(1, { caption: "Tea by the window", tags: ["home", "quiet"] }),
    photo(2, { caption: "Night market", tags: ["travel"], taken_at: "2025-11-02T03:30:00Z" }),
    photo(3, { tags: ["home"] }),
    photo(4, { caption: "Moonrise over the hills", tags: ["night"], taken_at: "2024-03-10T12:00:00Z" }),
    photo(5),
    photo(6),
    photo(7, { caption: "This day, two years back", taken_at: `${yearsAgo(2)}T20:00:00Z` }),
    photo(8),
    photo(9, { album_id: ids.albums.cats, caption: "Cat in the sun", tags: ["cat"] }),
    photo(10, { album_id: ids.albums.cats, tags: ["cat"] }),
    photo(11, { album_id: ids.albums.cats }),
    photo(12, { album_id: ids.albums.cats }),
    photo(13, { album_id: ids.albums.travels, caption: "Harbour" }),
    photo(14, { album_id: ids.albums.travels }),
    photo(15, { hidden: true, caption: "Only for me" }),
    photo(16, { album_id: ids.albums.secret, caption: "In the secret album" }),
    // A camera's exact time, late in the evening at home (the next day in UTC).
    photo(21, { album_id: ids.albums.workshop, caption: "Camera time", taken_at: "2025-11-02T03:30:17.250Z" }),
    ...["Undated one", "Undated two", "Undo me", "Delete me", "Delete me too", "Two looks", "Old looks", "Shared file"].map((caption, i) =>
      photo(22 + i, { album_id: ids.albums[i < 2 ? "workshop" : i < 5 ? "attic" : "darkroom"], caption })
    ),
  ]);

  const astro = (n, extra) => ({
    id: ids.astro(n),
    image_url: put("astrophotos", `astro-${n}.png`, { width: 640, height: 480, from: [14, 12, 40], to: [90, 80, 150] }),
    caption: "",
    width: 640,
    height: 480,
    created_at: `2026-05-1${n}T06:00:00Z`,
    ...extra,
  });
  await insert("astrophotos", [
    astro(1, { object_name: "Orion Nebula", telescope: "askar 71f", exposure_stack: "120 × 180s", taken_at: "2026-01-15T00:00:00Z" }),
    astro(2, { object_name: "Andromeda", caption: "first light" }),
    astro(3, { object_name: "Full Moon", caption: "Full Moon", album_id: ids.albums.moon }),
    astro(4, { object_name: "Blurry test", hidden: true }),
    astro(5, { object_name: "Rosette", album_id: ids.albums.nebulae, telescope: "askar 71f", taken_at: "2026-02-10T00:00:00Z" }),
    astro(6, { object_name: "Horsehead", album_id: ids.albums.nebulae }),
  ]);

  await insert("pins", [
    { id: ids.pin(1), body: "earth", type: "travel", position_x: -0.6, position_y: 0.58, position_z: -0.55, note: "Kyoto in spring", photo_ids: [ids.photo(13)] },
    { id: ids.pin(2), body: "earth", type: "diary", position_x: -0.42, position_y: 0.6, position_z: 0.68, note: "Home" },
    { id: ids.pin(3), body: "moon", type: "astronomy", position_x: 0.8, position_y: 0.3, position_z: 0.52, note: "Mare Imbrium" },
  ]);

  await insert(
    "meals",
    [
      ["miso butter udon", "silky and quick", "🍜", ["cozy", "quick"], "japanese"],
      ["shakshuka", "eggs in warm tomato", "🍳", ["bright"], "north african"],
      ["mushroom risotto", "slow stirring", "🍚", ["cozy"], "italian"],
    ].map(([name, tagline, glyph, moods, cuisine], i) => ({
      id: ids.meals(i + 1), name, tagline, glyph, moods, cuisine, time_minutes: 20 + i * 10,
      ingredients: ["salt", "butter"], ingredients_detail: ["a pinch of salt", "1 tbsp butter"], instructions: "cook it gently.",
      image_url: put("photos", `meal-${i + 1}.png`, { width: 300, height: 300, from: COLOURS[i][0], to: COLOURS[i][1] }),
    }))
  );

  await insert("pets", [
    { id: ids.pets.miso, name: "Miso", breed: "tabby", notes: "likes boxes", album_id: ids.albums.cats, image_url: put("photos", "pet-miso.png", { width: 400, height: 300 }), sort_order: 1 },
    { id: ids.pets.shy, name: "Shy", breed: "hedgehog", hidden: true, sort_order: 2 },
    { id: ids.pets.mochi, name: "Mochi", breed: "rabbit", image_url: put("photos", "pet-mochi.png", { width: 300, height: 300 }), sort_order: 3 },
  ]);
}
