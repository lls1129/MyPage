import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../components/PageShell";
import { formatDate } from "@/content/blog/posts";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { canWritePosts, firstPictures, listPosts } from "@/lib/supabase/posts";
import { optimizedSrc } from "@/lib/image-url";
import { isScheduled, type Post } from "@/lib/blog";
import { LocalTime } from "../components/LocalTime";
import { PageHeader } from "../components/PageHeader";
import { howMany } from "@/lib/comments";
import { countComments } from "@/lib/supabase/comments";
import { Notebook } from "../components/drawings";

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
  const requested = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const [loaded, canWrite, pictures, comments] = await Promise.all([
    listPosts(isAdmin),
    isAdmin ? canWritePosts() : false,
    firstPictures((requested - 1) * PAGE_SIZE, PAGE_SIZE, sp.tag || null, isAdmin),
    countComments(),
  ]);
  const posts = loaded ?? [];
  const allTags = Array.from(new Set(posts.flatMap((p) => p.tags))).sort();
  const tag = sp.tag && allTags.includes(sp.tag) ? sp.tag : null;
  const matching = tag ? posts.filter((p) => p.tags.includes(tag)) : posts;
  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(requested, pageCount);
  const sorted = matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <PageShell>
      <PageHeader label="writing ✦" title="the blog" intro="short notes, mostly about staying soft, looking up, and small well-fed days." drawing={<Notebook />}>
        <a
          href="/blog/rss.xml"
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-600"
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
      </PageHeader>

      {allTags.length > 1 ? (
        <nav aria-label="filter by tag" className="flex flex-wrap gap-2">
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
        <p className="text-sm text-ink/75">
          {loaded ? "nothing written yet. the first page is always the hardest ✿" : "the posts couldn’t be loaded just now. please try again in a moment."}
        </p>
      ) : null}

      <ul className="flex flex-col gap-5">
        {sorted.map((post, i) => (
          <PostCard key={post.slug} post={post} picture={pictures.get(post.id ?? "")} comments={comments.get(post.id ?? "") ?? 0} newest={page === 1 && !tag && i === 0} last={i === sorted.length - 1} />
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

/** "2026-05-04" → 4 and "may 2026" */
function dayOf(date: string): { day: number; month: string } | null {
  const at = new Date(`${date}T12:00:00Z`);
  if (!date || Number.isNaN(at.getTime())) return null;
  return { day: at.getUTCDate(), month: at.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).toLowerCase() };
}

function PostCard({ post, picture, comments, newest, last }: { post: Post; picture?: string; comments: number; newest: boolean; last: boolean }) {
  const date = dayOf(post.date);
  return (
    <li className="grid gap-x-6 sm:grid-cols-[76px_minmax(0,1fr)]">
      {/* The day it's from, on a line that runs down to the next one. */}
      <div aria-hidden className="hidden flex-col items-center pt-5 text-center sm:flex">
        <span className="font-script text-[38px] leading-none text-pink-600">{date?.day ?? "✎"}</span>
        <span className="mt-1 text-[11px] font-semibold text-lavender-600">{date?.month ?? "no date yet"}</span>
        {last ? null : <span className="mt-3 -mb-5 flex-1 border-l-2 border-dotted border-pink-200" />}
      </div>
      <Link href={`/blog/${post.slug}`} className="group lift flex flex-col overflow-hidden rounded-lg border border-pink-100 bg-white shadow-soft hover:border-pink-200 sm:flex-row">
        <div className="min-w-0 flex-1 p-6 sm:p-7">
          <h2 className={"font-serif leading-snug text-pink-800 " + (newest ? "text-2xl" : "text-xl")}>{post.title || "untitled"}</h2>
          <p className="mt-1 text-xs font-semibold text-lavender-600">
            {isScheduled(post) ? (
              <span className="mr-1.5 rounded-pill bg-lavender-100 px-2 py-[2px] text-lavender-800">
                goes online <LocalTime iso={post.publishAt!} />
              </span>
            ) : post.published ? null : (
              <span className="mr-1.5 rounded-pill bg-amber-100 px-2 py-[2px] text-amber-900">draft</span>
            )}
            {post.date ? `${formatDate(post.date)} · ` : ""}
            {post.readMinutes} min read
            {post.likes ? (
              <>
                {" · "}
                <span aria-hidden>♥ {post.likes}</span>
                <span className="sr-only">{howMany(post.likes, "like")}</span>
              </>
            ) : null}
            {comments ? ` · ${howMany(comments, "comment")}` : ""}
          </p>
          <p className="mt-3 font-serif text-[15px] leading-[1.7] text-ink/85">{post.excerpt}</p>
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {post.tags.map((t) => (
              <span key={t} className="rounded-pill border border-pink-100 bg-pink-50 px-2 py-[2px] text-[11px] font-semibold text-pink-800">
                {t}
              </span>
            ))}
            <span className="ml-auto text-sm font-semibold text-pink-600 group-hover:text-pink-800">read it →</span>
          </div>
        </div>
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={optimizedSrc(picture, 640)} alt="" loading="lazy" className="order-first h-48 w-full object-cover sm:order-last sm:h-auto sm:max-h-[300px] sm:w-[240px] sm:border-l sm:border-pink-100" />
        ) : null}
      </Link>
    </li>
  );
}
