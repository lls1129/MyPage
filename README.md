# my world ✿

A personal website: photos, astronomy, an Earth + Moon explorer, a blog,
a meal picker, pets (and a virtual one), a camera with filters, a divination corner and twelve small games. Pastel and soft on the
outside; Next.js + Supabase on the inside. The design language (palette,
type, motifs) lives in `../design-brief.md`.

- **Next.js 16** (App Router, Turbopack) + **React 19.2** + **Tailwind v4**
  (theme tokens in `app/globals.css` `@theme`, no tailwind config file)
- **Supabase**: Postgres + Row Level Security, Storage, email-code auth
- **three.js / react-three-fiber** for `/explore`; **SunCalc**,
  **astronomy-engine** and **satellite.js** for `/astronomy`
- **mediabunny** (cuts videos) and **client-zip** (packs backups), both only
  in the admin's browser
- Hosted on **Vercel**; pushing to `main` deploys

> Next 16 differs from older docs you may remember (async `params`,
> `proxy.ts` instead of middleware, `images.qualities` required…).
> Check `node_modules/next/dist/docs/` before guessing — see `AGENTS.md`.

---

## Run it locally

```bash
npm install
cp .env.example .env.local     # fill in the four values
npm run dev                    # http://localhost:3000
```

| Variable | Where it comes from | Exposed to browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same page, `anon` key (RLS protects data) | yes |
| `SUPABASE_SERVICE_ROLE_KEY` | same page, `service_role` key | **no — server only** |
| `ADMIN_EMAIL` | the one email allowed to sign in to `/admin` | no |

**Database:** run every file in `supabase/migrations/` in order
(`0001_…` → latest) in Supabase → SQL Editor. Each is safe to re-run.
Pages detect a missing table and show a "run migration NNNN" hint
instead of crashing. Optional seed data: `supabase/seed_*.sql`.

**Storage:** three public buckets, `photos`, `astrophotos` and `videos`.
`0036_videos.sql` makes those that aren't there.

**Admin sign-in:** `/login` emails a 6-digit code (not a magic link —
mail scanners pre-open links and burn them). The Supabase email
template must include `{{ .Token }}`.

Checks before pushing (Google Chrome has to be installed):

```bash
npm test                          # everything, one or two minutes
npm test -- --only=photos --list  # one part, with every single check
```

`npm test` builds the site and uses it like a person would, in a real
browser, against a made-up database in memory (`tests/`). It can't reach
the real Supabase project. Pictures of failures land in `tests/output`.
On a computer that is busy with other things it takes longer, but the
result is the same.

---

## How the code is organised

```
app/
  <section>/page.tsx        one folder per section (photos, astronomy, …)
  <section>/admin-actions.ts  "use server" mutations for that section
  components/               shared UI (PageShell, TopNav, editors, grids)
  components/home/          homepage tiles + strips
  admin/                    upload pages + shared admin actions
  search/                   site-wide search behind the homepage box
lib/
  supabase/<thing>.ts       typed reads (public + admin variants)
  astronomy/, meals/, …     domain logic, no React
  games/                    the rules of the games, and best results
  pet/                      the rules of the virtual pet, and where it's kept
  camera/                   the camera's colors, effects and frames, no React
  music.ts, song-file.ts    what the player plays; making songs ready for it
  upload-utils.ts           EXIF, HEIC/TIFF → JPEG, place tags
  image-url.ts              resized image URLs (see below)
  video.ts                  cutting videos and making them smaller
  backup.ts, restore.ts     the ZIP: packing it, and bringing things back
public/globe/1/             maps, stars and names of the globe
scripts/globe/              how those were made
public/face/1/              finds faces and people for the camera (not ours)
public/music/1/             the six tunes
scripts/music/              the same tunes as notes, and what plays them
supabase/migrations/        numbered SQL, applied by hand
content/blog/               the first post, for when there is no posts table
tests/                      automatic checks (`npm test`)
```

Conventions worth keeping:

- **Every page** renders inside `<PageShell>` (nav, footer, page
  transition). Pages that read per-request data export
  `dynamic = "force-dynamic"`.
- **Reads** go through `lib/supabase/*.ts`. Visitors use the anon client,
  so RLS hides hidden/removed rows; admin views use the service-role
  client (`createAdminClient`) to also see hidden rows.
