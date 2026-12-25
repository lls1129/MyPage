"use client";

import { useState } from "react";
import type { Album } from "@/lib/supabase/albums";
import { atTheBottom } from "@/lib/bottom-edge";
import { changeTags } from "@/lib/tags";
import { useClearDeletedNotice } from "./DeletedNotice";
import { GlobeTool } from "./GlobeTool";
import { TagChipInput, TagSuggestions } from "./TagInput";
import { Icon } from "./Icon";

export type TagTools = {
  /** Every tag used on the site, to pick from. */
  known: string[];
  /** The tags of the selected photos, and how many of them have each. */
  onThem: [tag: string, count: number][];
  onAdd: (tags: string[]) => void;
  onRemove: (tag: string) => void;
};

// Sticky mass-action bar shown when admin has selected one or more
// photos. Hosts delete / hide / unhide / move-to-album / date / tags /
// globe / select-all / clear, plus a count of how many are selected.
export function SelectionBar({
  selected,
  albums,
  busy,
  allSelected,
  onSelectAll,
  onClear,
  onDelete,
  onHide,
  onMove,
  onDate,
  tags,
}: {
  selected: string[];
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
  /** Left out for astrophotos, which have no tags. */
  tags?: TagTools;
}) {
  const selectedCount = selected.length;
  // One small window at a time.
  const [open, setOpen] = useState<"move" | "date" | "tags" | "globe" | null>(null);
  const toggle = (which: typeof open) => setOpen((now) => (now === which ? null : which));
  const [day, setDay] = useState("");
  const [newTags, setNewTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const adding = changeTags(newTags, tagDraft.trim() ? [tagDraft.trim().toLowerCase()] : [], []);
  // Both sit at the bottom of the screen.
  useClearDeletedNotice();
  return (
    <div
      className="fixed inset-x-0 bottom-3 z-[90] flex justify-center px-3 pointer-events-none"
      // (A button that is clicked doesn't take the keyboard in Safari. This does.)
      tabIndex={-1}
      onKeyDown={(e) => {
        // The first Escape closes the small window, the next one (which the
        // grid listens for) ends selecting.
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        setOpen(null);
      }}
    >
      {/* On a phone the small windows hang above the bar: next to their
          button they would stick out of the screen. And "done" goes to the
          end of the first of two rows. */}
      <div ref={atTheBottom} data-testid="selection-bar" className="pointer-events-auto relative flex flex-wrap items-center gap-1.5 sm:gap-2 rounded-[26px] sm:rounded-pill bg-skynavy-900/90 text-cream border border-cream/30 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-sm px-3 py-2 max-w-full">
        <span className="text-[12px] font-semibold pr-1">
          {selectedCount} selected
        </span>
        <BarBtn
          onClick={onSelectAll}
          disabled={busy}
          active={allSelected}
        >
          {allSelected ? "deselect" : "select all"}
        </BarBtn>
        <BarBtn onClick={() => onHide(true)} disabled={busy}>
          ◐ hide
        </BarBtn>
        <BarBtn onClick={() => onHide(false)} disabled={busy}>
          ○ unhide
        </BarBtn>
        <div className="sm:relative max-sm:order-1">
          <BarBtn onClick={() => toggle("move")} disabled={busy} active={open === "move"}>
            <span className="max-sm:hidden">✿ </span>move to…
          </BarBtn>
          {open === "move" ? (
            <div className="absolute bottom-full mb-2 left-3 sm:left-auto sm:right-0 min-w-[180px] max-h-[240px] overflow-y-auto rounded-md bg-white text-pink-800 border border-pink-200 shadow-soft py-1">
              <button
                type="button"
                onClick={() => {
                  setOpen(null);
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
                    setOpen(null);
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
        <div className="sm:relative max-sm:order-1">
          <BarBtn onClick={() => toggle("date")} disabled={busy} active={open === "date"}>
            <Icon name="calendar" className="mr-1 max-sm:hidden" />date…
          </BarBtn>
          {open === "date" ? (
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
                    setOpen(null);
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
                    setOpen(null);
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
        {tags ? (
          <div className="sm:relative max-sm:order-1">
            <BarBtn onClick={() => toggle("tags")} disabled={busy} active={open === "tags"}>
              <span className="max-sm:hidden"># </span>tags…
            </BarBtn>
            {open === "tags" ? (
              <div
                data-testid="selection-tags"
                className="absolute bottom-full mb-2 left-3 sm:left-auto sm:right-0 w-[280px] max-h-[60vh] overflow-y-auto rounded-md bg-white text-pink-800 border border-pink-200 shadow-soft p-3 flex flex-col gap-2"
              >
                <p className="text-[11px] font-semibold">add tags</p>
                <TagChipInput tags={newTags} draft={tagDraft} setTags={setNewTags} setDraft={setTagDraft} />
                {tags.known.length ? (
                  <TagSuggestions
                    available={tags.known}
                    current={newTags}
                    onPick={(t) => setNewTags(newTags.includes(t) ? newTags.filter((x) => x !== t) : [...newTags, t])}
                  />
                ) : null}
                <button
                  type="button"
                  disabled={busy || !adding.length}
                  // Keeps the text field as it is until the click is done.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setOpen(null);
                    tags.onAdd(adding);
                  }}
                  className="self-start rounded-pill bg-pink-300 text-white border border-pink-300 px-3 py-1 text-[11px] font-semibold disabled:opacity-50"
                >
                  add to all {selectedCount}
                </button>
                {tags.onThem.length ? (
                  <div className="border-t border-pink-100 pt-2 mt-1">
                    <p className="text-[11px] font-semibold">on them now · tap to take off</p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {tags.onThem.map(([t, count]) => (
                        <button
                          key={t}
                          type="button"
                          disabled={busy}
                          onClick={() => tags.onRemove(t)}
                          aria-label={`take off ${t}`}
                          title={count < selectedCount ? `on ${count} of these ${selectedCount}` : "on all of them"}
                          className="rounded-pill bg-pink-50 text-pink-800 border border-pink-100 hover:border-pink-300 px-2 py-0.5 text-[11px] font-semibold disabled:opacity-50"
                        >
                          {t}
                          {count < selectedCount ? <span className="text-ink/60"> · {count}</span> : null} ×
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="sm:relative max-sm:order-1">
          <BarBtn onClick={() => toggle("globe")} disabled={busy} active={open === "globe"}>
            <Icon name="earth" className="mr-1 max-sm:hidden" />globe…
          </BarBtn>
          {open === "globe" ? (
            // It hangs above the bar, so if it grew, everything in it would
            // move up under the finger.
            <div
              data-testid="selection-globe"
              className="absolute bottom-full mb-2 left-3 sm:left-auto sm:right-0 w-[280px] h-[360px] max-h-[60vh] rounded-md bg-white text-pink-800 border border-pink-200 shadow-soft p-3 flex flex-col gap-2"
            >
              <GlobeTool ids={selected} />
            </div>
          ) : null}
        </div>
        <BarBtn onClick={onDelete} disabled={busy} danger className="max-sm:order-1">
          ✕ delete
        </BarBtn>
        <BarBtn onClick={onClear} disabled={busy} className="max-sm:ml-auto">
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
  className = "",
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  danger?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        "rounded-pill border px-2 sm:px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 " +
        (active
          ? "bg-cream/30 text-cream border-cream/40"
          : danger
          ? "bg-pink-400/20 text-pink-100 border-pink-300/50 hover:bg-pink-400/40 hover:text-white"
          : "bg-cream/10 text-cream border-cream/30 hover:bg-cream/20") +
        " " +
        className
      }
    >
      {children}
    </button>
  );
}
