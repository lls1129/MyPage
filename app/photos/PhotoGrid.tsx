"use client";

import { optimizedSrc, optimizedSrcSet } from "@/lib/image-url";
import { RenderWorker } from "@/app/components/composer/RenderWorker";
import { applyQuickEdit, makeCopy, requestRenderRepair } from "@/lib/compose/jobs";
import { canUndoDelete, deleteQuestion } from "@/lib/deleted";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Photo } from "@/lib/supabase/photos";

import type { Album } from "@/lib/supabase/albums";
import {
  frameInsetFor,
  frameOuterRadiusFor,
  frameOverlayFor,
  framePadFor,
  resolveDecoration,
} from "../components/cover-decorations";
import { Lightbox } from "./Lightbox";
import { announceDeleted, RecentlyDeletedLink } from "../components/DeletedNotice";
import type { PhotoVersion } from "@/lib/versions";
import { setGridSort } from "../admin/sort-actions";
import { PhotoEditModal } from "./PhotoEditModal";
import { finishedOf } from "@/lib/compose/finished";
import { countTags } from "@/lib/tags";
import {
  changePhotosTags,
  togglePhotoHidden,
  deletePhotos,
  setPhotosHidden,
  setPhotosAlbum,
  setPhotosDate,
  swapPhotoOrder,
  reorderPhotos,
  convertPhotoToAstrophoto,
} from "./admin-actions";
import { PlaySign } from "../components/PlaySign";

// Only the admin selects things, so visitors don't have to download it.
const SelectionBar = dynamic(() => import("../components/SelectionBar").then((m) => m.SelectionBar));

// Sort modes for the photo grid. Default "uploaded" preserves the
// pre-0027 ordering (most-recent upload first). "manual" sorts by
// sort_order, ascending — only meaningful once admin has nudged at
// least one photo via the ↑ / ↓ tile buttons.
type SortMode = "uploaded" | "taken" | "caption" | "manual";

// Short labels — the dropdown sits in the same admin toolbar as
// "+ upload" / ☐ select / show hidden. Long strings push the
// sort to a second row on narrow mobile widths.
const SORT_OPTIONS: { id: SortMode; label: string }[] = [
  { id: "uploaded", label: "uploaded" },
  { id: "taken", label: "taken" },
  { id: "caption", label: "caption" },
  { id: "manual", label: "manual" },
];


