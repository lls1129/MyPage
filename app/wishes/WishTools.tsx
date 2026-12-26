"use client";

import { SMALL, useRun } from "../blog/CommentTools";
import { deleteWishes, showWishes } from "./actions";

/** For the admin, on every wish. */
export function WishTools({ id, shown, onGone }: { id: string; shown: boolean; onGone?: () => void }) {
  const { busy, error, run } = useRun();
  return (
    <span className="mt-3 flex flex-wrap items-center gap-2" data-testid="wish-tools">
      <button type="button" disabled={busy} onClick={() => void run(() => showWishes([id], !shown)).then((ok) => ok && shown && onGone?.())} className={SMALL + (shown ? "border-pink-100 hover:border-pink-200" : "border-pink-200 hover:border-pink-400")}>
        {shown ? "hide" : "✓ let it fly"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (confirm("delete this wish? this can’t be undone.")) void run(() => deleteWishes([id])).then((ok) => ok && onGone?.());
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
    </span>
  );
}
