import type { PostWithBody } from "@/lib/blog";
import { howMany } from "@/lib/comments";
import { listComments } from "@/lib/supabase/comments";
import { CommentCard } from "./CommentCard";
import { CommentForm } from "./CommentForm";

/** What people wrote under a post. It comes after the post itself, so that
 *  nobody has to wait for it to start reading. */
export async function Comments({ post, isAdmin }: { post: PostWithBody; isAdmin: boolean }) {
  const comments = await listComments(post.id!, isAdmin);
  const shown = comments?.filter((c) => c.shown).length ?? 0;
  // Nothing there and nothing to be added: no reason to talk about it.
  if (!post.commentsOpen && !comments?.length && !isAdmin) return null;
  return (
    <section aria-label="comments" id="comments" className="mt-12 flex scroll-mt-6 flex-col gap-4">
      <h2 className="font-script text-[28px] leading-tight text-pink-800">{shown ? howMany(shown, "comment") : "comments"}</h2>
      {comments === null ? (
        <p className="text-sm text-ink/75">they couldn’t be loaded just now.</p>
      ) : comments.length ? (
        <ul className="flex flex-col gap-3">
          {comments.map((c) => (
            <CommentCard key={c.id} comment={c} isAdmin={isAdmin} />
          ))}
        </ul>
      ) : post.commentsOpen ? (
        <p className="text-sm text-ink/75">nothing here yet. say hello?</p>
      ) : null}
      {post.commentsOpen || isAdmin ? <CommentForm post={post.id!} isAdmin={isAdmin} /> : <p className="text-sm text-ink/75">comments are closed here.</p>}
    </section>
  );
}
