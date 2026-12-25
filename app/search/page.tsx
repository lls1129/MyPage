import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";
import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../components/PageShell";
import { finishedOf } from "@/lib/compose/finished";
import { GAMES, type Game } from "@/lib/games/list";
import { matcher } from "@/lib/match";
import { listAlbums, withCovers, type AlbumWithCover } from "@/lib/supabase/albums";
import { listPhotos, type Photo } from "@/lib/supabase/photos";
import { listAstrophotos, type Astrophoto } from "@/lib/supabase/astrophotos";
import { listMeals, listExternalMeals, type Meal } from "@/lib/supabase/meals";
import { listPins, type Pin } from "@/lib/supabase/pins";
import { listPets, type Pet } from "@/lib/supabase/pets";
import { formatDate, type PostMeta } from "@/content/blog/posts";
import { searchablePosts } from "@/lib/supabase/posts";
import { PageHeader } from "../components/PageHeader";
import { Magnifier } from "../components/drawings";
import { PlaySign } from "../components/PlaySign";

export const metadata: Metadata = {
  title: "search · my world",
  description: "find a memory",
};

export const dynamic = "force-dynamic";

// Site-wide search behind the homepage "find a memory…" box. The
// libraries are small (≈100 rows each), so this loads the PUBLIC lists
// (RLS already hides hidden rows) and matches in memory: every word of
// the query must appear somewhere in an item's text (lib/match.ts). No
// admin-only content is ever searched.

const MAX_PER_GROUP = 24;