- **Writes** are server actions that call `await requireAdmin()` first,
  write with the service-role client, then `revalidatePath(...)`.
  Return `{ ok: true } | { ok: false, error }` rather than throwing.
- **Admin pages** (`app/admin/**`) start with `await requireAdminPage()`:
  a page can't count on the layout around it or on `proxy.ts`.
  (`tests/unit/admin-only.test.mjs` fails when a page or an action
  forgets its check.)
- **Uploads** never stream through the server (Vercel caps bodies at
  ~4.5 MB): a server action signs an upload URL, the browser uploads
  straight to Storage (after `toWebSafeImage`, which turns HEIC/TIFF into
  JPEG), then a second action inserts the row.
- **Videos** are photos with a film (`photos.video_url`): `image_url` is a
  still from it, so everything that shows photos works with them too.
  `lib/video.ts` cuts the film and turns it into an MP4 in the admin's
  browser, without the place, the date and the phone that are written in
  the original. At most five minutes and 47 MB, because Supabase's free
  plan takes no file over 50 MB. Copies share one film; it goes with the
  last of them.
- **Images shown to visitors** go through `optimizedSrc` /
  `optimizedSrcSet` (`lib/image-url.ts`) → `/_next/image`. Allowed hosts
  are listed in `next.config.ts` `images.remotePatterns`.
- **Games** (`/games`): the rules are in `lib/games/`, without React, and
  the tests play them. `lib/games/list.ts` names them for the menu, the
  search and the home page; to add one, give it a line there, a picture in
  `app/games/pictures.tsx` and a folder `app/games/<slug>` whose page uses
  `GamePage` and `Frame`. `Frame` puts the board where there's room and
  `.game-board` makes it as big as fits without scrolling, on any screen.
  `useKeys` and `useSwipes` are for keys and fingers. What somebody reaches
  stays in their own browser (`keepBest`); nothing is sent anywhere.
- **The virtual pet** (`/pets/yours`): each visitor has their own, kept in
  their browser (`mw_pet`), so there is no table for it. The rules are in
  `lib/pet/pet.ts` (without React, tested), what can be eaten, worn and found
  in `lib/pet/things.ts`. A new thing needs a line there and a drawing in
  `app/pets/yours/things-drawn.tsx` or `room.tsx`. `readPet` puts right
  whatever was kept or comes in a link; the link carries the pet after the
  "#", which no server gets to see.
- **Music**: the button in the lower left corner (`app/components/music`)
  sits in the root layout, so a song plays on while somebody goes from page
  to page. Nothing ever starts by itself, and the player is only fetched
  when it's wanted. The six tunes were written for this site, so nobody
  else has rights to them. The admin's own songs (`/admin/music`) are
  turned into AAC in the browser, without the names and notes in the file,
  and lie as `music/….mp4` in the `videos` bucket; the list is in
  `app_settings`.
- **Modals** render with `createPortal(…, document.body)` and lock scroll
  with `lockBodyScroll()` (ref-counted) in a mount-only effect.
- **Site-wide switches** (explorer pin mode, grid sort order, meal list
  visibility…) live in the `app_settings` table (`lib/supabase/settings.ts`).
  So does everything on the bio page (`lib/bio.ts`, edited at `/admin/bio`)
  and the order of the albums (“arrange”, `albumOrderKey`).
- **Deleting** a photo, astrophoto, pet, post or pin only stamps it with
  `removed_at`. `/admin/deleted` brings it back or deletes it for good;
  files are removed only then, and only when nothing else uses them
  (`filesStillInUse` in `lib/supabase/pictures.ts`). Tell the admin with
  `announceDeleted(…)`, which shows the note with “undo”.
- **Versions of a photo** are simply several photos with the same
  `image_url` (`lib/versions.ts`); “make a copy” adds one. Uploading the
  same file twice is fine too: that gives two separate originals.
- **Dates** of photos are days in the site's own time zone, whoever looks:
  use `lib/photo-date.ts`, never `toLocaleDateString`. Times of day and
  durations are written by `lib/clock.ts`.
