import type { Metadata } from "next";
import Link from "next/link";
import { deleteWaiting } from "../../blog/actions";
import { CommentCard } from "../../blog/CommentCard";
import { DeleteWaiting } from "../../blog/CommentTools";
import { PageShell } from "../../components/PageShell";
import { deleteWishes } from "../../wishes/actions";
import { WishCard } from "../../wishes/WishCard";
import { requireAdminPage } from "@/lib/auth";
import type { Comment } from "@/lib/comments";
import { listAllComments } from "@/lib/supabase/comments";
import { hasBlogExtras, listPosts } from "@/lib/supabase/posts";
import { waitingWishes } from "@/lib/supabase/wishes";

export const metadata: Metadata = {
  title: "comments · my world",
};

export const dynamic = "force-dynamic";

export default async function CommentsPage() {
  await requireAdminPage();
  const [ready, comments, posts, wishes] = await Promise.all([hasBlogExtras(), listAllComments(), listPosts(true), waitingWishes()]);
  const { waiting, shown } = comments ?? { waiting: [], shown: [] };
  const byId = new Map((posts ?? []).map((p) => [p.id, p]));

  const list = (title: string, of: Comment[], button?: React.ReactNode) =>
    of.length ? (
      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="label text-lavender-600">{title}</h2>
          {button}
        </div>
        <ul className="mt-3 flex flex-col gap-3">
          {of.map((c) => {
            const post = byId.get(c.postId);
            return (
              <CommentCard
                key={c.id}
                comment={c}
                isAdmin
                about={
                  <p className="mt-0.5 text-xs text-ink/70">
                    {post ? (
                      <>
                        under{" "}
                        <Link href={`/blog/${post.slug}#comments`} className="font-semibold text-pink-600 hover:text-pink-800">
                          {post.title || "untitled"}
                        </Link>
                      </>
                    ) : (
                      "under a post you deleted"
                    )}
                  </p>
                }
              />
            );
          })}
        </ul>
      </section>
    ) : null;

  return (
    <PageShell>
      <section className="mx-auto w-full max-w-[760px]">
        <Link href="/admin" className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800">
          ← admin home
        </Link>
        <header className="mt-3">
          <p className="label text-lavender-600">admin · blog ✦</p>
          <h1 className="mt-1 font-script text-[40px] leading-none text-pink-600 md:text-[48px]">comments and wishes</h1>
          <p className="mt-3 max-w-prose text-sm text-ink/80">
            what people write under your posts, and what they wish for, waits here first. say yes, and everybody can read it. to
            answer a comment, write one under the post yourself: it gets a little sign that it’s from you.
          </p>
        </header>
        {!ready ? (
          <p className="mt-5 rounded-md border border-amber-200 bg-amber-100/60 px-3 py-2 text-[12px] font-semibold text-amber-900">
            run migration 0037_blog_extras.sql in supabase to have comments, likes and set times for posts.
          </p>
        ) : comments === null ? (
          <p className="mt-6 text-sm text-ink/75">the comments couldn’t be loaded just now. reload the page to try again.</p>
        ) : waiting.length + shown.length + wishes.length === 0 ? (
          <p className="mt-6 text-sm text-ink/75">nobody has written anything yet ✿</p>
        ) : null}
        {wishes.length ? (
          <section className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="label text-lavender-600">
                wishes for the{" "}
                <Link href="/wishes" className="text-pink-600 underline decoration-pink-200 underline-offset-2">
                  sky
                </Link>
              </h2>
              {wishes.length > 4 ? <DeleteWaiting count={wishes.length} action={deleteWishes.bind(null, wishes.map((w) => w.id))} /> : null}
            </div>
            <ul className="mt-3 flex flex-col gap-3">
              {wishes.map((w) => (
                <WishCard key={w.id} wish={w} />
              ))}
            </ul>
          </section>
        ) : null}
        {list("waiting for you", waiting, waiting.length > 4 ? <DeleteWaiting count={waiting.length} action={deleteWaiting.bind(null, waiting[0].createdAt)} /> : null)}
        {list("everybody can read these", shown)}
      </section>
    </PageShell>
  );
}