export default async function SearchPage(props: PageProps<"/search">) {
  const sp = await props.searchParams;
  const raw = typeof sp.q === "string" ? sp.q : Array.isArray(sp.q) ? sp.q[0] : "";
  const q = raw.trim().slice(0, 100);

  let albums: AlbumWithCover[] = [];
  let photos: Photo[] = [];
  let astro: Astrophoto[] = [];
  let meals: Meal[] = [];
  let pins: Pin[] = [];
  let pets: Pet[] = [];
  let blog: PostMeta[] = [];
  let games: Game[] = [];

  if (q) {
    const m = matcher(q);
    const [pr, ar, mr, ext, pinr, petr, posts, photoAlbums, astroAlbums] = await Promise.all([
      listPhotos(),
      listAstrophotos(),
      listMeals(),
      listExternalMeals().catch(() => [] as Meal[]),
      listPins(),
      listPets(),
      searchablePosts(),
      listAlbums("photos"),
      listAlbums("astrophotos"),
    ]);
    albums = [
      ...withCovers(photoAlbums.filter((a) => m(a.name)), pr.kind === "ok" ? pr.photos : []),
      ...withCovers(astroAlbums.filter((a) => m(a.name)), ar.kind === "ok" ? ar.astrophotos : []),
    ];
    photos = (pr.kind === "ok" ? pr.photos : []).filter((p) => m(p.caption, p.tags));
    astro = (ar.kind === "ok" ? ar.astrophotos : []).filter((a) =>
      m(a.object_name, a.caption, a.telescope, a.camera, a.location, a.processing)
    );
    const seen = new Set<string>();
    meals = [...(mr.kind === "ok" ? mr.meals : []), ...ext]
      .filter((x) => !seen.has(x.id) && (seen.add(x.id), true))
      .filter((x) =>
        m(x.name, x.tagline, x.cuisine, x.moods, x.ingredients, x.restaurant_name, x.restaurant_location)
      );
    pins = (pinr.kind === "ok" ? pinr.pins : []).filter((p) => p.note && m(p.note, p.type, p.body));
    pets = (petr.kind === "ok" ? petr.pets : []).filter((p) => m(p.name, p.breed, p.notes));
    games = GAMES.filter((g) => m(g.name, g.words, "game"));
    blog = posts.filter((p) => m(p.title, p.excerpt, p.tags, p.body));
  }

  const total = [albums, photos, astro, meals, pins, pets, blog, games].reduce((sum, list) => sum + list.length, 0);

  return (
    <PageShell>
      <PageHeader label="search ✦" title="find a memory" drawing={<Magnifier />}>
        <form action="/search" className="mt-4 flex gap-2 max-w-xl" role="search">
          <input
            name="q"
            type="search"
            defaultValue={q}
            placeholder="a place, a dish, a star…"
            aria-label="search"
            className="min-w-0 flex-1 bg-white border border-pink-100 rounded-pill px-4 py-2 text-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-200"
          />
          <button
            type="submit"
            className="lift rounded-pill bg-pink-200 text-white border border-pink-200 hover:border-pink-400 px-4 py-2 text-sm font-semibold"
          >
            search
          </button>
        </form>
        {q ? (
          <p className="text-sm text-ink/75 mt-3" role="status">
            {total === 0
              ? `nothing matched “${q}” — try a shorter word ✿`
              : `${total} result${total === 1 ? "" : "s"} for “${q}”`}
          </p>
        ) : (
          <p className="text-sm text-ink/75 mt-3">
            searches albums, photo captions + tags, astrophotos, blog posts,
            meals, pin notes, pets and games.
          </p>
        )}
      </PageHeader>

      {albums.length > 0 ? (
        <Group title="albums" count={albums.length}>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {albums.slice(0, MAX_PER_GROUP).map((a) => {
              const [base, what] = a.kind === "photos" ? ["/photos/album", "photo"] : ["/astronomy/album", "astrophoto"];
              return (
                <li key={a.id}>
                  <Row
                    href={`${base}/${encodeURIComponent(a.slug)}`}
                    title={a.name}
                    meta={`${a.count} ${what}${a.count === 1 ? "" : "s"}`}
                    thumb={finishedOf(a, a.cover_image_url)?.src}
                  />
                </li>
              );
            })}
          </ul>
        </Group>
      ) : null}

      {photos.length > 0 ? (
        <Group title="photos" count={photos.length}>
          <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
            {photos.slice(0, MAX_PER_GROUP).map((p) => (
              <li key={p.id}>
                <Link
                  href={`/photos?photo=${encodeURIComponent(p.id)}`}
                  className="lift relative block aspect-square rounded-sm overflow-hidden border border-pink-100 hover:border-pink-300"
                  title={p.caption || p.tags.join(", ")}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={optimizedSrc(p.rendered_url || p.image_url, 256)} alt={p.caption || ""} loading="lazy" className="w-full h-full object-cover" />
                  <PlaySign photo={p} small />
                </Link>
              </li>
            ))}
          </ul>
        </Group>
      ) : null}

      {blog.length > 0 ? (
        <Group title="blog" count={blog.length}>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {blog.map((p) => (
              <li key={p.slug}>
                <Row href={`/blog/${p.slug}`} title={p.title} meta={`${formatDate(p.date)} · ${p.readMinutes} min read`} body={p.excerpt} />
              </li>
            ))}
          </ul>
        </Group>
      ) : null}

      {astro.length > 0 ? (
        <Group title="astrophotos" count={astro.length}>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {astro.slice(0, MAX_PER_GROUP).map((a) => (
              <li key={a.id}>
                <Row href={`/astronomy/photo/${a.id}`} title={a.object_name || "untitled"} meta={[a.telescope, a.camera].filter(Boolean).join(" · ")} body={a.caption} thumb={a.rendered_url || a.image_url} />
              </li>
            ))}
          </ul>
        </Group>
      ) : null}

      {meals.length > 0 ? (
        <Group title="meals" count={meals.length}>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {meals.slice(0, MAX_PER_GROUP).map((x) => (
              <li key={x.id}>
                <Row href={`/meals?id=${encodeURIComponent(x.id)}`} title={x.name} meta={[x.cuisine, x.time_minutes ? `${x.time_minutes} min` : null, x.restaurant_name].filter(Boolean).join(" · ")} body={x.tagline} thumb={x.image_url} />
              </li>
            ))}
          </ul>
        </Group>
      ) : null}

      {pins.length > 0 ? (
        <Group title="pins" count={pins.length}>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {pins.slice(0, MAX_PER_GROUP).map((p) => (
              <li key={p.id}>
                <Row href={`/explore?pin=${encodeURIComponent(p.id)}`} title={p.note.length > 80 ? p.note.slice(0, 80) + "…" : p.note} meta={`${p.body} · ${p.type}`} />
              </li>
            ))}
          </ul>
        </Group>
      ) : null}

      {pets.length > 0 ? (
        <Group title="pets" count={pets.length}>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {pets.map((p) => (
              <li key={p.id}>
                <Row href={p.album_id ? `/pets/${p.id}` : "/pets"} title={p.name} meta={p.breed ?? ""} body={p.notes ?? ""} thumb={p.image_url} />
              </li>
            ))}
          </ul>
        </Group>
      ) : null}

      {games.length > 0 ? (
        <Group title="games" count={games.length}>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {games.map((g) => (
              <li key={g.slug}>
                <Row href={`/games/${g.slug}`} title={g.name} meta={g.mood} body={g.line} />
              </li>
            ))}
          </ul>
        </Group>
      ) : null}
    </PageShell>
  );
}

function Group({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="label text-lavender-600">
        {title} <span className="text-pink-600">· {count}</span>
        {count > MAX_PER_GROUP ? <span className="text-ink/65 normal-case"> (first {MAX_PER_GROUP})</span> : null}
      </h2>
      {children}
    </section>
  );
}

function Row({ href, title, meta, body, thumb }: { href: string; title: string; meta?: string; body?: string | null; thumb?: string | null }) {
  return (
    <Link
      href={href}
      className="lift flex gap-3 items-start rounded-md bg-white border border-pink-100 shadow-soft p-3 hover:border-pink-200"
    >
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={optimizedSrc(thumb, 128)} alt="" loading="lazy" className="w-12 h-12 rounded-sm object-cover shrink-0 border border-pink-100" />
      ) : null}
      <div className="min-w-0">
        <p className="font-semibold text-pink-800 text-sm leading-snug">{title}</p>
        {meta ? <p className="text-[11px] text-lavender-600 font-semibold">{meta}</p> : null}
        {body ? <p className="text-[13px] text-ink/80 line-clamp-2 mt-0.5">{body}</p> : null}
      </div>
    </Link>
  );
}
