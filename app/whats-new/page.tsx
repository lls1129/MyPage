// TEMPORARY "what's new" tab: one page that gathers the recent additions,
// each with something to try in place.
//
// It shows while the `whats_new_tab` setting isn't false. The admin can
// switch it off (and on again) from the strip at the top of this page or
// from /admin; while it's off, visitors get a 404 here and no tab.
//
// To retire it for good, delete: this folder, NEW_TAB in
// components/TopNav.tsx, `showNew` in components/PageShell.tsx and
// components/ui/CommandPalette.tsx, and the card on app/admin/page.tsx.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "../components/PageShell";
import { MemoryStrip } from "../components/home/MemoryStrip";
import { greeting } from "../components/home/Hero";
import { StylePicker } from "../components/theme/StylePicker";
import { ReadingProgress } from "../components/ui/ReadingProgress";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getShellSettings } from "@/lib/supabase/settings";
import { listPhotos } from "@/lib/supabase/photos";
import { listAlbums } from "@/lib/supabase/albums";
import { posts } from "@/content/blog/posts";
import { EditorSandbox, PhotoDemo, QuickJump } from "./Demos";
import { TabToggle } from "./TabToggle";

export const metadata: Metadata = {
  title: "what's new · my world",
  description: "fresh little things to try",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

const SECONDARY =
  "lift inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-sm font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200";

export default async function WhatsNewPage() {
  const [admin, settings, photosResult, albums] = await Promise.all([
    getCurrentAdmin(),
    getShellSettings(),
    listPhotos(),
    listAlbums("photos"),
  ]);
  const isAdmin = Boolean(admin);
  // Switched off: gone for visitors. The admin can still open it to
  // switch it back on.
  if (!settings.whatsNew && !isAdmin) notFound();

  const visible = photosResult.kind === "ok" ? photosResult.photos.filter((p) => !p.hidden) : [];
  const strip = visible.slice(0, 8);
  // For the editor sandbox: a clean, landscape photo if there is one.
  const clean = visible.filter((p) => (p.cover_overlays?.length ?? 0) === 0);
  const sandboxPhoto =
    clean.find((p) => (p.width ?? 0) >= (p.height ?? 0) && (p.width ?? 0) > 0) ?? clean[0] ?? visible[0] ?? null;
  const latest = [...posts].sort((a, b) => (a.date < b.date ? 1 : -1))[0] ?? null;

  const jumps: [string, string][] = [
    ["#styles", "styles"],
    ["#photos", "photos"],
    ["#jump", "quick jump"],
    ["#memory", "memory"],
    ["#touches", "little touches"],
    ["#behind", "behind the scenes"],
  ];
  if (isAdmin) jumps.push(["#you", "just for you"]);

  return (
    <PageShell>
      <ReadingProgress targetId="whats-new" />
      <div id="whats-new" className="flex flex-col gap-8">
        <header className="mt-2">
          <p className="label text-lavender-600 mb-2">what’s new ✦</p>
          <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none">
            fresh little things
          </h1>
          <p className="text-ink/80 text-sm mt-3 max-w-prose">
            everything added lately, gathered on one page — and you can try each thing right here.
            this tab is only visiting; it will quietly leave once the new things feel like home.
          </p>
          <nav aria-label="on this page" className="flex flex-wrap gap-1.5 mt-4">
            {jumps.map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-pill px-3 py-1 text-xs font-semibold bg-lavender-50 text-lavender-800 border border-lavender-100 hover:border-lavender-200"
              >
                {label}
              </a>
            ))}
          </nav>
        </header>

        {isAdmin ? (
          <aside className="rounded-lg border border-dashed border-lavender-200 bg-lavender-50/60 px-4 py-3 flex flex-col gap-1">
            <p className="label text-lavender-600">only you see this</p>
            <TabToggle visible={settings.whatsNew} />
          </aside>
        ) : null}

        {/* ---- styles ---------------------------------------------------- */}
        <Card
          id="styles"
          glyph="🎨"
          title="make it yours"
          where="🎨 in the menu · every page"
        >
          <p className="text-sm text-ink/80 max-w-prose">
            pick a colour theme, a handwriting, a text font, the corner shape and a little weather.
            it changes the whole site at once and is remembered on this device.
          </p>
          <StylePicker isAdmin={isAdmin} variant="wide" />
        </Card>

        {/* ---- photos ---------------------------------------------------- */}
        <Card id="photos" glyph="❀" title="slideshow, favourites, surprise" where="the photo viewer">
          <p className="text-sm text-ink/80 max-w-prose">
            tap a photo to open the viewer. inside it you’ll find <strong>▶ slideshow</strong> (or press
            space), <strong>♡ favourite</strong> to keep a photo on your own favourites page, and ↓ save
            and share as before.
          </p>
          <PhotoDemo photos={strip} albums={albums} />
        </Card>

        {/* ---- quick jump + memory --------------------------------------- */}
        <Card id="jump" glyph="⌕" title="quick jump" where="anywhere">
          <p className="text-sm text-ink/80 max-w-prose">
            press <Kbd>⌘K</Kbd> (<Kbd>Ctrl K</Kbd> on windows) or <Kbd>/</Kbd> on any page to jump to a
            page, switch theme or weather, open a random photo, or search everything.
          </p>
          <QuickJump />
        </Card>

        <section id="memory" className="scroll-mt-6 flex flex-col gap-3">
          <div>
            <h2 className="font-script text-pink-800 text-[26px] leading-tight">memory of the day</h2>
            <p className="label text-lavender-600 mt-0.5">lives on the home page</p>
            <p className="text-sm text-ink/80 mt-2 max-w-prose">
              a photo taken on this day in an earlier year — or, on quiet days, an older photo picked
              fresh each morning. tap it to open the photo.
            </p>
          </div>
          <MemoryStrip />
        </section>

        {/* ---- little touches -------------------------------------------- */}
        <section id="touches" className="scroll-mt-6 flex flex-col gap-3">
          <h2 className="label text-lavender-600">little touches</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card nested glyph="☀" title="a hello by the hour" where="home page">
              <p className="text-sm text-ink/80">right now the home page says:</p>
              <p className="font-script text-pink-600 text-3xl leading-none" data-testid="tour-greeting">
                {greeting(new Date())}
              </p>
            </Card>

            <Card nested glyph="✎" title="a reading bar, and rss" where="the blog">
              <p className="text-sm text-ink/80">
                a thin bar along the very top fills as you read — it’s running on this page too.
                posts also link to the one before and after, and there’s a feed to subscribe to.
              </p>
              <div className="flex flex-wrap gap-2 mt-auto">
                {latest ? (
                  <Link href={`/blog/${latest.slug}`} className={SECONDARY}>
                    read the latest post
                  </Link>
                ) : null}
                <a href="/blog/rss.xml" className={SECONDARY}>
                  <span aria-hidden>◉</span> rss feed
                </a>
              </div>
            </Card>

            <Card nested glyph="↑" title="back to the top" where="every long page">
              <p className="text-sm text-ink/80">
                once you’ve scrolled a screen or so, a round ↑ button appears in the bottom corner.
                it’s probably there right now.
              </p>
            </Card>

            <Card nested glyph="✧" title="lost, but nicely" where="wrong links">
              <p className="text-sm text-ink/80">
                a mistyped address lands on a friendly page with a way home, instead of a bare error.
              </p>
              <div className="mt-auto">
                {/* Plain <a>: the target deliberately doesn't exist. */}
                <a href="/a-page-that-does-not-exist" className={SECONDARY}>
                  visit a page that doesn’t exist
                </a>
              </div>
            </Card>
          </div>
        </section>

        {/* ---- behind the scenes ----------------------------------------- */}
        <Card id="behind" glyph="⚙" title="behind the scenes" where="things you won't see, but feel">
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm text-ink/80">
            <li className="flex flex-col gap-2">
              <p>
                <strong className="text-pink-800">a quicker globe.</strong> the explore page now shows
                up first and the 3d earth arrives a moment later, instead of everything waiting for it.
              </p>
              <div className="mt-auto">
                <Link href="/explore" className={SECONDARY}>
                  open explore
                </Link>
              </div>
            </li>
            <li className="flex flex-col gap-2">
              <p>
                <strong className="text-pink-800">link previews.</strong> a link to this site now
                unfolds into a little card when it’s shared in a chat:
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/opengraph-image"
                alt="the preview card: welcome to my world"
                width={1200}
                height={630}
                loading="lazy"
                className="theme-keep w-full h-auto rounded-md border border-pink-100"
                data-testid="tour-og"
              />
            </li>
            <li className="flex flex-col gap-2">
              <p>
                <strong className="text-pink-800">easier to find.</strong> search engines get a map of
                the site, and feed readers can follow the blog.
              </p>
              <div className="flex flex-wrap gap-2 mt-auto">
                <a href="/sitemap.xml" className={SECONDARY}>
                  sitemap
                </a>
                <a href="/blog/rss.xml" className={SECONDARY}>
                  rss
                </a>
              </div>
            </li>
          </ul>
        </Card>

        {/* ---- admin only ------------------------------------------------- */}
        {isAdmin ? (
          <section id="you" className="scroll-mt-6 flex flex-col gap-3">
            <h2 className="label text-lavender-600">just for you · visitors don’t see this part</h2>

            <Card nested glyph="✎" title="the rebuilt photo editor" where="photos · astrophotos · album covers">
              <ul className="text-sm text-ink/80 list-disc pl-5 flex flex-col gap-1 max-w-prose">
                <li>one editor everywhere, and what you see while editing is exactly the picture that gets saved.</li>
                <li>drag to move · top handle rotates · corner handle resizes · draw, erase, crop, undo and redo.</li>
                <li>
                  changes stay a draft until you press <strong>save picture</strong>.
                </li>
                <li>
                  <strong>🕘 history</strong> keeps every save (newest 30). restore any of them — including
                  the original — and nothing newer is lost.
                </li>
              </ul>
              {sandboxPhoto ? (
                <>
                  <p className="text-sm text-ink/80 max-w-prose">
                    try it here on one of your photos. this copy is a sandbox:{" "}
                    <strong>nothing you do in it is saved</strong>.
                  </p>
                  <EditorSandbox photo={sandboxPhoto} albums={albums} />
                </>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Link href="/photos" className={SECONDARY}>
                  edit a real photo (open one → ✎ edit)
                </Link>
                <Link href="/admin/photos/upload" className={SECONDARY}>
                  upload page
                </Link>
              </div>
            </Card>

            <Card nested glyph="✿" title="set the look for everyone" where="the style picker">
              <p className="text-sm text-ink/80 max-w-prose">
                choose a style in <a href="#styles" className="font-semibold text-pink-600 hover:text-pink-800">make it yours</a>{" "}
                above, then press <strong>make this the site default</strong>. visitors who haven’t
                picked their own style will see yours; anyone can still change it for themselves.
              </p>
            </Card>
          </section>
        ) : null}
      </div>
    </PageShell>
  );
}

function Card({
  id,
  glyph,
  title,
  where,
  nested = false,
  children,
}: {
  id?: string;
  glyph: string;
  title: string;
  /** Where the feature normally lives on the site. */
  where: string;
  /** Inside a labelled group (its title becomes an h3). */
  nested?: boolean;
  children: React.ReactNode;
}) {
  const Title = nested ? "h3" : "h2";
  return (
    <section
      id={id}
      className="scroll-mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-5 sm:p-6 flex flex-col gap-3"
    >
      <header className="flex items-center gap-3">
        <span
          aria-hidden
          className="shrink-0 w-10 h-10 rounded-full bg-pink-50 border border-pink-100 text-pink-600 flex items-center justify-center text-lg"
        >
          {glyph}
        </span>
        <div className="min-w-0">
          <Title className="font-script text-pink-800 text-[26px] leading-tight">{title}</Title>
          <p className="label text-lavender-600 mt-0.5">{where}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-block rounded border border-pink-100 bg-pink-50 px-1.5 py-0.5 text-[11px] font-semibold text-pink-800">
      {children}
    </kbd>
  );
}
