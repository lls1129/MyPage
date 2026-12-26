"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Comment } from "@/lib/comments";
import { deleteComments, showComments } from "./actions";

export const SMALL = "rounded-pill border bg-white px-3 py-1 text-xs font-semibold text-pink-800 disabled:opacity-60 ";

/** Runs one of the admin's actions, and shows how it looks afterwards. */
export function useRun() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>): Promise<boolean> {
    setBusy(true);
    setError("");
    const r = await action().catch(() => ({ ok: false as const, error: "couldn’t reach the server." }));
    if (r.ok) router.refresh();
    else setError(r.error);
    setBusy(false);
    return r.ok;
  }
  return { busy, error, run };
}

/** For when somebody has sent a hundred of them. */
export function DeleteWaiting({ count, action }: { count: number; action: () => Promise<{ ok: true } | { ok: false; error: string }> }) {
  const { busy, error, run } = useRun();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        if (confirm(`delete all ${count} that are waiting? this can’t be undone.`)) void run(action);
      }}
      className={SMALL + "border-pink-100 hover:border-pink-200"}
    >
      {error || `✕ delete all ${count}`}
    </button>
  );
}

/** For the admin, on every comment: say yes, change one's mind, delete. */
export function CommentTools({ comment }: { comment: Pick<Comment, "id" | "name" | "shown"> }) {
  const { busy, error, run } = useRun();
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" data-testid="comment-tools">
      {comment.shown ? (
        <button type="button" disabled={busy} onClick={() => void run(() => showComments([comment.id], false))} className={SMALL + "border-pink-100 hover:border-pink-200"}>
          hide
        </button>
      ) : (
        <button type="button" disabled={busy} onClick={() => void run(() => showComments([comment.id], true))} className={SMALL + "border-pink-200 hover:border-pink-400"}>
          ✓ show it
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (confirm(`delete what ${comment.name} wrote? this can’t be undone.`)) void run(() => deleteComments([comment.id]));
        }}
        className={SMALL + "border-pink-100 hover:border-pink-200"}
      >
        ✕ delete
      </button>
      {error ? (
        <span role="alert" className="text-xs font-semibold text-pink-600">
          {error}
        </span>
      ) : null}
    </div>
  );
}
