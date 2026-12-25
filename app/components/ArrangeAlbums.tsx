"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { SortableLibrary } from "@/lib/supabase/settings";

const ArrangeBoard = dynamic(() => import("./ArrangeBoard").then((m) => m.ArrangeBoard));

export type Arrangeable = { id: string; name: string; src: string | null; hidden: boolean };

/** The albums, and a button that turns them into tiles to put in order. */
export function ArrangeAlbums({
  library,
  albums,
  label,
  children,
}: {
  library: SortableLibrary;
  albums: Arrangeable[];
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        {label}
        {open ? null : (
          <button type="button" onClick={() => setOpen(true)} className="lift rounded-pill border border-pink-100 bg-white px-3 py-1 text-xs font-semibold text-pink-800 hover:border-pink-200">
            ⇄ arrange
          </button>
        )}
      </div>
      {open ? <ArrangeBoard library={library} albums={albums} onClose={() => setOpen(false)} /> : children}
    </>
  );
}
