import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "../../components/PageShell";
import { ReadingProgress } from "../../components/ui/ReadingProgress";
import { posts, getPost, formatDate } from "@/content/blog/posts";

export const dynamicParams = false;

export function generateStaticParams() {
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata(
  props: PageProps<"/blog/[slug]">
): Promise<Metadata> {
  const { slug } = await props.params;
  const post = getPost(slug);
  if (!post) return { title: "blog · my world" };
  return {
    title: `${post.title} · my world`,
    description: post.excerpt,
  };
}

export default async function BlogPost(props: PageProps<"/blog/[slug]">) {
  const { slug } = await props.params;
  const post = getPost(slug);
  if (!post) notFound();

  const { default: Body } = await import(`@/content/blog/${slug}.mdx`);

  return (
    <PageShell>
      <ReadingProgress targetId="post-body" />
      <article id="post-body" className="max-w-[680px] mx-auto w-full">
        <Link
          href="/blog"
          className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800"
        >
          ← back to all posts
        </Link>

        <header className="mt-4">
          <h1 className="font-script text-pink-600 text-[40px] md:text-[56px] leading-none">
            {post.title}
          </h1>
          <p className="text-xs text-lavender-600 font-semibold mt-3 tracking-wide">
            {formatDate(post.date)} · {post.readMinutes} min read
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
        </header>

        <div className="mt-6">
          <Body />
        </div>

        <div
          aria-hidden
          className="mt-14 text-center font-script text-pink-400 text-3xl"
        >
          ✦ ✿ ✦
        </div>

        <PostNav slug={slug} />
      </article>
    </PageShell>
  );
}

// Older / newer post links under the article (posts sorted by date).
function PostNav({ slug }: { slug: string }) {
  const sorted = [...posts].sort((a, b) => (a.date < b.date ? 1 : -1));
  const i = sorted.findIndex((p) => p.slug === slug);
  const newer = i > 0 ? sorted[i - 1] : null;
  const older = i >= 0 && i < sorted.length - 1 ? sorted[i + 1] : null;
  if (!newer && !older) {
    return (
      <p className="mt-10 text-center text-sm text-ink/60">
        that&apos;s the only post so far —{" "}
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
