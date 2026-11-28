"use client";

import { useState } from "react";
import type { Album } from "@/lib/supabase/albums";

// Sticky mass-action bar shown when admin has selected one or more
// photos. Hosts delete / hide / unhide / move-to-album / select-all
// / clear, plus a count of how many photos are currently selected.
export function SelectionBar({
  selectedCount,
  albums,
  busy,
  allSelected,
  onSelectAll,
  onClear,
  onDelete,
  onHide,
  onMove,
}: {
  selectedCount: number;
  albums: Album[];
  busy: boolean;
  allSelected: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  onDelete: () => void;
  onHide: (hide: boolean) => void;
  onMove: (albumId: string | null) => void;
}) {
  const [moveOpen, setMoveOpen] = useState(false);
  return (
    <div className="fixed inset-x-0 bottom-3 z-[90] flex justify-center px-3 pointer-events-none">
      <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-pill bg-skynavy-900/90 text-cream border border-cream/30 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-sm px-3 py-2 max-w-full">
        <span className="text-[12px] font-semibold pr-1">
          {selectedCount} selected
        </span>
        <BarBtn
          onClick={onSelectAll}
          disabled={busy}
          active={allSelected}
        >
          {allSelected ? "deselect all" : "select all"}
        </BarBtn>
        <BarBtn onClick={() => onHide(true)} disabled={busy}>
          ◐ hide
        </BarBtn>
        <BarBtn onClick={() => onHide(false)} disabled={busy}>
          ○ unhide
        </BarBtn>
        <div className="relative">
          <BarBtn
            onClick={() => setMoveOpen((v) => !v)}
            disabled={busy}
            active={moveOpen}
          >
            ✿ move to…
          </BarBtn>
          {moveOpen ? (
            <div className="absolute bottom-full mb-2 right-0 min-w-[180px] max-h-[240px] overflow-y-auto rounded-md bg-white text-pink-800 border border-pink-200 shadow-soft py-1">
              <button
                type="button"
                onClick={() => {
                  setMoveOpen(false);
                  onMove(null);
                }}
                disabled={busy}
                className="block w-full text-left px-3 py-1.5 text-[12px] font-semibold hover:bg-pink-50 disabled:opacity-60"
              >
                — uncategorized —
              </button>
              {albums.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setMoveOpen(false);
                    onMove(a.id);
                  }}
                  disabled={busy}
                  className="block w-full text-left px-3 py-1.5 text-[12px] font-semibold hover:bg-pink-50 disabled:opacity-60"
                >
                  {a.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <BarBtn onClick={onDelete} disabled={busy} danger>
          ✕ delete
        </BarBtn>
        <BarBtn onClick={onClear} disabled={busy}>
          done
        </BarBtn>
      </div>
    </div>
  );
}

function BarBtn({
  children,
  onClick,
  disabled,
  active,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        "rounded-pill border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 " +
        (active
          ? "bg-cream/30 text-cream border-cream/40"
          : danger
          ? "bg-pink-400/20 text-pink-100 border-pink-300/50 hover:bg-pink-400/40 hover:text-white"
          : "bg-cream/10 text-cream border-cream/30 hover:bg-cream/20")
      }
    >
      {children}
    </button>
  );
}
