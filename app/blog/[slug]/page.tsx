import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Markdown } from "../../components/Markdown";
import { LocalTime } from "../../components/LocalTime";
import { PageShell } from "../../components/PageShell";
import { ReadingProgress } from "../../components/ui/ReadingProgress";
import { Comments } from "../Comments";
import { LikeButton } from "../LikeButton";
import { formatDate } from "@/content/blog/posts";
import { isScheduled, picturesIn } from "@/lib/blog";
import { finishedOf } from "@/lib/compose/finished";
import { linkPreview } from "@/lib/preview";
import { getCurrentAdmin } from "@/lib/supabase/server";
import { getPost, listPosts } from "@/lib/supabase/posts";

export const dynamic = "force-dynamic";

/** The post as this visitor may see it (the admin also sees drafts). */
async function load(props: PageProps<"/blog/[slug]">) {
  const { slug } = await props.params;
  const isAdmin = Boolean(await getCurrentAdmin());
  // The list is for PostNav, asked for now so that it doesn't wait its turn.
  const [post] = await Promise.all([getPost(slug, isAdmin), listPosts()]);
  return { isAdmin, post };
}

export async function generateMetadata(
  props: PageProps<"/blog/[slug]">
): Promise<Metadata> {
  const { post } = await load(props);
  if (!post) return { title: "blog · my world" };
  // (Without a picture in the post: opengraph-image.tsx.)
  const picture = finishedOf({ image_url: picturesIn(post.body ?? "")[0] });
  return linkPreview(post.title || "untitled", post.excerpt || `${post.readMinutes} min read`, picture);
}

export default async function BlogPost(props: PageProps<"/blog/[slug]">) {
  const { post, isAdmin } = await load(props);
  if (!post) notFound();
  const scheduled = isScheduled(post);
  const live = post.published && !scheduled;

  return (
    <PageShell>
      <ReadingProgress targetId="post-body" />
      <article id="post-body" className="max-w-[680px] mx-auto w-full">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/blog"
            className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800"
          >
            ← back to all posts
          </Link>
          {isAdmin && post.id ? (
            <Link
              href={`/admin/blog/edit?post=${post.id}`}
              className="lift rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-3 py-1 text-xs font-semibold"
            >
              ✎ edit
            </Link>
          ) : null}
        </div>

        {!live ? (
          <p className="mt-3 rounded-md bg-amber-100/60 border border-amber-200 px-3 py-2 text-[12px] text-amber-900 font-semibold">
            {scheduled ? (
              <>
                goes online <LocalTime iso={post.publishAt!} /> — until then only you can see this page.
              </>
            ) : (
              "a draft — only you can see this page."
            )}
          </p>
        ) : null}

        <header className="mt-4">
          <h1 className="font-script text-pink-600 text-[40px] md:text-[56px] leading-none break-words">
            {post.title || "untitled"}
          </h1>
          <p className="text-xs text-lavender-600 font-semibold mt-3 tracking-wide">
            {post.date ? `${formatDate(post.date)} · ` : ""}
            {post.readMinutes} min read
          </p>
          <div className="flex flex-wrap gap-1.5 mt-3">
            {post.tags.map((t) => (
              <Link
                key={t}
                href={`/blog?tag=${encodeURIComponent(t)}`}
                className="text-[11px] text-pink-800 bg-pink-50 border border-pink-100 hover:border-pink-200 rounded-pill px-2 py-[2px] font-semibold"
              >
                {t}
              </Link>
            ))}
          </div>
        </header>

        <div className="mt-6 break-words">
          {post.body === null ? <FilePost slug={post.slug} /> : <Markdown>{post.body}</Markdown>}
        </div>

        <div
          aria-hidden
          className="mt-14 text-center font-script text-pink-400 text-3xl"
        >
          ✦ ✿ ✦
        </div>
      </article>

      {/* (Outside of what the reading progress counts.) */}
      <div className="mx-auto -mt-2 w-full max-w-[680px]">
        {live && post.id && post.likes !== null ? <LikeButton key={post.id} post={post.id} likes={post.likes} /> : null}
        {live && post.id && post.commentsOpen !== null ? (
          <Suspense fallback={null}>
            <Comments post={post} isAdmin={isAdmin} />
          </Suspense>
        ) : null}
        <PostNav slug={post.slug} />
      </div>
    </PageShell>
  );
}

/** A post from content/blog (shown while there's no posts table). */
async function FilePost({ slug }: { slug: string }) {
  const { default: Body } = await import(`@/content/blog/${slug}.mdx`);
  return <Body />;
}

// Older / newer post links under the article (posts sorted by date).
async function PostNav({ slug }: { slug: string }) {
  const posts = await listPosts();
  if (!posts) return null;
  const i = posts.findIndex((p) => p.slug === slug);
  const newer = i > 0 ? posts[i - 1] : null;
  const older = i >= 0 && i < posts.length - 1 ? posts[i + 1] : null;
  if (!newer && !older) {
    return (
      <p className="mt-10 text-center text-sm text-ink/60">
        {posts.length === 1 && i === 0 ? "that’s the only post so far — " : null}
        <Link href="/blog" className="font-semibold text-pink-600 hover:text-pink-800">
          back to the blog
        </Link>
      </p>
    );
  }
  return (
    <nav className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3" aria-label="more posts">
      {older ? (
        <Link href={`/blog/${older.slug}`} className="lift rounded-lg bg-white border border-pink-100 shadow-soft p-4 hover:border-pink-200">
          <span className="label text-lavender-600">← older</span>
          <span className="block font-serif text-pink-800 mt-1">{older.title}</span>
        </Link>
      ) : (
        <span className="hidden sm:block" />
      )}
      {newer ? (
        <Link href={`/blog/${newer.slug}`} className="lift rounded-lg bg-white border border-pink-100 shadow-soft p-4 hover:border-pink-200 sm:text-right">
          <span className="label text-lavender-600">newer →</span>
          <span className="block font-serif text-pink-800 mt-1">{newer.title}</span>
        </Link>
      ) : null}
    </nav>
  );
}
