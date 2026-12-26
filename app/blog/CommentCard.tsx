import type { Comment } from "@/lib/comments";
import { photoDateLabel } from "@/lib/photo-date";
import { CommentTools } from "./CommentTools";

/** One comment. `about`: where it is, on a page that isn't the post's own. */
export function CommentCard({ comment, isAdmin, about }: { comment: Comment; isAdmin: boolean; about?: React.ReactNode }) {
  return (
    <li
      data-comment={comment.id}
      className={
        "rounded-lg border p-4 sm:p-5 " +
        (!comment.shown ? "border-dashed border-amber-400 bg-white" : comment.byAdmin ? "border-lavender-200 bg-lavender-50" : "border-pink-100 bg-white shadow-soft")
      }
    >
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="min-w-0 font-semibold text-pink-800">{comment.name}</span>
        {comment.byAdmin ? <span className="rounded-pill bg-lavender-100 px-2 py-px text-[11px] font-semibold text-lavender-800">✿ who writes here</span> : null}
        {comment.shown ? null : <span className="rounded-pill bg-amber-100 px-2 py-px text-[11px] font-semibold text-amber-900">waiting for you</span>}
        <span className="text-xs font-semibold text-lavender-600">{photoDateLabel(comment.createdAt, "short")?.toLowerCase()}</span>
      </p>
      {about}
      {/* Plain text: whatever somebody writes, nothing in it is a link or can run. */}
      <p className="mt-1.5 whitespace-pre-line font-serif text-[15px] leading-relaxed text-ink/90">{comment.body}</p>
      {isAdmin ? <CommentTools comment={comment} /> : null}
    </li>
  );
}