- **Blog posts** are Markdown in the `blog_posts` table, written at
  `/admin/blog`. Text is rendered by `app/components/Markdown.tsx`, which
  lets no HTML through. Pictures in it are files of their own (folders
  `blog/` and `bio/`), copied when they come from “my photos”: photo and
  post can each be changed or deleted without the other noticing.
  A **video** is written like a picture whose address ends in `.mp4`, with
  its length as a third number (`#1280x720x34`). Its still is found by name
  (`stillOf` in `lib/blog.ts`): `videos/blog/X.mp4` → `photos/blog/X.jpg`.
  One from “my photos” isn't copied, only its still is; the film stays as
  long as the album or a post needs it (`removeUnusedFilms`).
- **A post with a set time** (`publish_at`) is a published one that the
  database keeps from visitors until then (the rule on `blog_posts`, 0037),
  so nothing has to run at that moment. It works everywhere because no page
  is stored ready-made; whoever adds caching has to think of it.
- **Comments, hearts and wishes** are the only things visitors can write.
  All go through server actions, never straight to the database, and each
  has its limits per connection there. Comments (`app/blog/actions.ts`) and
  wishes (`app/wishes/actions.ts`) are plain text and wait for the admin's
  yes (`/admin/comments`); what they share is in `lib/visitors.ts`. Of who
  wrote one, only the name they typed and a scrambled sign for the
  connection are kept. It changes every day (`lib/reader.ts`) and is wiped
  after one. Visitors can't read the sign, the hearts table or what waits.
- **Wishes** (`/wishes`, 0038) float in a drawn night sky. Where each one is
  follows from its id (`floats` in `lib/wishes.ts`), so nothing about places
  is stored; twenty fit at once, the others take turns. A new shape needs a
  name in `SHAPES` and a drawing in `app/wishes/Light.tsx`.
- **The camera** (`/camera`, `lib/camera/`) keeps its promise that pictures
  stay on the device: nothing in there may send one anywhere, and its tests
  check that. All there is to choose from is listed in `looks.ts`. A theme is
  a line of numbers there, which `gl.ts` turns into colors. An effect for
  faces is a line there and a drawing in `wears.ts`, in hundredths of a face;
  `air.ts` has what drifts by and what can be behind somebody, `frames.ts`
  the frames. Drawings follow from the time alone, so the photo has what was
  on the screen. Touch-ups never change the shape of a face or how light its
  skin is. `sky.ts` finds the sky from the top edge down.
- **`public/face/1/`** is Google's MediaPipe (`@mediapipe/tasks-vision`
  0.10.35, Apache 2.0) with its models for faces and people: 15 MB, about 7
  on the way, and only fetched once somebody chooses something that needs it.
  Don't simply update it: later versions (1.0.1 is one) report to Google how
  they're used, and a test refuses that. A changed file needs a new folder
  (`2`), named in `lib/camera/face.ts`.
- **Pins** on the globe hold photos and astrophotos alike (`photo_ids`;
  read them with `picturesOn` in `lib/supabase/pins.ts`). Their pictures
  can be chosen on the globe, or the other way round: select pictures,
  “globe…”.
- **The globe** (`app/explore/globe/`) starts with a tiny map that is part
  of the code, then loads sharper ones as one comes closer
  (`app/explore/surfaces.ts`). Browsers keep `public/globe/1/` for a year,
  so a changed file needs a new folder (`2`), named in `surfaces.ts`,
  `FeaturedExplorerTile.tsx`, `lib/astronomy/constellations.ts` and
  `scripts/globe/zodiac.mjs`. Without its maps, or without WebGL, the page
  still works, and so must whatever is added to it.
- **What a spot is called** comes from its time zone, which the weather
  service knows (`lib/places.ts`, `lib/place-names.ts`); right at a border
  that can be the neighbour. When nobody answers there is no name, and
  never a guess.
- **Searching for a place** asks OpenStreetMap from the admin's browser
  (`app/explore/spots.ts`). Their rules: only when somebody presses a
  button, not while they type, and “© OpenStreetMap” has to be visible.
- **Hidden albums** take their pictures along. The database decides that
  (rules on `photos` and `astrophotos`, 0034), so a page that reads as the
  visitor can't get it wrong.
- **Link previews** (what a chat shows for a shared link) take each page's
  `title` and `description` and the general picture. For a page with a
  picture of its own, return `linkPreview(…)` (`lib/preview.ts`) from
  `generateMetadata`, and load the data once for both with `cache()`.
