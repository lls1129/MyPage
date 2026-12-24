"use client";

import { useState } from "react";
import type { Album } from "@/lib/supabase/albums";
import { useClearDeletedNotice } from "./DeletedNotice";

// Sticky mass-action bar shown when admin has selected one or more
// photos. Hosts delete / hide / unhide / move-to-album / date /
// select-all / clear, plus a count of how many photos are selected.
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
  onDate,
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
  /** Set "taken on" for all of them: a day (2026-12-20), or null for none. */
  onDate: (day: string | null) => void;
}) {
  const [moveOpen, setMoveOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [day, setDay] = useState("");
  // Both sit at the bottom of the screen.
  useClearDeletedNotice();
  return (
    <div className="fixed inset-x-0 bottom-3 z-[90] flex justify-center px-3 pointer-events-none">
      {/* On a phone the two small windows hang above the bar: next to their
          button they would stick out of the screen. */}
      <div className="pointer-events-auto relative flex flex-wrap items-center gap-2 rounded-pill bg-skynavy-900/90 text-cream border border-cream/30 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-sm px-3 py-2 max-w-full">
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
        <div className="sm:relative">
          <BarBtn
            onClick={() => {
              setMoveOpen((v) => !v);
              setDateOpen(false);
            }}
            disabled={busy}
            active={moveOpen}
          >
            ✿ move to…
          </BarBtn>
          {moveOpen ? (
            <div className="absolute bottom-full mb-2 left-3 sm:left-auto sm:right-0 min-w-[180px] max-h-[240px] overflow-y-auto rounded-md bg-white text-pink-800 border border-pink-200 shadow-soft py-1">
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
        <div className="sm:relative">
          <BarBtn
            onClick={() => {
              setDateOpen((v) => !v);
              setMoveOpen(false);
            }}
            disabled={busy}
            active={dateOpen}
          >
            📅 date…
          </BarBtn>
          {dateOpen ? (
            <div className="absolute bottom-full mb-2 left-3 sm:left-auto sm:right-0 w-[220px] rounded-md bg-white text-pink-800 border border-pink-200 shadow-soft p-3 flex flex-col gap-2">
              <label htmlFor="selection-date" className="text-[11px] font-semibold">
                taken on
              </label>
              <input
                id="selection-date"
                type="date"
                max="9999-12-31"
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className="bg-pink-50 border border-pink-100 rounded-sm px-2 py-1.5 text-sm text-ink focus:outline-none focus:border-pink-200"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy || !day}
                  onClick={() => {
                    setDateOpen(false);
                    onDate(day);
                  }}
                  className="rounded-pill bg-pink-300 text-white border border-pink-300 px-3 py-1 text-[11px] font-semibold disabled:opacity-50"
                >
                  set for all {selectedCount}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setDateOpen(false);
                    onDate(null);
                  }}
                  className="rounded-pill bg-white text-pink-800 border border-pink-100 hover:border-pink-200 px-3 py-1 text-[11px] font-semibold disabled:opacity-50"
                >
                  no date
                </button>
              </div>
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
