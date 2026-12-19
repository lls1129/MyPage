# my world ✿

A personal website: photos, astronomy, an Earth + Moon explorer, a blog,
a meal picker, pets and a divination corner. Pastel and soft on the
outside; Next.js + Supabase on the inside. The design language (palette,
type, motifs) lives in `../design-brief.md`.

- **Next.js 16** (App Router, Turbopack) + **React 19.2** + **Tailwind v4**
  (theme tokens in `app/globals.css` `@theme`, no tailwind config file)
- **Supabase**: Postgres + Row Level Security, Storage, email-code auth
- **three.js / react-three-fiber** for `/explore`; **SunCalc**,
  **astronomy-engine** and **satellite.js** for `/astronomy`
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

**Storage:** two public buckets, `photos` and `astrophotos`.

**Admin sign-in:** `/login` emails a 6-digit code (not a magic link —
mail scanners pre-open links and burn them). The Supabase email
template must include `{{ .Token }}`.

Checks before pushing:

```bash
npx tsc --noEmit -p .   # types
npm run build           # production build
```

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
  upload-utils.ts           EXIF, HEIC/TIFF → JPEG, place tags
  image-url.ts              resized image URLs (see below)
supabase/migrations/        numbered SQL, applied by hand
content/blog/               MDX posts + posts.ts manifest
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
- **Uploads** never stream through the server (Vercel caps bodies at
  ~4.5 MB): a server action signs an upload URL, the browser uploads
  straight to Storage (after `toWebSafeImage`, which turns HEIC/TIFF into
  JPEG), then a second action inserts the row.
- **Images shown to visitors** go through `optimizedSrc` /
  `optimizedSrcSet` (`lib/image-url.ts`) → `/_next/image`. Allowed hosts
  are listed in `next.config.ts` `images.remotePatterns`.
- **Modals** render with `createPortal(…, document.body)` and lock scroll
  with `lockBodyScroll()` (ref-counted) in a mount-only effect.
- **Site-wide switches** (explorer pin mode, grid sort order, meal list
  visibility…) live in the `app_settings` table (`lib/supabase/settings.ts`).
- **Styles / themes** (`lib/theme.ts`, `app/components/theme/`): the 🎨
  picker in the nav sets a colour theme, handwriting + body font, corners
  and an ambient effect. Visitors' picks live in `mw_*` cookies (so the
  server renders the right look on first paint); the admin's "make this
  the site default" stores `site_style` in `app_settings`. A theme is just
  new values for the palette CSS variables in `app/globals.css`
  (`html[data-theme=…]`). To add one: add it to `THEMES` and add a
  `html[data-theme="<id>"]` block. Add `theme-keep` to anything that must
  keep its real colours in the dark theme (photo frames, the editor).
- **“new ✦” tab** (temporary, `app/whats-new/`): a tour page where the
  recent additions can be tried in place. The admin hides / shows it for
  everyone from the strip on that page or the card on `/admin` (setting
  `whats_new_tab`; hidden = visitors get a 404, the admin can still open
  it). To retire it for good, follow the list at the top of
  `app/whats-new/page.tsx`.
- **Keyboard**: ⌘K / Ctrl+K or `/` opens the quick-jump palette
  (`app/components/ui/CommandPalette.tsx`); in the photo viewer, space
  plays / pauses the slideshow.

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
   -- writes go through the service-role client (bypasses RLS)
   ```

   Run it in the SQL editor.

2. **Reads** — `lib/supabase/music.ts`: copy `lib/supabase/pets.ts`
   (`listPets` / `listAllPetsAsAdmin` / `getPet`). Keep its error
   classifier so a missing table returns `{ kind: "schema-missing" }`.

3. **Page** — `app/music/page.tsx`:

   ```tsx
   import { PageShell } from "../components/PageShell";
   export const dynamic = "force-dynamic";
   export default async function MusicPage() {
     const admin = await getCurrentAdmin();
     const result = admin ? await listAllMusicAsAdmin() : await listMusic();
     return (
       <PageShell>
         <header className="mt-2">
           <p className="label text-lavender-600 mb-2">music ✦</p>
           <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none">
             on repeat
           </h1>
         </header>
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

7. **Check**: `npx tsc --noEmit -p .`, `npm run build`, try it at phone
   width (375 px) — no sideways scrolling, tap targets ≥ 24 px.

---

## Deploying

Vercel builds every push to `main`.

1. Vercel → Project → Settings → **Environment Variables**: add the four
   values from the table above (Production + Preview).
2. Run any new migrations in Supabase **before** pushing code that uses
   them.
3. Image optimization runs on Vercel automatically (thumbnails are cached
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
   records above. On Cloudflare set them to **DNS only** (grey cloud) at
   first.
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