- **Backup** (`/admin/backup`): the admin's browser packs every table and
  every picture into one ZIP. A new table has to be added to
  `BACKUP_TABLES` in `lib/backup.ts` (a test reminds you), and pictures it
  uses to `filesIn`, which gives them a folder and a readable name.
  Saving the file is the last thing the page does: while an iPhone asks
  whether to download, a page can't reach its site, and Next.js starts it
  over if it is loading something just then.
- **Bringing things back** (same page, `lib/restore.ts`) compares such a ZIP
  with the site and offers what the site no longer has. It only ever adds:
  what is there stays as it is. A new table also goes into `ORDER`, after
  the tables it refers to (a test reminds you of that as well).
- **The icon** is `app/icon.svg`. `app/favicon.ico` is the same flower for
  older programs; `app/apple-icon.png` and `public/icon-*.png` (named in
  `app/manifest.ts`) are for home screens, which cut the corners off.
- **How dark the sky is** comes from David Lorenz's light pollution atlas
  (`lib/astronomy/sky-brightness.ts`). He asks sites to show his numbers
  (mag/arcsec²) and not to turn them into Bortle classes; the Bortle menu
  is the visitor's own estimate.
- **Speed**: ask the database for everything a page needs at once
  (`Promise.all`), and load what only the admin needs on demand (such as
  `composer/LazyComposer.tsx`, `sendToStorage`). `tests/site/rounds.mjs`
  and `weight.mjs` fail when a page gets slower or heavier.
- **The top of a page** is a `<PageHeader>`, if it can be with a drawing
  from `app/components/drawings.tsx`. Small signs come from `Icon.tsx`
  rather than emoji, which look different on every system.
- **Signs in texts** (✦ ✿ → ✎ …) are a small font of the site's own,
  `app/fonts/signs.woff2`: devices draw them differently, and some don't
  have them. `app/fonts/make-signs.py` makes it, and says how to add a sign
  (a test tells when one is missing).
- **Text fields** need a `text-…` size. On phones `app/globals.css` makes
  the small ones 16 px, because an iPhone zooms in on anything smaller. It
  also gives date and time fields there a width and a little sign.
- **Long words** and addresses break by themselves (`app/globals.css`). In a
  flex row the text also needs `min-w-0`, and a grid `grid-cols-1`: without
  that the whole page gets wider than the phone.
- **Full screen on phones**: measure with `svh`, not `vh`, which counts what
  the browser's own bars cover. Something dark that fills the screen has a
  plain colour without `backdrop-blur` (Safari 26 colours its bars like it)
  and calls `darkBars()` (`lib/theme-client.ts`) for the other browsers.
- **The bottom edge**: a bar down there gets `ref={atTheBottom}`
  (`lib/bottom-edge.ts`), and small things float above it with
  `bottom: calc(1rem + var(--mw-bottom, 0px))`. A `sticky` bar that is part
  of a page gets `data-bar`: "back to top" stays away from it.
- **Colours**: use only the shades that `app/globals.css` defines
  (`tests/unit/palette.test.mjs` checks it). Tailwind has more of its own,
  but those stay as they are when somebody picks another theme.
- **The photo editor** draws with `lib/compose/render.ts`, on screen and for
  the saved picture alike. `LookPicker` uses it too, for the filters and
  frames shown on the photo itself.
- **Styles / themes** (`lib/theme.ts`, `app/components/theme/`): the palette
  button in the nav sets a colour theme, handwriting + body font, corners
  and an ambient effect. Visitors' picks live in `mw_*` cookies (so the
  server renders the right look on first paint); the admin's "make this
  the site default" stores `site_style` in `app_settings`. A theme is just
  new values for the palette CSS variables in `app/globals.css`
  (`html[data-theme=…]`). To add one: add it to `THEMES` and add a
  `html[data-theme="<id>"]` block. Add `theme-keep` to anything that must
  keep its real colours in the dark theme (photo frames, the editor), and
  `night` to panels that are navy in every theme.
- **“new ✦” tab** (temporary, `app/whats-new/`): a tour page where the
  recent additions can be tried in place. The admin hides / shows it for
  everyone from the strip on that page or the card on `/admin` (setting
  `whats_new_tab`; hidden = visitors get a 404, the admin can still open
  it). To retire it for good, follow the list at the top of
  `app/whats-new/page.tsx`.
