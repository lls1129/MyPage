"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { setLike } from "./actions";

/** The posts liked in this browser. (The server knows it too, by a random
 *  number; this is so that nobody has to ask it.) */
const KEY = "mw_liked_posts";
function liked(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function remember(post: string, on: boolean) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...liked().filter((id) => id !== post), ...(on ? [post] : [])]));
  } catch {
    // Storage blocked: the heart is empty again next time.
  }
}

export function LikeButton({ post, likes }: { post: string; likes: number }) {
  const router = useRouter();
  const [on, setOn] = useState(false);
  const [count, setCount] = useState(likes);
  const [error, setError] = useState("");
  /** What the server has been told, and what it still has to hear. */
  const wanted = useRef(false);
  const busy = useRef(false);
  const known = useRef(likes);

  useEffect(() => {
    wanted.current = liked().includes(post);
    setOn(wanted.current);
  }, [post]);

  async function press() {
    const next = !wanted.current;
    wanted.current = next;
    setOn(next);
    setCount((n) => Math.max(0, n + (next ? 1 : -1)));
    setError("");
    if (busy.current) return; // the loop below will see it
    busy.current = true;
    let told: boolean;
    do {
      told = wanted.current;
      const r = await setLike(post, told).catch(() => ({ ok: false as const, error: "that didn’t arrive. are you online?" }));
      if (r.ok) {
        remember(post, told);
        known.current = r.likes;
        if (told === wanted.current) setCount(r.likes);
      } else {
        // Back to how it was before.
        wanted.current = !told;
        setOn(!told);
        setCount(known.current);
        setError(r.error);
        break;
      }
    } while (told !== wanted.current);
    busy.current = false;
    // (Otherwise the old number is back when somebody comes back to the page.)
    if (known.current !== likes) router.refresh();
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        aria-pressed={on}
        aria-label={`like this post, ${count} so far`}
        onClick={() => void press()}
        data-testid="like"
        className={
          "lift inline-flex min-h-11 items-center gap-2 rounded-pill border px-5 py-2 text-sm font-semibold shadow-soft " +
          (on ? "border-pink-200 bg-pink-100 text-pink-800" : "border-pink-100 bg-white text-pink-800 hover:border-pink-200")
        }
      >
        <span key={String(on)} aria-hidden className={"text-lg leading-none text-pink-400 " + (on ? "pop-in" : "")}>
          {on ? "♥" : "♡"}
        </span>
        {count > 0 ? <span className="tabular-nums">{count}</span> : "like this post"}
      </button>
      {error ? (
        <p role="alert" className="text-xs font-semibold text-pink-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}
