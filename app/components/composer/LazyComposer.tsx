"use client";

import dynamic from "next/dynamic";

/**
 * The photo editor, fetched when it is first opened. Only the admin edits
 * pictures, but the pages it opens on are everybody's.
 */
export const Composer = dynamic(() => import("./Composer").then((m) => m.Composer), {
  ssr: false,
  // About as tall as the editor, so that nothing around it moves (away from
  // under somebody's finger) when it arrives.
  loading: () => <p className="min-h-[860px] pt-16 text-center text-sm text-ink/60">loading the editor…</p>,
});
