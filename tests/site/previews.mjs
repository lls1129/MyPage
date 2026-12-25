// What people see in a chat when somebody shares a link to the site.

import fs from "node:fs";
import path from "node:path";
import { ids } from "../support/content.mjs";
import { eventually } from "../support/patience.mjs";
import { apps, previewOf } from "../support/preview.mjs";
import { OUTPUT } from "../support/site.mjs";

const GENERAL = "/opengraph-image";

export default async function ({ site, check, db }) {
  const photos = `${site}/photos`;
  const cats = `${photos}/album/cats`;
  /** A picture the way the site shows it: the finished one, else the original.
   *  (Other suites work as the admin meanwhile, whose browser makes them.) */
  const looks = async (table, id, newest = [table, id]) => {
    const url = async (column, [t, i]) => (await db.query(`select ${column} as url from ${t} where id = $1`, [i])).rows[0].url;
    return (table !== "pets" && (await url("rendered_url", [table, id]))) || url("image_url", newest);
  };
  const same = async (what, url, { picture, ...want }) => {
    let wrong;
    await eventually(async () => {
      const p = await previewOf(url);
      const all = { ...want, ...(picture ? { picture: await looks(...picture) } : {}) };
      wrong = Object.entries(all).filter(([k, v]) => p[k] !== v).map(([k, v]) => `${k}: “${p[k]}” instead of “${v}”`);
      return !wrong.length;
    }, 2000);
    check(`${what} shows its own picture and title`, !wrong.length, wrong);
  };

  await same("a photo", `${photos}?photo=${ids.photo(1)}`, {
    title: "Tea by the window · my world", tab: "Tea by the window · my world", text: "little moments, kept here", picture: ["photos", ids.photo(1)], size: "480x640", site: "my world", card: "summary_large_image",
  });
  await same("a photo with a date", `${photos}?photo=${ids.photo(4)}`, { title: "Moonrise over the hills · my world", text: "March 10, 2024", picture: ["photos", ids.photo(4)] });
  await same("a photo in an album", `${cats}?photo=${ids.photo(9)}`, { title: "Cat in the sun · my world", text: "from “Cats”", picture: ["photos", ids.photo(9)] });
  await same("the same photo without the album in its address", `${photos}?photo=${ids.photo(9)}`, { title: "Cat in the sun · my world", picture: ["photos", ids.photo(9)] });
  await same("a photo without a caption", `${cats}?photo=${ids.photo(11)}`, { title: "a photo from “Cats” · my world", text: "little moments, kept here", picture: ["photos", ids.photo(11)] });
  await same("an album", cats, { title: "Cats · my world", text: "4 photos, kept here", picture: ["albums", ids.albums.cats, ["photos", ids.photo(9)]] });
  await same("an astrophoto", `${site}/astronomy/photo/${ids.astro(1)}`, { title: "Orion Nebula · my world", text: "captured January 15, 2026", picture: ["astrophotos", ids.astro(1)] });
  await same("an astrophoto with a caption", `${site}/astronomy/photo/${ids.astro(2)}`, { title: "Andromeda · my world", text: "first light" });
  await same("an astrophoto whose caption only repeats its name", `${site}/astronomy/photo/${ids.astro(3)}`, { title: "Full Moon · my world", text: "from a slow album of the night sky" });
  await same("an album of astrophotos", `${site}/astronomy/album/moon`, { title: "Moon · my world", text: "1 astrophoto, kept here", picture: ["albums", ids.albums.moon, ["astrophotos", ids.astro(3)]] });
  await same("a pet", `${site}/pets/${ids.pets.miso}`, { title: "Miso · my world", text: "tabby", picture: ["pets", ids.pets.miso] });

  // A post without pictures: its title on a card.
  const post = await previewOf(`${site}/blog/staying-soft`);
  check("a post shows its title and summary", post.title === "On staying soft in a sharp year · my world" && post.text.startsWith("A short note about keeping kindness"), [post.title, post.text]);
  const open = async (url) => {
    // (The site says its real address, http://localhost:3000 here.)
    const r = await fetch(site + new URL(url).pathname + new URL(url).search);
    const body = Buffer.from(await r.arrayBuffer());
    return { status: r.status, type: r.headers.get("content-type"), width: body.readUInt32BE(16), height: body.readUInt32BE(20), bytes: body.length, body };
  };
  const card = await open(post.picture);
  fs.writeFileSync(path.join(OUTPUT, "previews-card.png"), card.body);
  check("and a card made for it", post.picture.includes("/blog/staying-soft/opengraph-image") && card.status === 200 && card.type === "image/png" && `${card.width}x${card.height}` === "1200x630" && card.bytes < 600_000, [post.picture, card.status, card.type, card.width, card.bytes]);

  // Everything else: the page's own title with the general picture.
  for (const [page, title] of [["/", "my world ✿"], ["/photos", "photos · my world"], ["/bio", "bio · my world"], ["/meals", "meals · my world"], ["/blog", "blog · my world"]]) {
    const p = await previewOf(site + page);
    check(`${page} has its own title and the general picture`, p.title === title && !!p.text && new URL(p.picture ?? site).pathname === GENERAL && p.card === "summary_large_image", [p.title, p.text, p.picture]);
  }
  const general = await open((await previewOf(site)).picture);
  check("the general picture loads", general.status === 200 && general.width === 1200 && !general.body.equals(card.body), [general.status, general.width]);
  check("titles are the same for X", post.twitter[0] === post.title && post.twitter[1] === post.picture, post.twitter);
  const robots = await (await fetch(`${site}/robots.txt`)).text();
  check("the pictures may be fetched", !/Disallow: \/(_next|photos|blog|opengraph)/.test(robots), robots);

  for (const app of apps) {
    const p = await previewOf(`${photos}?photo=${ids.photo(9)}`, app);
    check(`${app} finds it all at the start of the page`, p.title === "Cat in the sun · my world" && !!p.picture?.endsWith("photo-9.png"), [p.title, p.picture]);
  }

  // What visitors may not see must not show in a preview either.
  await db.query("insert into blog_posts (slug, title, excerpt, body, published) values ('preview-draft', 'Nobody knows', 'not yet', 'still writing', false)");
  await db.query("insert into photos (id, image_url, caption, removed_at) select $1, replace(image_url, 'photo-1.png', 'photo-gone.png'), 'Thrown away', now() from photos where id = $2", [ids.photo(90), ids.photo(1)]);
  for (const [what, url, words] of [
    ["a hidden photo", `${photos}?photo=${ids.photo(15)}`, ["Only for me", "photo-15.png"]],
    ["a deleted photo", `${photos}?photo=${ids.photo(90)}`, ["Thrown away", "photo-gone.png"]],
    ["a photo in a hidden album", `${photos}?photo=${ids.photo(16)}`, ["In the secret album", "photo-16.png"]],
    ["a hidden album", `${photos}/album/secret`, ["Secret", "photo-16.png"]],
    ["a hidden album with a photo", `${photos}/album/secret?photo=${ids.photo(16)}`, ["In the secret album", "photo-16.png"]],
    ["a hidden astrophoto", `${site}/astronomy/photo/${ids.astro(4)}`, ["Blurry test", "astro-4.png"]],
    ["a hidden pet", `${site}/pets/${ids.pets.shy}`, ["Shy", "hedgehog"]],
    ["a draft", `${site}/blog/preview-draft`, ["Nobody knows", "not yet"]],
  ]) {
    const p = await previewOf(url);
    const found = words.filter((w) => p.html.includes(w));
    check(`${what} gives nothing away`, !found.length && new URL(p.picture ?? site).pathname === GENERAL, [found, p.title, p.picture]);
  }
  const draft = await fetch(`${site}/blog/preview-draft/opengraph-image`);
  check("nor does the card of a draft", draft.status === 404, draft.status);
  await db.query("delete from photos where id = $1", [ids.photo(90)]);
  await db.query("delete from blog_posts where slug = 'preview-draft'");
}
