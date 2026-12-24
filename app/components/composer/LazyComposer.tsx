"use client";

import dynamic from "next/dynamic";

/**
 * The photo editor, fetched when it is first opened. Only the admin edits
 * pictures, but the pages it opens on are everybody's.
 */
export const Composer = dynamic(() => import("./Composer").then((m) => m.Composer), {
  ssr: false,
  loading: () => <p className="py-16 text-center text-sm text-ink/60">loading the editor…</p>,
});
