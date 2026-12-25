"use client";

import { changeTags, parseTags } from "@/lib/tags";

// Join the committed tag list with any uncommitted draft text so the
// hidden field carries everything the user typed, even if they forgot
// to press Enter on the last word.
export function joinTags(committed: string[], draft: string): string {
  const draftTag = draft.trim().toLowerCase();
  if (draftTag && !committed.includes(draftTag)) {
    return [...committed, draftTag].join(", ");
  }
  return committed.join(", ");
}

// Chip-style tag entry. Tags are stored as an array; typing into the
// input and pressing Enter or comma promotes the text to a removable
// capsule. Backspace on an empty input pops the last tag.
export function TagChipInput({
  tags,
  draft,
  setTags,
  setDraft,
}: {
  tags: string[];
  draft: string;
  setTags: (next: string[]) => void;
  setDraft: (next: string) => void;
}) {
  function commitDraft() {
    const t = draft.trim().toLowerCase();
    if (!t) return;
    if (!tags.includes(t)) setTags([...tags, t]);
    setDraft("");
  }
  return (
    // The focus ring goes around the whole field, not just its text part.
    <div className="bg-pink-50 border border-pink-100 rounded-sm px-2 py-1.5 flex flex-wrap items-center gap-1.5 focus-within:border-pink-200 outline-offset-2 outline-pink-400 has-[input:focus-visible]:outline-2">
      {tags.map((t) => (
        <span
          key={t}
          className="inline-flex items-center gap-1 rounded-pill bg-white border border-pink-200 text-xs font-semibold text-pink-800 pl-2 pr-1 py-0.5"
        >
          {t}
          <button
            type="button"
            onClick={() => setTags(tags.filter((x) => x !== t))}
            aria-label={`remove ${t}`}
            className="w-4 h-4 inline-flex items-center justify-center text-pink-400 hover:text-pink-800 hover:bg-pink-50 rounded-full leading-none"
          >
            ×
          </button>
        </span>
      ))}
      <input
        type="text"
        aria-label="new tag"
        value={draft}
        // enterKeyHint nudges most mobile keyboards to show a "Done"
        // or "Return" key; some still don't fire onKeyDown with
        // key="Enter" though, so we also detect a literal "\n" in
        // the value below (which is what the return key inserts on
        // a single-line input on iOS Safari & some Android keyboards
        // when autocorrect is involved).
        enterKeyHint="done"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => {
          const v = e.target.value;
          // Split on comma OR newline so mobile keyboards that insert
          // \n on return-key still capsule the tag without the user
          // having to tap an extra button. Desktop comma flow still
          // works the same way.
          if (/[,，、\n]/.test(v)) {
            setTags(changeTags(tags, parseTags(v), []));
            setDraft("");
          } else {
            setDraft(v);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitDraft();
          } else if (e.key === "Backspace" && draft === "" && tags.length > 0) {
            setTags(tags.slice(0, -1));
          }
        }}
        onBlur={commitDraft}
        placeholder={tags.length === 0 ? "travel, nature…" : ""}
        // (Smaller than 16 px, and an iPhone zooms in on it.)
        className="bg-transparent flex-1 min-w-[100px] text-[16px] sm:text-sm text-ink placeholder:text-pink-400 outline-none! px-1 py-0.5"
      />
      {/* Tap-friendly "add" pill — guarantees there's always a
          visible commit affordance on mobile, even if the keyboard
          omits the return key. */}
      {draft.trim() ? (
        <button
          type="button"
          onClick={commitDraft}
          className="rounded-pill bg-pink-200 text-white border border-pink-200 px-2 py-0.5 text-[11px] font-semibold leading-none"
          aria-label="add tag"
        >
          + add
        </button>
      ) : null}
    </div>
  );
}

// Suggestion chips below the tags input. Click adds the tag to the
// committed list (skipping duplicates).
export function TagSuggestions({
  available,
  current,
  onPick,
}: {
  available: string[];
  current: string[];
  onPick: (tag: string) => void;
}) {
  const currentSet = new Set(current.map((t) => t.toLowerCase()));
  return (
    <div className="flex flex-wrap gap-1.5 pt-1">
      <span className="text-[11px] text-lavender-600 font-semibold mr-1">
        existing:
      </span>
      {available.map((t) => {
        const picked = currentSet.has(t.toLowerCase());
        return (
          <button
            key={t}
            type="button"
            // Leaving the field would turn a half-typed tag into a chip and
            // move this button away under the finger.
            onMouseDown={(e) => e.preventDefault()}
            // Toggle behavior: caller decides what to do based on
            // whether the tag is currently picked. Clicking a picked
            // chip now removes the tag — matches the × on the
            // committed capsule, so admin has two equivalent ways
            // to undo a tag pick.
            onClick={() => onPick(t)}
            title={picked ? "click to remove" : "click to add"}
            className={
              "rounded-pill px-2 py-0.5 text-[11px] font-semibold border transition-colors " +
              (picked
                ? "bg-pink-200 text-white border-pink-200 hover:bg-pink-100 hover:text-pink-800 hover:border-pink-300"
                : "bg-white text-pink-800 border-pink-200 hover:border-pink-400")
            }
          >
            {t}
          </button>
        );
      })}
    </div>
  );
}