- **Keyboard**: ⌘K / Ctrl+K or `/` opens the quick-jump palette
  (`app/components/ui/CommandPalette.tsx`); in the photo viewer, space
  plays / pauses the slideshow, or the video that is open. A finger browses
  there by swiping (`app/photos/useSwipe.ts`).

---

## Adding a new section (template)

Say you want a **/music** page.

1. **Table** — add `supabase/migrations/00NN_music.sql`:

   ```sql
   create table if not exists music (
     id uuid primary key default gen_random_uuid(),
     title text not null,
     note text default '' not null,
     image_url text,
     hidden boolean default false not null,
     sort_order numeric default 0 not null,
     created_at timestamptz default now() not null
   );
   alter table music enable row level security;
   drop policy if exists music_public_read on music;
   create policy music_public_read on music
     for select to anon, authenticated using (hidden = false);
   -- Supabase doesn't open new tables by itself (since October 2026).
   -- Writes go through the service-role client, which bypasses RLS.
   grant select on music to anon, authenticated;
   grant all on music to service_role;
   ```

   Run it in the SQL editor, and add the table to `BACKUP_TABLES` in
   `lib/backup.ts` and to `ORDER` in `lib/restore.ts`.

2. **Reads** — `lib/supabase/music.ts`: copy `lib/supabase/pets.ts`
   (`listPets` / `listAllPetsAsAdmin` / `getPet`). Keep its error
   classifier so a missing table returns `{ kind: "schema-missing" }`.

3. **Page** — `app/music/page.tsx`:

   ```tsx
   import { PageHeader } from "../components/PageHeader";
   import { PageShell } from "../components/PageShell";
   export const dynamic = "force-dynamic";
   export default async function MusicPage() {
     const admin = await getCurrentAdmin();
     const result = admin ? await listAllMusicAsAdmin() : await listMusic();
     return (
       <PageShell>
         <PageHeader label="music ✦" title="on repeat" intro="what i listen to" />
         {/* schema-missing → show the migration hint; else your grid */}
       </PageShell>
     );
   }
   ```

   Dynamic routes take `props: PageProps<"/music/[id]">` and
   `await props.params` (run `npx next typegen` after adding one).

4. **Admin writes** — `app/music/actions.ts` with `"use server"`,
   `requireAdmin()`, service-role client, `revalidatePath("/music")`.
   For images reuse `signPhotoUpload` + `toWebSafeImage` (see
   `app/pets/PetsGrid.tsx` for a compact example).

5. **Nav** — add `{ href: "/music", label: "music" }` to `NAV` in
   `app/components/TopNav.tsx` (desktop pills + mobile drawer share it).

6. **Optional extras**
   - Homepage tile: add a component in `app/components/home/` and place
     it in `HomeGrid.tsx`.
   - Search: add a block to `app/search/page.tsx` (load the public list,
     match with `m(...)`, render a `Group`).
   - Images: render with `optimizedSrc(url, width)`.

7. **Check**: add the page to `PAGES` in `tests/site/pages.mjs` and to the
   limits in `weight.mjs` and `rounds.mjs`, run `npm test`, and try it at
   phone width (375 px) — no sideways scrolling, tap targets ≥ 24 px.

---

## Where the maps, the stars and the rest come from

