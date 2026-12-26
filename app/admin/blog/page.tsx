import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "../../components/PageShell";
import { RecentlyDeletedLink } from "../../components/DeletedNotice";
import { LocalTime } from "../../components/LocalTime";
import { formatDate } from "@/content/blog/posts";
import { requireAdminPage } from "@/lib/auth";
import { isScheduled } from "@/lib/blog";
import { countDeleted } from "@/lib/supabase/deleted";
import { canWritePosts, listPosts } from "@/lib/supabase/posts";

export const metadata: Metadata = {
  title: "write · my world",
};

export const dynamic = "force-dynamic";

export default async function PostsPage() {
  await requireAdminPage();
  const [ready, posts, deleted] = await Promise.all([canWritePosts(), listPosts(true), countDeleted("post")]);
  return (
    <PageShell>
      <section className="max-w-[760px] mx-auto w-full">
        <Link href="/admin" className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800">
          ← admin home
        </Link>
        <header className="mt-3">
          <p className="label text-lavender-600">admin · blog ✦</p>
          <h1 className="font-script text-pink-600 text-[40px] md:text-[48px] leading-none mt-1">write</h1>
          <p className="text-sm text-ink/80 mt-3 max-w-prose">
            drafts are only visible to you. publish one and it appears on the blog, the home page, in
            the search and in the feed.
          </p>
        </header>

        {ready ? (
          <div className="flex flex-wrap items-center gap-2 mt-5">
            <Link
              href="/admin/blog/edit"
              className="lift rounded-pill bg-pink-200 text-white border border-pink-200 hover:border-pink-400 px-4 py-1.5 text-sm font-semibold"
            >
              ✎ write a post
            </Link>
            <RecentlyDeletedLink count={deleted} />
          </div>
        ) : (
          <p className="mt-5 rounded-md bg-amber-100/60 border border-amber-200 px-3 py-2 text-[12px] text-amber-900 font-semibold">
            run migration 0033_blog_posts.sql in supabase to write posts here. until then the blog
            shows the post that came with the site.
          </p>
        )}

        {ready && posts === null ? (
          <p className="mt-6 text-sm text-ink/75">the posts couldn’t be loaded just now — reload the page to try again.</p>
        ) : null}
        {ready && posts?.length === 0 ? (
          <p className="mt-6 text-sm text-ink/75">nothing here yet ✿ — write the first one.</p>
        ) : null}

        <ul className="mt-6 flex flex-col gap-2" data-testid="posts">
          {(ready ? posts ?? [] : []).map((p) => (
            <li key={p.slug}>
              <Link
                href={`/admin/blog/edit?post=${p.id}`}
                className="lift flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-md bg-white border border-pink-100 shadow-soft px-4 py-3 hover:border-pink-200"
              >
                <span className="font-serif text-pink-800 text-lg leading-snug mr-auto break-words min-w-0">{p.title || "untitled"}</span>
                <span className="text-xs text-lavender-600 font-semibold whitespace-nowrap">
                  {isScheduled(p) ? (
                    <span className="rounded-pill bg-lavender-100 text-lavender-800 px-2 py-[2px] mr-1.5">
                      goes online <LocalTime iso={p.publishAt!} />
                    </span>
                  ) : p.published ? null : (
                    <span className="rounded-pill bg-amber-100 text-amber-900 px-2 py-[2px] mr-1.5">draft</span>
                  )}
                  {p.date && !isScheduled(p) ? `${formatDate(p.date)} · ` : ""}
                  {p.readMinutes} min read
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </PageShell>
  );
}