export function PhotoGrid({
  photos,
  isAdmin,
  albums = [],
  albumId,
  initialSort = "uploaded",
  deletedCount = 0,
  versions = {},
  knownTags = [],
}: {
  /** Site-wide order (app_settings photos_sort) — visitors see it too. */
  initialSort?: SortMode;
  photos: Photo[];
  isAdmin: boolean;
  albums?: Album[];
  /** When set, the "+ upload" pill pre-selects this album so uploads
   *  from inside an album default to that album, not uncategorized. */
  albumId?: string;
  /** Admin: how many photos are waiting in "recently deleted". */
  deletedCount?: number;
  /** Photos with more than one version (lib/versions.ts). */
  versions?: Record<string, PhotoVersion[]>;
  /** Admin: every tag on the site, to pick from. */
  knownTags?: string[];
}) {
  const router = useRouter();
  const [chosenTag, setTag] = useState<string>("all");
  // The photo in the viewer. It is remembered by its id, because the list
  // can change underneath it (a copy comes in, another photo is deleted);
  // `at` is its place, for when the photo itself is gone from the list.
  const [open, setOpen] = useState<{ id: string; at: number } | null>(null);
  const [editing, setEditing] = useState<Photo | null>(null);
  // Default-on when ?show=all is in the URL — used by the upload
  // editor's "view in album" deep link so admin lands on a page
  // already showing the photo they just uploaded (which may be
  // hidden). Admin can still toggle off via the show-hidden pill.
  const searchParams = useSearchParams();
  const wantsAllVisible = searchParams.get("show") === "all";
  const [showHidden, setShowHidden] = useState<boolean>(wantsAllVisible);
  const [pending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  // Drag-and-drop reorder state — admin grabs a tile and drops it
  // anywhere in the grid (manual sort mode only). Ref instead of
  // state so we don't re-render the whole grid on each drag tick.
  const dragSrcId = useRef<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [dropAfter, setDropAfter] = useState(false);
  // Sort is a site-wide setting: the server passes the saved order,
  // visitors see it, and admin's menu changes save it for everyone.
  const [sortMode, setSortModeLocal] = useState<SortMode>(initialSort);
  function setSortMode(mode: SortMode) {
    setSortModeLocal(mode);
    if (isAdmin) runAction(() => setGridSort("photos", mode));
  }
  // Multi-select / mass-action state. When selectMode is on, photo
  // tiles render with a check overlay and clicking toggles selection
  // instead of opening the lightbox. The action bar at the bottom of
  // the page surfaces delete / hide / unhide / move-to-album wired
  // to the bulk server actions.
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set()
  );
  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds(new Set());
  }
  // Esc cancels selection mode — matches the editor / lightbox UX.
  useEffect(() => {
    if (!selectMode) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") exitSelectMode();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectMode]);

  const visible = useMemo(
    () => (isAdmin && showHidden ? photos : photos.filter((p) => !p.hidden)),
    [photos, isAdmin, showHidden]
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    visible.forEach((p) => p.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [visible]);
  // The last photo with that tag may just have lost it.
  const tag = allTags.includes(chosenTag) ? chosenTag : "all";

  const tagFiltered = useMemo(
    () =>
      tag === "all" ? visible : visible.filter((p) => p.tags.includes(tag)),
    [visible, tag]
  );

  // Apply the chosen sort. Photos arrive from the server ordered by
  // created_at desc, so "uploaded" is a no-op; the other modes do a
  // client-side resort. Compares the relevant field with safe
  // fallbacks for nulls / missing values so a single bad row doesn't
  // collapse the order.
  const filtered = useMemo(() => {
    const list = [...tagFiltered];
    if (sortMode === "taken") {
      list.sort((a, b) => {
        const at = a.taken_at ? Date.parse(a.taken_at) : 0;
        const bt = b.taken_at ? Date.parse(b.taken_at) : 0;
        return bt - at; // newest first
      });
    } else if (sortMode === "caption") {
      list.sort((a, b) => {
        const ac = (a.caption ?? "").toLowerCase();
        const bc = (b.caption ?? "").toLowerCase();
        return ac < bc ? -1 : ac > bc ? 1 : 0;
      });
    } else if (sortMode === "manual") {
      list.sort((a, b) => {
        const av = a.sort_order ?? 0;
        const bv = b.sort_order ?? 0;
        if (av !== bv) return av - bv;
        // Tie-break by created_at desc so untouched rows keep their
        // upload-order until admin nudges them.
        return (
          (b.created_at ? Date.parse(b.created_at) : 0) -
          (a.created_at ? Date.parse(a.created_at) : 0)
        );
      });
    }
    return list;
  }, [tagFiltered, sortMode]);

  const openIdx = useMemo(() => {
    if (!open || filtered.length === 0) return null;
    const i = filtered.findIndex((p) => p.id === open.id);
    return i >= 0 ? i : Math.min(open.at, filtered.length - 1);
  }, [open, filtered]);

  // Nothing left to show (the album's only photo was hidden): closed for good.
  useEffect(() => {
    if (open && filtered.length === 0) setOpen(null);
  }, [open, filtered]);

  // Deep link: /photos?photo=<id> (and album pages) opens the lightbox
  // on that photo — used by the lightbox "share" button. Read once on
  // mount, then mirror the open photo back into the URL with
  // replaceState so a copied address bar link works too.
  const deepLinkRead = useRef(false);
  useEffect(() => {
    if (deepLinkRead.current || filtered.length === 0) return;
    deepLinkRead.current = true;
    const id = new URLSearchParams(window.location.search).get("photo");
    if (!id) return;
    const i = filtered.findIndex((p) => p.id === id);
    if (i >= 0) setOpen({ id, at: i });
  }, [filtered]);
  useEffect(() => {
    if (!deepLinkRead.current) return;
    const url = new URL(window.location.href);
    const id = openIdx !== null ? filtered[openIdx]?.id : undefined;
    if (id) url.searchParams.set("photo", id);
    else url.searchParams.delete("photo");
    if (url.href !== window.location.href)
      window.history.replaceState(window.history.state, "", url.href);
  }, [openIdx, filtered]);

  function openVersion(id: string) {
    const here = photos.find((p) => p.id === id);
    if (!here) {
      // It lives in another album; /photos forwards there.
      router.push(`/photos?photo=${encodeURIComponent(id)}`);
      return;
    }
    if (!filtered.includes(here)) {
      setTag("all");
      if (here.hidden) setShowHidden(true);
    }
    setOpen({ id, at: openIdx ?? 0 });
  }

  // Lookup map for resolving per-photo decoration fallback to the
  // photo's album. Computed once per `albums` change.
  const albumMap = useMemo(
    () => new Map(albums.map((a) => [a.id, a])),
    [albums]
  );

  const hiddenCount = useMemo(
    () => photos.filter((p) => p.hidden).length,
    [photos]
  );

  function chooseTag(next: string) {
    setTag(next);
    setOpen(null);
  }

  function runAction(fn: () => Promise<{ ok: true } | { ok: boolean; error?: string }>) {
    startTransition(async () => {
      setActionError(null);
      const result = await fn();
      if (!result.ok) {
        setActionError(("error" in result && result.error) || "Action failed.");
        return;
      }
      // Hiding / moving / deleting can change an album's auto-picked
      // cover or a photo's inherited filter.
      requestRenderRepair();
      router.refresh();
    });
  }

  function onToggleHidden(photo: Photo) {
    runAction(() => togglePhotoHidden(photo.id, !photo.hidden));
  }

  function onRotateLeft(photo: Photo) {
    runAction(() => applyQuickEdit("photo", photo.id, { rotate: "left" }));
  }

  function onRotateRight(photo: Photo) {
    runAction(() => applyQuickEdit("photo", photo.id, { rotate: "right" }));
  }

  function remove(ids: string[], what: string, after?: () => void) {
    runAction(async () => {
      const r = await deletePhotos(ids);
      if (!r.ok) return r;
      announceDeleted(r.undoable ? { kind: "photo", ids, what } : null);
      after?.();
      return r;
    });
  }

  function onDelete(photo: Photo) {
    if (!confirm(deleteQuestion(`“${photo.caption || "untitled"}”`, canUndoDelete(photo)))) return;
    remove([photo.id], "1 photo");
    setOpen(null);
  }

  // Another version of the same photo, opened in the editor right away.
  function onCopy(photo: Photo) {
    startTransition(async () => {
      setActionError(null);
      try {
        const copy = await makeCopy("photo", photo.id);
        router.refresh();
        setEditing(copy);
        // Copied from the open viewer: it moves on to the copy as soon as
        // that is in the list.
        if (openIdx !== null) setOpen({ id: copy.id, at: openIdx });
      } catch (e) {
        setActionError(e instanceof Error ? e.message : "couldn’t make a copy.");
      }
    });
  }

  function onConvertToAstro(photo: Photo) {
    if (
      !confirm(
        `Move this photo into the astrophotos album? You’ll be able to edit the object name + technical metadata afterward.`
      )
    )
      return;
    startTransition(async () => {
      setActionError(null);
      const result = await convertPhotoToAstrophoto(photo.id);
      if (!result.ok) {
        setActionError(result.error ?? "Convert failed.");
        return;
      }
      router.push("/astronomy");
    });
  }

  function onEdit(photo: Photo) {
    setEditing(photo);
  }

  return (
    <>
      {isAdmin ? <RenderWorker /> : null}
      {isAdmin ? (
        <div className="flex flex-wrap items-center gap-2 -mb-2">
          <Link
            href={
              albumId
                ? `/admin/photos/upload?album=${encodeURIComponent(albumId)}`
                : "/admin/photos/upload"
            }
            className="lift inline-flex items-center rounded-pill px-3.5 py-1.5 text-sm font-semibold bg-pink-200 text-white border border-pink-200 shadow-soft hover:border-pink-400"
          >
            + upload{albumId ? " here" : ""}
          </Link>
          <button
            type="button"
            onClick={() => {
              if (selectMode) exitSelectMode();
              else setSelectMode(true);
            }}
            aria-pressed={selectMode}
            className={
              "lift inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-sm font-semibold border " +
              (selectMode
                ? "bg-pink-300 text-white border-pink-300"
                : "bg-white text-pink-800 border-pink-100 hover:border-pink-200")
            }
          >
            {selectMode ? "✓ selecting" : "☐ select"}
            {selectedIds.size > 0 ? (
              <span className="text-[11px] bg-pink-100/80 text-pink-700 rounded-full px-1.5">
                {selectedIds.size}
              </span>
            ) : null}
          </button>
          {hiddenCount > 0 ? (
            <button
              type="button"
              onClick={() => setShowHidden((v) => !v)}
              aria-pressed={showHidden}
              className={
                "lift inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-sm font-semibold border " +
                (showHidden
                  ? "bg-lavender-100 text-lavender-800 border-lavender-200"
                  : "bg-white text-lavender-600 border-pink-100 hover:border-pink-200")
              }
            >
              {showHidden ? "✓ showing hidden" : "show hidden"}
              <span className="text-[11px] bg-lavender-50 text-lavender-600 rounded-full px-1.5">
                {hiddenCount}
              </span>
            </button>
          ) : null}
          <label className="inline-flex items-center gap-1.5 text-[12px] text-pink-700 font-semibold">
            <span className="text-pink-600">sort</span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="bg-white border border-pink-200 rounded-pill px-2.5 py-1 text-[12px] font-semibold focus:outline-none focus:border-pink-400"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <RecentlyDeletedLink count={deletedCount} />
          {actionError ? (
            <span className="text-xs text-pink-600 font-semibold">
              {actionError}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <FilterPill
          label="all"
          count={visible.length}
          active={tag === "all"}
          onClick={() => chooseTag("all")}
        />
        {allTags.map((t) => {
          const count = visible.filter((p) => p.tags.includes(t)).length;
          return (
            <FilterPill
              key={t}
              label={t}
              count={count}
              active={tag === t}
              onClick={() => chooseTag(t)}
            />
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-lavender-600 mt-6 text-center">
          ✿ no photos match this tag yet
        </p>
      ) : (
        <MasonryGrid
          photos={filtered}
          albumMap={albumMap}
          isAdmin={isAdmin}
          selectMode={selectMode}
          selectedIds={selectedIds}
          onToggleSelect={toggleSelected}
          manualOrder={sortMode === "manual"}
          dropTargetId={dropTargetId}
          dropAfter={dropAfter}
          onMoveUp={(i) => {
            if (i <= 0) return;
            const a = filtered[i];
            const b = filtered[i - 1];
            runAction(() => swapPhotoOrder(a.id, b.id));
          }}
          onMoveDown={(i) => {
            if (i >= filtered.length - 1) return;
            const a = filtered[i];
            const b = filtered[i + 1];
            runAction(() => swapPhotoOrder(a.id, b.id));
          }}
          onDragStart={(id) => {
            dragSrcId.current = id;
            setDropTargetId(null);
          }}
          onDragOverTile={(id, after) => {
            if (!dragSrcId.current || dragSrcId.current === id) return;
            setDropTargetId(id);
            setDropAfter(after);
          }}
          onDragEnd={() => {
            dragSrcId.current = null;
            setDropTargetId(null);
          }}
          onDropOnTile={(id, after) => {
            const srcId = dragSrcId.current;
            dragSrcId.current = null;
            setDropTargetId(null);
            if (!srcId || srcId === id) return;
            // Compute new ordered ids: remove src from its current
            // position, then insert before or after the target.
            const remaining = filtered.filter((p) => p.id !== srcId);
            const targetIdx = remaining.findIndex((p) => p.id === id);
            if (targetIdx < 0) return;
            const insertAt = after ? targetIdx + 1 : targetIdx;
            const orderedIds = [
              ...remaining.slice(0, insertAt).map((p) => p.id),
              srcId,
              ...remaining.slice(insertAt).map((p) => p.id),
            ];
            runAction(() => reorderPhotos(orderedIds));
          }}
          onOpen={(i) => setOpen({ id: filtered[i].id, at: i })}
          onEdit={onEdit}
          onToggleHidden={onToggleHidden}
          onRotateLeft={onRotateLeft}
          onRotateRight={onRotateRight}
          onCopy={onCopy}
          onDelete={onDelete}
          busy={pending}
        />
      )}

      {selectMode && selectedIds.size > 0 ? (
        <SelectionBar
          selected={Array.from(selectedIds)}
          albums={albums}
          busy={pending}
          allSelected={
            filtered.length > 0 &&
            filtered.every((p) => selectedIds.has(p.id))
          }
          onSelectAll={() => {
            // Toggle: if every visible photo is already selected,
            // deselect them; otherwise extend the selection to all
            // currently-visible photos. Keeps any already-selected
            // ids from a wider view in the not-all case.
            const allOn =
              filtered.length > 0 &&
              filtered.every((p) => selectedIds.has(p.id));
            if (allOn) {
              setSelectedIds((prev) => {
                const next = new Set(prev);
                for (const p of filtered) next.delete(p.id);
                return next;
              });
            } else {
              setSelectedIds(
                (prev) => new Set([...prev, ...filtered.map((p) => p.id)])
              );
            }
          }}
          onClear={exitSelectMode}
          onDelete={() => {
            const ids = Array.from(selectedIds);
            const what = `${ids.length} photo${ids.length === 1 ? "" : "s"}`;
            if (!window.confirm(deleteQuestion(what, photos.some(canUndoDelete)))) return;
            remove(ids, what, exitSelectMode);
          }}
          onHide={(hide) => {
            const ids = Array.from(selectedIds);
            runAction(async () => {
              const r = await setPhotosHidden(ids, hide);
              if (r.ok) exitSelectMode();
              return { ok: r.ok, error: r.error };
            });
          }}
          onMove={(targetAlbumId) => {
            const ids = Array.from(selectedIds);
            runAction(async () => {
              const r = await setPhotosAlbum(ids, targetAlbumId);
              if (r.ok) exitSelectMode();
              return { ok: r.ok, error: r.error };
            });
          }}
          onDate={(day) => {
            const ids = Array.from(selectedIds);
            runAction(async () => {
              const r = await setPhotosDate(ids, day);
              if (r.ok) exitSelectMode();
              return r;
            });
          }}
          tags={{
            known: knownTags,
            onThem: countTags(photos.filter((p) => selectedIds.has(p.id))),
            onAdd: (add) =>
              runAction(async () => {
                const r = await changePhotosTags(Array.from(selectedIds), { add });
                if (r.ok) exitSelectMode();
                return r;
              }),
            onRemove: (tag) => runAction(() => changePhotosTags(Array.from(selectedIds), { remove: [tag] })),
          }}
        />
      ) : null}

      {openIdx !== null ? (
        <Lightbox
          photos={filtered}
          albums={albums}
          index={openIdx}
          isAdmin={isAdmin}
          onClose={() => setOpen(null)}
          onChange={(i) => setOpen({ id: filtered[i].id, at: i })}
          onEdit={onEdit}
          onToggleHidden={onToggleHidden}
          onRotateLeft={onRotateLeft}
          onRotateRight={onRotateRight}
          onCopy={onCopy}
          onConvertToAstro={onConvertToAstro}
          onDelete={onDelete}
          busy={pending}
          paused={editing !== null}
          versions={versions}
          onOpenVersion={openVersion}
        />
      ) : null}

      {editing ? (
        <PhotoEditModal
          key={editing.id}
          photo={editing}
          albums={albums}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

// Pick a column count from the current window width. Matches the
// Tailwind breakpoints we use elsewhere (sm = 640, lg = 1024).
function useColumnCount(): number {
  // Start from the server's value (3) so hydration matches — reading
  // window.innerWidth in the initializer made phones hydrate with 1
  // column against 3 server-rendered ones (hydration error + the
  // whole grid re-rendered). useLayoutEffect corrects it before the
  // first paint, so there's no visible 3-column flash on mobile.
  const [cols, setCols] = useState(3);
  useLayoutEffect(() => {
    function update() {
      const w = window.innerWidth;
      const next = w >= 1024 ? 3 : w >= 640 ? 2 : 1;
      setCols((cur) => (cur === next ? cur : next));
    }
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return cols;
}

// The photos in columns. (CSS columns were hiding photos in columns 2/3 on
// PC.) Each photo goes where there's the most room, so the columns end at
// about the same height. On phones there's one column.
function MasonryGrid({
  photos,
  albumMap,
  isAdmin,
  selectMode,
  selectedIds,
  onToggleSelect,
  manualOrder,
  dropTargetId,
  dropAfter,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragOverTile,
  onDragEnd,
  onDropOnTile,
  onOpen,
  onEdit,
  onToggleHidden,
  onRotateLeft,
  onRotateRight,
  onCopy,
  onDelete,
  busy,
}: {
  photos: Photo[];
  albumMap: Map<string, Album>;
  isAdmin: boolean;
  selectMode: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  manualOrder: boolean;
  dropTargetId: string | null;
  dropAfter: boolean;
  onMoveUp: (i: number) => void;
  onMoveDown: (i: number) => void;
  onDragStart: (id: string) => void;
  onDragOverTile: (id: string, after: boolean) => void;
  onDragEnd: () => void;
  onDropOnTile: (id: string, after: boolean) => void;
  onOpen: (i: number) => void;
  onEdit: (p: Photo) => void;
  onToggleHidden: (p: Photo) => void;
  onRotateLeft: (p: Photo) => void;
  onRotateRight: (p: Photo) => void;
  onCopy: (p: Photo) => void;
  onDelete: (p: Photo) => void;
  busy: boolean;
}) {
  const cols = useColumnCount();
  const buckets = useMemo(() => {
    const out = Array.from({ length: cols }, () => ({ height: 0, tiles: [] as { photo: Photo; globalIndex: number }[] }));
    photos.forEach((photo, globalIndex) => {
      const pic = finishedOf(photo);
      const emptiest = out.reduce((a, b) => (b.height < a.height - 0.01 ? b : a));
      emptiest.tiles.push({ photo, globalIndex });
      emptiest.height += (pic?.w && pic?.h ? pic.h / pic.w : 1) + 0.05;
    });
    return out.map((column) => column.tiles);
  }, [photos, cols]);

  return (
    <div
      className="grid gap-4 mt-2"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {buckets.map((bucket, ci) => (
        <div key={ci} className="flex flex-col gap-4 min-w-0">
          {bucket.map(({ photo, globalIndex }) => {
            const album = photo.album_id
              ? albumMap.get(photo.album_id) ?? null
              : null;
            const decor = resolveDecoration(photo, album);
            return (
              <PhotoTile
                key={photo.id}
                photo={photo}
                frame={decor.frame}
                frameWidth={decor.frameWidth}
                isAdmin={isAdmin}
                selectMode={selectMode}
                selected={selectedIds.has(photo.id)}
                onToggleSelect={() => onToggleSelect(photo.id)}
                manualOrder={manualOrder}
                isFirst={globalIndex === 0}
                isLast={globalIndex === photos.length - 1}
                isDropTarget={dropTargetId === photo.id}
                dropAfter={dropAfter}
                onMoveUp={() => onMoveUp(globalIndex)}
                onMoveDown={() => onMoveDown(globalIndex)}
                onDragStart={() => onDragStart(photo.id)}
                onDragOverTile={(after) => onDragOverTile(photo.id, after)}
                onDragEnd={onDragEnd}
                onDropOnTile={(after) => onDropOnTile(photo.id, after)}
                eager={globalIndex < 6}
                onOpen={() => onOpen(globalIndex)}
                onEdit={() => onEdit(photo)}
                onToggleHidden={() => onToggleHidden(photo)}
                onRotateLeft={() => onRotateLeft(photo)}
                onRotateRight={() => onRotateRight(photo)}
                onCopy={() => onCopy(photo)}
                onDelete={() => onDelete(photo)}
                busy={busy}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

function PhotoTile({
  photo,
  frame,
  frameWidth,
  isAdmin,
  selectMode,
  selected,
  onToggleSelect,
  manualOrder,
  isFirst,
  isLast,
  isDropTarget,
  dropAfter,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragOverTile,
  onDragEnd,
  onDropOnTile,
  eager,
  onOpen,
  onEdit,
  onToggleHidden,
  onRotateLeft,
  onRotateRight,
  onCopy,
  onDelete,
  busy,
}: {
  photo: Photo;
  frame: string | null;
  frameWidth: string;
  isAdmin: boolean;
  selectMode: boolean;
  selected: boolean;
  onToggleSelect: () => void;
  manualOrder: boolean;
  isFirst: boolean;
  isLast: boolean;
  isDropTarget: boolean;
  dropAfter: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDragStart: () => void;
  onDragOverTile: (after: boolean) => void;
  onDragEnd: () => void;
  onDropOnTile: (after: boolean) => void;
  eager: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onToggleHidden: () => void;
  onRotateLeft: () => void;
  onRotateRight: () => void;
  onCopy: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const frameClass = frameOverlayFor(frame, frameWidth);
  // Solid frames paint their own outer outline + shape, so we drop
  // the wrapper's pink border + bg-pink-50 + small rounded-md and
  // adopt the frame's outer radius so the photo clips along the
  // frame's curve. Padding shrinks the photo so it fits inside the
  // frame's inner edge (rather than under the painted border) —
  // safe now because the bg is transparent for solid frames so the
  // padded area shows the frame's cream paint, not pink. Decorative
  // frames keep the original wrapper chrome with no padding so the
  // border sits decoratively on top of a full-size photo.
  const isSolidFrame = !!frameInsetFor(frame, frameWidth);
  const outerRadiusClass =
    frameOuterRadiusFor(frame, frameWidth) ||
    (isSolidFrame ? "" : "rounded-md");
  const padClass = isSolidFrame ? framePadFor(frame, frameWidth) : "";
  // The finished picture already has crop / rotation / flip / filter /
  // overlays baked in — the tile is just that image inside its frame.
  const pic = finishedOf(photo);
  const effectiveAspect = pic?.w && pic?.h ? `${pic.w} / ${pic.h}` : undefined;
  // Drag handlers — wired only in manual-sort mode for admin so the
  // ↑↓ chips and drag interactions land on the same code path.
  const draggable = isAdmin && manualOrder && !selectMode;
  return (
    <div
      className={
        "group block w-full relative overflow-hidden lift " +
        outerRadiusClass +
        " " +
        padClass +
        " " +
        (isSolidFrame
          ? "shadow-soft "
          : "bg-pink-50 border shadow-soft ") +
        (photo.hidden
          ? isSolidFrame
            ? "ring-2 ring-lavender-100"
            : "border-lavender-200 ring-2 ring-lavender-100"
          : isSolidFrame
          ? ""
          : "border-pink-100 hover:border-pink-200") +
        (selected ? " outline outline-2 outline-pink-400 outline-offset-2" : "") +
        (draggable ? " cursor-grab active:cursor-grabbing" : "")
      }
      style={{ aspectRatio: effectiveAspect }}
      data-photo-id={photo.id}
      draggable={draggable}
      onDragStart={
        draggable
          ? (e) => {
              e.dataTransfer.effectAllowed = "move";
              // Required for Firefox to actually start the drag.
              e.dataTransfer.setData("text/plain", photo.id);
              onDragStart();
            }
          : undefined
      }
      onDragOver={
        draggable
          ? (e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              const rect = (
                e.currentTarget as HTMLDivElement
              ).getBoundingClientRect();
              const after = e.clientY - rect.top > rect.height / 2;
              onDragOverTile(after);
            }
          : undefined
      }
      onDragEnd={draggable ? onDragEnd : undefined}
      onDrop={
        draggable
          ? (e) => {
              e.preventDefault();
              const rect = (
                e.currentTarget as HTMLDivElement
              ).getBoundingClientRect();
              const after = e.clientY - rect.top > rect.height / 2;
              onDropOnTile(after);
            }
          : undefined
      }
    >
      <button
        type="button"
        onClick={selectMode ? onToggleSelect : onOpen}
        className={"relative block w-full h-full text-left overflow-hidden " + (isSolidFrame ? "rounded-[inherit]" : "")}
        aria-label={
          selectMode
            ? selected
              ? "deselect photo"
              : "select photo"
            : (photo.video_url ? "video: " : "") + (photo.caption || "open photo")
        }
      >
        {pic ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={optimizedSrc(pic.src, 828)}
            srcSet={optimizedSrcSet(pic.src)}
            sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
            alt={photo.caption || ""}
            width={pic.w ?? undefined}
            height={pic.h ?? undefined}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            className={"block w-full h-full object-cover " + (photo.hidden ? "opacity-60" : "")}
          />
        ) : null}
      </button>

      <PlaySign photo={photo} />

      {/* Frame — a plain border box around the finished picture. */}
      {frameClass ? (
        <div className={"absolute inset-0 pointer-events-none " + frameClass} aria-hidden />
      ) : null}

      {photo.hidden ? (
        <span className="absolute top-2 left-2 text-[10px] uppercase tracking-wide font-bold rounded-pill bg-lavender-100 text-lavender-800 px-2 py-0.5 border border-lavender-200">
          hidden
        </span>
      ) : null}

      {/* Selection state — checkbox-style chip in the top-right
          corner when select mode is active. Pointer-events disabled
          so the click goes through to the photo wrapper (which
          handles toggle in select mode). */}
      {selectMode ? (
        <span
          className={
            "pointer-events-none absolute top-2 right-2 w-6 h-6 rounded-full border-2 flex items-center justify-center text-[12px] font-bold shadow-soft " +
            (selected
              ? "bg-pink-300 text-white border-pink-300"
              : "bg-cream/90 text-pink-700 border-pink-300/70")
          }
          aria-hidden
        >
          {selected ? "✓" : ""}
        </span>
      ) : null}

      {photo.caption ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 px-3 py-2 bg-gradient-to-t from-skynavy-900/80 via-skynavy-900/40 to-transparent text-cream text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity">
          {photo.caption}
        </span>
      ) : null}

      {/* Drop-target indicator — appears as a thick pink bar at
          the top or bottom edge to show where the dragged photo
          will land. */}
      {isDropTarget ? (
        <div
          className="pointer-events-none absolute left-0 right-0 h-1 bg-pink-400 z-10"
          style={dropAfter ? { bottom: 0 } : { top: 0 }}
          aria-hidden
        />
      ) : null}

      {/* Manual-sort ↑↓ chips — only shown when admin picked the
          "manual order" sort, since these only edit sort_order
          (irrelevant in other modes). Sit at the bottom-left so
          they don't clash with the admin action cluster top-right. */}
      {isAdmin && manualOrder && !selectMode ? (
        <div className="absolute bottom-2 left-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <IconBtn
            label="move earlier"
            onClick={onMoveUp}
            disabled={busy || isFirst}
          >
            ↑
          </IconBtn>
          <IconBtn
            label="move later"
            onClick={onMoveDown}
            disabled={busy || isLast}
          >
            ↓
          </IconBtn>
        </div>
      ) : null}

      {isAdmin ? (
        <div className="absolute top-2 right-2 flex flex-wrap items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          {photo.video_url ? null : (
            <>
              <IconBtn label="rotate left" onClick={onRotateLeft} disabled={busy}>
                ↶
              </IconBtn>
              <IconBtn label="rotate right" onClick={onRotateRight} disabled={busy}>
                ↷
              </IconBtn>
            </>
          )}
          <IconBtn label="edit" onClick={onEdit} disabled={busy}>
            ✎
          </IconBtn>
          <IconBtn label="make a copy to edit" onClick={onCopy} disabled={busy}>
            ⧉
          </IconBtn>
          <IconBtn
            label={photo.hidden ? "show" : "hide"}
            onClick={onToggleHidden}
            disabled={busy}
          >
            {photo.hidden ? "○" : "◐"}
          </IconBtn>
          <IconBtn label="delete" onClick={onDelete} disabled={busy} danger>
            ✕
          </IconBtn>
        </div>
      ) : null}
    </div>
  );
}

function IconBtn({
  children,
  label,
  onClick,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={
        "w-7 h-7 rounded-full text-sm font-semibold backdrop-blur bg-cream/85 border shadow-soft hover:bg-cream flex items-center justify-center transition-colors disabled:opacity-50 disabled:cursor-wait " +
        (danger
          ? "text-pink-800 border-pink-200 hover:border-pink-400"
          : "text-pink-700 border-pink-100 hover:border-pink-200")
      }
    >
      {children}
    </button>
  );
}

function FilterPill({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        "lift inline-flex max-w-full items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-sm font-semibold border transition-colors " +
        (active
          ? "bg-pink-200 text-white border-pink-200 shadow-soft"
          : "bg-white text-pink-800 border-pink-100 hover:border-pink-200")
      }
    >
      <span className="truncate">{label}</span>
      <span
        className={
          "text-[11px] font-semibold rounded-full px-1.5 " +
          (active ? "bg-white/20 text-white" : "bg-pink-50 text-pink-600")
        }
      >
        {count}
      </span>
    </button>
  );
}

