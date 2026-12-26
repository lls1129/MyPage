"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { commentProblem, cleanComment, cleanName, MAX_COMMENT, MAX_NAME } from "@/lib/comments";
import { leaveComment } from "./actions";

/** The name somebody wrote last time, only in their own browser. */
const NAME = "mw_name";

const field =
  "w-full rounded-sm border border-pink-100 bg-white px-3 py-2 text-sm text-ink placeholder:text-pink-400 focus:border-pink-300 focus:outline-none";

export function CommentForm({ post, isAdmin }: { post: string; isAdmin: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [thanks, setThanks] = useState(false);
  const trap = useRef<HTMLInputElement>(null);
  const thanked = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setName(localStorage.getItem(NAME) ?? "");
    } catch {
      // storage blocked
    }
  }, []);
  // The button that was pressed is gone; whoever can't see the page hears this.
  useEffect(() => {
    if (thanks) thanked.current?.focus();
  }, [thanks]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const problem = commentProblem(cleanName(name), cleanComment(body));
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      const r = await leaveComment({ post, name, body, trap: trap.current?.value ?? "" });
      if (!r.ok) return setError(r.error);
      try {
        localStorage.setItem(NAME, cleanName(name));
      } catch {
        // storage blocked
      }
      setBody("");
      if (r.shown) router.refresh();
      else setThanks(true);
    } catch {
      setError("that didn’t arrive. your words are still here, try again.");
    } finally {
      setBusy(false);
    }
  }

  if (thanks) {
    return (
      <div ref={thanked} tabIndex={-1} role="status" className="rounded-lg border border-pink-100 bg-white p-5 text-center shadow-soft outline-none!">
        <p className="font-script text-2xl text-pink-600">thank you ✿</p>
        <p className="mt-1 text-sm text-ink/80">your words will appear here once they’ve been read.</p>
        <button type="button" onClick={() => setThanks(false)} className="mt-3 text-xs font-semibold text-pink-600 hover:text-pink-800">
          write something else
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void send(e)} noValidate className="flex flex-col gap-3 rounded-lg border border-pink-100 bg-white/60 p-4 sm:p-5" data-testid="comment-form">
      <label className="flex flex-col gap-1.5">
        <span className="label text-pink-600">your name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME} autoComplete="given-name" className={field + " sm:max-w-[280px]"} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label text-pink-600">your words</span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={MAX_COMMENT} rows={4} className={field + " leading-relaxed"} />
      </label>
      {/* Nobody sees this one; programs that fill in every field give themselves away. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          leave this empty
          <input ref={trap} name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="submit"
          disabled={busy}
          className="lift rounded-pill border border-pink-200 bg-pink-200 px-4 py-2 text-sm font-semibold text-white hover:border-pink-400 disabled:opacity-60"
        >
          {busy ? "sending…" : "send ✿"}
        </button>
        <span className="min-w-0 flex-1 text-[11px] text-lavender-600">
          {isAdmin ? "yours appears right away." : "it appears here, with your name, once it’s been read. no account, no email."}
        </span>
      </div>
      {error ? (
        <p role="alert" className="text-xs font-semibold text-pink-600">
          {error}
        </p>
      ) : null}
    </form>
  );
}
