import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageShell } from "../../../components/PageShell";
import { requireAdminPage } from "@/lib/auth";
import { canWritePosts, getPostById, hasBlogExtras } from "@/lib/supabase/posts";
import { PostEditor } from "../PostEditor";

export const metadata: Metadata = {
  title: "write a post · my world",
};

export const dynamic = "force-dynamic";

/** /admin/blog/edit writes a new post, ?post=<id> opens one. */
export default async function EditPostPage(props: PageProps<"/admin/blog/edit">) {
  await requireAdminPage();
  const { post: id } = await props.searchParams;
  const [ready, extras, post] = await Promise.all([canWritePosts(), hasBlogExtras(), typeof id === "string" ? getPostById(id) : null]);
  if (ready && id && !post) notFound();

  return (
    <PageShell>
      <section className="w-full">
        <Link href="/admin/blog" className="inline-block py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800">
          ← all posts
        </Link>
        {ready ? (
          <PostEditor post={post} extras={extras} />
        ) : (
          <p className="mt-5 rounded-md bg-amber-100/60 border border-amber-200 px-3 py-2 text-[12px] text-amber-900 font-semibold">
            run migration 0033_blog_posts.sql in supabase to write posts here.
          </p>
        )}
      </section>
    </PageShell>
  );
}
