"use client";

// Friendly fallback when a page throws. Keeps the site's look and
// offers a retry (re-fetches the segment) and a way home.

import Link from "next/link";
import { useEffect } from "react";
import { WeatherIcon } from "./components/home/WeatherIcon";

export default function ErrorPage({
  error,
  unstable_retry,
  reset,
}: {
  error: Error & { digest?: string };
  /** Next 16: re-fetch + re-render the segment (preferred). */
  unstable_retry?: () => void;
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto w-full max-w-[640px] px-5 py-20 flex flex-col items-center text-center gap-5">
      <WeatherIcon kind="rain" day size={112} />
      <h1 className="font-script text-pink-600 text-[40px] leading-none">a little cloud got in the way</h1>
      <p className="text-ink/75">
        something went wrong loading this page. it usually passes: try again in a moment.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={() => (unstable_retry ?? reset)()}
          className="lift rounded-pill px-4 py-2 text-sm font-semibold bg-pink-200 text-white shadow-soft hover:bg-pink-400"
        >
          ↻ try again
        </button>
        <Link
          href="/"
          className="lift rounded-pill px-4 py-2 text-sm font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200"
        >
          ✿ home
        </Link>
      </div>
      {error.digest ? <p className="text-[11px] text-ink/40">ref {error.digest}</p> : null}
    </div>
  );
}
