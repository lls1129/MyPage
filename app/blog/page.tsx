import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../components/PageShell";
import { formatDate } from "@/content/blog/posts";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { canWritePosts, listPosts } from "@/lib/supabase/posts";

export const metadata: Metadata = {
  title: "blog · my world",
  description: "soft notes, kept here",
};

export const dynamic = "force-dynamic";

const PAGE_SIZE = 8;

function pageHref(page: number, tag: string | null): string {
  const q = new URLSearchParams();
  if (tag) q.set("tag", tag);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `/blog?${s}` : "/blog";
}

export default async function BlogIndex({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; tag?: string }>;
}) {
  const sp = await searchParams;
  const isAdmin = Boolean(await getCurrentAdmin());
  const [loaded, canWrite] = await Promise.all([listPosts(isAdmin), isAdmin ? canWritePosts() : false]);
  const posts = loaded ?? [];
  const allTags = Array.from(new Set(posts.flatMap((p) => p.tags))).sort();
  const tag = sp.tag && allTags.includes(sp.tag) ? sp.tag : null;
  const matching = tag ? posts.filter((p) => p.tags.includes(tag)) : posts;
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const requested = Number.parseInt(sp.page ?? "1", 10);
  const page = Number.isFinite(requested)
    ? Math.min(Math.max(requested, 1), pageCount)
    : 1;
  const sorted = matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <PageShell>
      <header className="mt-2">
        <p className="label text-lavender-600 mb-2">writing ✦</p>
        <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none">
          the blog
        </h1>
        <p className="text-ink/80 text-sm mt-3 max-w-prose">
          short notes, mostly about staying soft, looking up, and small
          well-fed days.
        </p>
        <a
          href="/blog/rss.xml"
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-600 hover:text-amber-800"
        >
          <span aria-hidden>◉</span> subscribe via rss
        </a>
        {canWrite ? (
          <div className="flex flex-wrap gap-2 mt-4">
            <Link
              href="/admin/blog/edit"
              className="lift rounded-pill bg-pink-200 text-white border border-pink-200 hover:border-pink-400 px-4 py-1.5 text-sm font-semibold"
            >
              ✎ write a post
            </Link>
            <Link
              href="/admin/blog"
              className="lift rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-4 py-1.5 text-sm font-semibold"
            >
              all posts &amp; drafts
            </Link>
          </div>
        ) : null}
      </header>

      {allTags.length > 1 ? (
        <nav aria-label="filter by tag" className="flex flex-wrap gap-2 mt-4">
          {[null, ...allTags].map((t) => {
            const active = t === tag;
            return (
              <Link
                key={t ?? "all"}
                href={pageHref(1, t)}
                aria-current={active ? "page" : undefined}
                className={
                  "rounded-pill px-3 py-1 text-xs font-semibold border " +
                  (active
                    ? "bg-pink-200 text-white border-pink-200"
                    : "bg-white text-pink-800 border-pink-100 hover:border-pink-200")
                }
              >
                {t ?? "all"}
              </Link>
            );
          })}
        </nav>
      ) : null}

      {posts.length === 0 ? (
        <p className="mt-6 text-sm text-ink/75">
          {loaded ? "nothing here yet ✿" : "the posts couldn’t be loaded just now — please try again in a moment."}
        </p>
      ) : null}

      <ul className="flex flex-col gap-4 mt-4">
        {sorted.map((post) => (
          <li key={post.slug}>
            <Link
              href={`/blog/${post.slug}`}
              className="lift block rounded-lg bg-white border border-pink-100 shadow-soft p-6 hover:border-pink-200"
            >
              <div className="flex items-baseline justify-between gap-4 flex-wrap">
                <h2 className="font-serif text-pink-800 text-xl leading-snug">
                  {post.title || "untitled"}
                </h2>
                <span className="text-xs text-lavender-600 font-semibold whitespace-nowrap">
                  {post.published ? null : (
                    <span className="rounded-pill bg-amber-100 text-amber-900 px-2 py-[2px] mr-1.5">draft</span>
                  )}
                  {post.date ? `${formatDate(post.date)} · ` : ""}
                  {post.readMinutes} min read
                </span>
              </div>
              <p className="font-serif text-ink/85 text-[15px] leading-[1.7] mt-2">
                {post.excerpt}
              </p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {post.tags.map((t) => (
                  <span
                    key={t}
                    className="text-[11px] text-pink-800 bg-pink-50 border border-pink-100 rounded-pill px-2 py-[2px] font-semibold"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </Link>
          </li>
        ))}
      </ul>

      {pageCount > 1 ? (
        <nav
          aria-label="pagination"
          className="flex items-center justify-between gap-3 mt-6 text-sm font-semibold"
        >
          {page > 1 ? (
            <Link
              href={pageHref(page - 1, tag)}
              className="lift rounded-pill px-4 py-1.5 bg-white border border-pink-100 text-pink-800 hover:border-pink-200"
            >
              ← newer
            </Link>
          ) : (
            <span />
          )}
          <span className="text-xs text-lavender-600">
            page {page} of {pageCount}
          </span>
          {page < pageCount ? (
            <Link
              href={pageHref(page + 1, tag)}
              className="lift rounded-pill px-4 py-1.5 bg-white border border-pink-100 text-pink-800 hover:border-pink-200"
            >
              older →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </PageShell>
  );
}