| What | From | Terms |
|---|---|---|
| Earth by day, city lights | NASA Blue Marble and Black Marble (2016), through [GIBS](https://nasa-gibs.github.io/gibs-api-docs/) | free to use; NASA and GIBS want to be named, which `/explore` does |
| Clouds | [NASA Blue Marble](https://science.nasa.gov/earth/earth-observatory/collections/blue-marble/) | same |
| Moon, its colours and heights | NASA's Scientific Visualization Studio, [CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/) | same |
| Milky Way | NASA's Scientific Visualization Studio, [Deep Star Maps 2020](https://science.nasa.gov/svs/deep-star-maps-2020/) | same |
| Stars | Yale Bright Star Catalogue, 5th edition | free to use |
| Lines of the constellations | [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn | BSD; `sky-license.txt` has to stay beside `sky.json` |
| Countries, cities, borders | [Natural Earth](https://www.naturalearthdata.com/) | public domain |
| Places that are searched for | OpenStreetMap | “© OpenStreetMap” has to be visible |
| How dark the sky is | David Lorenz's light pollution atlas | see above |
| Weather | Open-Meteo | named on `/astronomy` |

`scripts/globe/` makes all files in `public/globe/1/` from the originals
(about 130 MB; Python with NumPy and Pillow, and ffmpeg for the Milky Way):

```bash
bash scripts/globe/fetch.sh ~/globe-sources
python3 -I scripts/globe/maps.py ~/globe-sources public/globe/1
python3 -I scripts/globe/names.py ~/globe-sources public/globe/1
python3 -I scripts/globe/stars.py ~/globe-sources public/globe/1
python3 -I scripts/globe/home.py public/globe/1 public/globe/1/home   # the earth on the home page
```

(`earth-day-tiny` and `moon-tiny` belong into `app/explore/surfaces.ts`, not
into the folder; `scripts/globe/zodiac.mjs` draws the twelve signs for
`/divination`, `scripts/globe/shapes.mjs` the constellations for the game
“star shapes”, both from the files that are there.)

`scripts/music/` makes the tunes in `public/music/1/` from notes (on a Mac,
whose `afconvert` packs them):

```bash
node scripts/music/make.mjs                     # all of them
node scripts/music/make.mjs first-cup --wav=/tmp/tunes   # one, and as it was before packing
```

`tunes.mjs` has the notes, `instruments.mjs` what they're played on. Browsers
keep the files for a year: after a change, put them into `public/music/2/`
and adjust the path in `lib/music.ts`.

---

## Deploying

Vercel builds every push to `main`.

1. Vercel → Project → Settings → **Environment Variables**: add the four
   values from the table above (Production + Preview).
2. Run any new migrations in Supabase, best **before** pushing code that
   uses them, and raise `LAST_RUN` in `tests/before-sql/before.mjs`. (Until
   they have been run, that suite checks that the site works without them.)
3. Every push runs `npm test` on GitHub (`.github/workflows/checks.yml`).
   To have Vercel wait for it: Project → Settings → Build and Deployment →
   **Deployment Checks** → Add Checks → GitHub → `checks`. A push to `main`
   is then built as always, but the old version stays online until the
   checks have passed. (“Force Promote” on the deployment skips them.)
4. Image optimization runs on Vercel automatically (thumbnails are cached
   for 31 days; storage file names never change).

### Connecting your own domain

1. Vercel → Project → Settings → **Domains** → add `yourdomain.com` and
   `www.yourdomain.com` (let Vercel redirect one to the other).
2. Vercel then shows the exact DNS records to create. Use **those
   values**; they usually look like:

   | Type | Name | Value |
   |---|---|---|
   | `A` | `@` (apex) | the IP Vercel shows (commonly `76.76.21.21`) |
   | `CNAME` | `www` | the target Vercel shows (e.g. `cname.vercel-dns.com`) |

3. At your registrar (Namecheap, Porkbun, Cloudflare, Google/Squarespace
   Domains, GoDaddy…): open the domain's **DNS settings**, delete any
   default parking `A`/`CNAME` records for `@` and `www`, and add the two
   records above. On Cloudflare set them to **DNS only** (grey cloud), and
   leave them so: behind its proxy all visitors seem to come from the same
   few places, and the limits for comments and hearts would hit everybody.
4. Wait for Vercel's Domains page to show "Valid Configuration"
   (minutes, sometimes a few hours). HTTPS certificates are automatic.
5. Supabase → Authentication → **URL Configuration**: set **Site URL** to
   `https://yourdomain.com` and add it to the redirect allow list, so
   auth emails and callbacks point at the new domain.
6. Vercel → Settings → **Environment Variables**: set
   `NEXT_PUBLIC_SITE_URL=https://yourdomain.com` and redeploy, so the
   sitemap, RSS feed and link previews use the new domain (until then
   they use the `*.vercel.app` production URL).

Alternative: move the domain's nameservers to Vercel
(`ns1.vercel-dns.com`, `ns2.vercel-dns.com`) and Vercel manages all
records — simpler, but any email (MX) records must then be re-created in
Vercel.
