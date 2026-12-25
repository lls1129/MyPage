"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { RenderWorker } from "@/app/components/composer/RenderWorker";
import { applyQuickEdit, makeCopy, requestRenderRepair } from "@/lib/compose/jobs";
import { canUndoDelete, deleteQuestion } from "@/lib/deleted";
import { photoDateLabel } from "@/lib/photo-date";
import { announceDeleted, RecentlyDeletedLink } from "../../components/DeletedNotice";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Astrophoto } from "@/lib/supabase/astrophotos";
import type { Album } from "@/lib/supabase/albums";
import { AstrophotoEditModal } from "./AstrophotoEditModal";
import { PhotoComposition } from "../../components/PhotoComposition";
import {
  toggleAstrophotoHidden,
  deleteAstrophotos,
  setAstrophotosHidden,
  setAstrophotosAlbum,
  setAstrophotosDate,
  reorderAstrophotos,
} from "../admin-actions";
import { setGridSort } from "../../admin/sort-actions";
import type { GridSortMode } from "@/lib/supabase/settings";

// Only the admin selects things, so visitors don't have to download it.
const SelectionBar = dynamic(() => import("../../components/SelectionBar").then((m) => m.SelectionBar));

const SORT_OPTIONS: { id: GridSortMode; label: string }[] = [
  { id: "uploaded", label: "uploaded" },
  { id: "taken", label: "taken" },
  { id: "caption", label: "name" },
  { id: "manual", label: "manual" },
];

function sortAstrophotos(list: Astrophoto[], mode: GridSortMode): Astrophoto[] {
  const out = [...list];
  const created = (p: Astrophoto) => (p.created_at ? Date.parse(p.created_at) : 0);
  if (mode === "taken") {
    out.sort((a, b) => (b.taken_at ? Date.parse(b.taken_at) : 0) - (a.taken_at ? Date.parse(a.taken_at) : 0));
  } else if (mode === "caption") {
    out.sort((a, b) => (a.object_name || "").localeCompare(b.object_name || ""));
  } else if (mode === "manual") {
    out.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || created(b) - created(a));
  } else {
    out.sort((a, b) => created(b) - created(a));
  }
  return out;
}

function quickDetail(p: Astrophoto): string {
  const parts: string[] = [];
  if (p.exposure_stack) parts.push(p.exposure_stack);
  else if (p.telescope) parts.push(p.telescope);
  if (p.camera && parts.length < 1) parts.push(p.camera);
  return parts.join(" · ");
}
export function AstrophotoGrid({
  astrophotos,
  isAdmin,
  albums = [],
  albumId,
  initialSort = "uploaded",
  deletedCount = 0,
}: {
  /** Admin: how many are waiting in "recently deleted". */
  deletedCount?: number;
  /** Site-wide order (app_settings astrophotos_sort). */
  initialSort?: GridSortMode;
  astrophotos: Astrophoto[];
  isAdmin: boolean;
  albums?: Album[];
  /** When set, the "+ upload" pill pre-selects this album. */
  albumId?: string;
}) {
  const router = useRouter();
  const [showHidden, setShowHidden] = useState(false);
  const [editing, setEditing] = useState<Astrophoto | null>(null);
  const [pending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);

  // Multi-select / mass-action state — mirrors the /photos grid.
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
  useEffect(() => {
    if (!selectMode) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") exitSelectMode();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectMode]);

  const visible = useMemo(
    () => (isAdmin && showHidden ? astrophotos : astrophotos.filter((p) => !p.hidden)),
    [astrophotos, isAdmin, showHidden]
  );

  // Site-wide sort (visitors see admin's choice). In manual mode an
  // optimistic id order applies immediately while the save runs.
  const [sortMode, setSortModeLocal] = useState<GridSortMode>(initialSort);
  const [manualIds, setManualIds] = useState<string[] | null>(null);
  useEffect(() => setManualIds(null), [astrophotos]);
  function setSortMode(mode: GridSortMode) {
    setSortModeLocal(mode);
    if (isAdmin) runAction(() => setGridSort("astrophotos", mode));
  }
  const sorted = useMemo(() => {
    const base = sortAstrophotos(visible, sortMode);
    if (sortMode !== "manual" || !manualIds) return base;
    const pos = new Map(manualIds.map((id, i) => [id, i]));
    return [...base].sort((a, b) => (pos.get(a.id) ?? 1e9) - (pos.get(b.id) ?? 1e9));
  }, [visible, sortMode, manualIds]);
  const manual = isAdmin && sortMode === "manual" && !selectMode;
  const dragSrc = useRef<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  function commitOrder(ids: string[]) {
    setManualIds(ids);
    runAction(() => reorderAstrophotos(ids));
  }
  function moveBy(id: string, delta: number) {
    const ids = sorted.map((p) => p.id);
    const i = ids.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    commitOrder(ids);
  }
  function dropOn(targetId: string) {
    const src = dragSrc.current;
    dragSrc.current = null;
    setDropTarget(null);
    if (!src || src === targetId) return;
    const ids = sorted.map((p) => p.id).filter((id) => id !== src);
    const at = ids.indexOf(targetId);
    // Dropping on a later tile places after it, earlier → before it.
    const srcIdx = sorted.findIndex((p) => p.id === src);
    const tgtIdx = sorted.findIndex((p) => p.id === targetId);
    ids.splice(srcIdx < tgtIdx ? at + 1 : at, 0, src);
    commitOrder(ids);
  }

  const hiddenCount = useMemo(
    () => astrophotos.filter((p) => p.hidden).length,
    [astrophotos]
  );

  function runAction(fn: () => Promise<{ ok: true } | { ok: boolean; error?: string }>) {
    startTransition(async () => {
      setActionError(null);
      const result = await fn();
      if (!result.ok) {
        setActionError(("error" in result && result.error) || "Action failed.");
        return;
      }
      requestRenderRepair();
      router.refresh();
    });
  }

  function onToggleHidden(p: Astrophoto) {
    runAction(() => toggleAstrophotoHidden(p.id, !p.hidden));
  }
  function onRotateLeft(p: Astrophoto) {
    runAction(() => applyQuickEdit("astrophoto", p.id, { rotate: "left" }));
  }
  function onRotateRight(p: Astrophoto) {
    runAction(() => applyQuickEdit("astrophoto", p.id, { rotate: "right" }));
  }
  function remove(ids: string[], what: string, after?: () => void) {
    runAction(async () => {
      const r = await deleteAstrophotos(ids);
      if (!r.ok) return r;
      announceDeleted(r.undoable ? { kind: "astrophoto", ids, what } : null);
      after?.();
      return r;
    });
  }
  function onDelete(p: Astrophoto) {
    if (!confirm(deleteQuestion(`“${p.object_name || "untitled"}”`, canUndoDelete(p)))) return;
    remove([p.id], "1 astrophoto");
  }
  // Another version of the same astrophoto, opened in the editor right away.
  function onCopy(p: Astrophoto) {
    startTransition(async () => {
      setActionError(null);
      try {
        const copy = await makeCopy("astrophoto", p.id);
        router.refresh();
        setEditing(copy);
      } catch (e) {
        setActionError(e instanceof Error ? e.message : "couldn’t make a copy.");
      }
    });
  }

  if (astrophotos.length === 0) {
    return (
      <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-8 text-center">
        <p className="font-script text-pink-600 text-3xl">no astrophotos yet ✦</p>
        <p className="text-sm text-ink/80 mt-3">
          {isAdmin ? (
            <>
              upload your first one from{" "}
              <Link
                href="/admin/astrophotos/upload"
                className="text-pink-600 underline decoration-pink-200 underline-offset-2 hover:decoration-pink-400 font-semibold"
              >
                admin
              </Link>
              .
            </>
          ) : (
            <>check back when there&apos;s something to look at.</>
          )}
        </p>
      </div>
    );
  }

  return (
    <>
      {isAdmin ? <RenderWorker /> : null}
      {isAdmin ? (
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <Link
            href={
              albumId
                ? `/admin/astrophotos/upload?album=${encodeURIComponent(albumId)}`
                : "/admin/astrophotos/upload"
            }
            className="lift inline-flex items-center rounded-pill px-3.5 py-1.5 text-sm font-semibold bg-pink-200 text-white border border-pink-200 shadow-soft hover:border-pink-400"
          >
            + upload astrophoto{albumId ? " here" : ""}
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
              onChange={(e) => setSortMode(e.target.value as GridSortMode)}
              aria-label="sort astrophotos"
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
          {manual ? (
            <span className="text-[11px] text-lavender-600">drag cards (or use ← →) to arrange</span>
          ) : null}
          {actionError ? (
            <span className="text-xs text-pink-600 font-semibold">{actionError}</span>
          ) : null}
        </div>
      ) : null}

      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {sorted.map((p, idx) => {
          const date = photoDateLabel(p.taken_at) ?? photoDateLabel(p.created_at);
          const detail = quickDetail(p);
          const selected = selectedIds.has(p.id);
          return (
            <li
              key={p.id}
              draggable={manual}
              onDragStart={manual ? (e) => { dragSrc.current = p.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); } : undefined}
              onDragOver={manual ? (e) => { e.preventDefault(); if (dragSrc.current && dragSrc.current !== p.id) setDropTarget(p.id); } : undefined}
              onDragEnd={manual ? () => { dragSrc.current = null; setDropTarget(null); } : undefined}
              onDrop={manual ? (e) => { e.preventDefault(); dropOn(p.id); } : undefined}
              data-astro-id={p.id}
              className={
                (manual ? "cursor-grab active:cursor-grabbing " : "") +
                (dropTarget === p.id ? "outline outline-2 outline-dashed outline-pink-400 outline-offset-4 rounded-lg" : "")
              }
            >
              <div
                className={
                  "group relative rounded-lg overflow-hidden border shadow-soft lift bg-white " +
                  (p.hidden
                    ? "border-lavender-200 ring-2 ring-lavender-100"
                    : "border-skynavy-500 hover:border-pink-200") +
                  (selected ? " outline outline-2 outline-pink-400 outline-offset-2" : "")
                }
              >
                <Link
                  href={`/astronomy/photo/${p.id}`}
                  className="block"
                  aria-label={
                    selectMode
                      ? selected
                        ? "deselect astrophoto"
                        : "select astrophoto"
                      : `open ${p.object_name || "astrophoto"}`
                  }
                  onClick={(e) => {
                    if (!selectMode) return;
                    e.preventDefault();
                    toggleSelected(p.id);
                  }}
                >
                  <div className="aspect-[4/3] bg-skynavy-900 relative overflow-hidden">
                    {/* Full composition: crop, frame, filter, overlays,
                        rotation + flip — trimmed to the 4:3 card. */}
                    <PhotoComposition
                      item={p}
                      album={albums.find((a) => a.id === p.album_id) ?? null}
                      fit="cover"
                      sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
                      alt={p.object_name || p.caption || "astrophoto"}
                      dimmed={p.hidden}
                    />
                  </div>
                  <div className="p-4">
                    <p className="font-script text-pink-800 text-xl leading-tight">
                      {p.object_name || "untitled"}
                    </p>
                    <p className="text-xs text-lavender-600 font-semibold mt-1">
                      {date ?? "—"}
                    </p>
                    {detail ? (
                      <p className="text-[11px] text-ink/70 tabular-nums mt-2 truncate">
                        {detail}
                      </p>
                    ) : null}
                  </div>
                </Link>

                {p.hidden ? (
                  <span className="absolute top-2 left-2 text-[10px] uppercase tracking-wide font-bold rounded-pill bg-lavender-100 text-lavender-800 px-2 py-0.5 border border-lavender-200">
                    hidden
                  </span>
                ) : null}

                {selectMode ? (
                  <span
                    aria-hidden
                    className={
                      "pointer-events-none absolute top-2 right-2 w-6 h-6 rounded-full border-2 flex items-center justify-center text-[12px] font-bold shadow-soft " +
                      (selected
                        ? "bg-pink-300 text-white border-pink-300"
                        : "bg-cream/90 text-pink-700 border-pink-300/70")
                    }
                  >
                    {selected ? "✓" : ""}
                  </span>
                ) : null}

                {isAdmin && !selectMode ? (
                  <div className="absolute top-2 right-2 flex flex-wrap items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    {manual ? (
                      <>
                        <IconBtn label="move earlier" onClick={() => moveBy(p.id, -1)} disabled={pending || idx === 0}>
                          ←
                        </IconBtn>
                        <IconBtn label="move later" onClick={() => moveBy(p.id, 1)} disabled={pending || idx === sorted.length - 1}>
                          →
                        </IconBtn>
                      </>
                    ) : null}
                    <IconBtn label="rotate left" onClick={() => onRotateLeft(p)} disabled={pending}>
                      ↶
                    </IconBtn>
                    <IconBtn label="rotate right" onClick={() => onRotateRight(p)} disabled={pending}>
                      ↷
                    </IconBtn>
                    <IconBtn label="edit" onClick={() => setEditing(p)} disabled={pending}>
                      ✎
                    </IconBtn>
                    <IconBtn label="make a copy to edit" onClick={() => onCopy(p)} disabled={pending}>
                      ⧉
                    </IconBtn>
                    <IconBtn
                      label={p.hidden ? "show" : "hide"}
                      onClick={() => onToggleHidden(p)}
                      disabled={pending}
                    >
                      {p.hidden ? "○" : "◐"}
                    </IconBtn>
                    <IconBtn label="delete" onClick={() => onDelete(p)} disabled={pending} danger>
                      ✕
                    </IconBtn>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {selectMode && selectedIds.size > 0 ? (
        <SelectionBar
          selected={Array.from(selectedIds)}
          albums={albums}
          busy={pending}
          allSelected={
            visible.length > 0 && visible.every((p) => selectedIds.has(p.id))
          }
          onSelectAll={() => {
            const allOn =
              visible.length > 0 &&
              visible.every((p) => selectedIds.has(p.id));
            if (allOn) {
              setSelectedIds((prev) => {
                const next = new Set(prev);
                for (const p of visible) next.delete(p.id);
                return next;
              });
            } else {
              setSelectedIds(
                (prev) => new Set([...prev, ...visible.map((p) => p.id)])
              );
            }
          }}
          onClear={exitSelectMode}
          onDelete={() => {
            const ids = Array.from(selectedIds);
            const what = `${ids.length} astrophoto${ids.length === 1 ? "" : "s"}`;
            if (!window.confirm(deleteQuestion(what, astrophotos.some(canUndoDelete)))) return;
            remove(ids, what, exitSelectMode);
          }}
          onHide={(hide) => {
            const ids = Array.from(selectedIds);
            runAction(async () => {
              const r = await setAstrophotosHidden(ids, hide);
              if (r.ok) exitSelectMode();
              return r;
            });
          }}
          onMove={(targetAlbumId) => {
            const ids = Array.from(selectedIds);
            runAction(async () => {
              const r = await setAstrophotosAlbum(ids, targetAlbumId);
              if (r.ok) exitSelectMode();
              return r;
            });
          }}
          onDate={(day) => {
            const ids = Array.from(selectedIds);
            runAction(async () => {
              const r = await setAstrophotosDate(ids, day);
              if (r.ok) exitSelectMode();
              return r;
            });
          }}
        />
      ) : null}

      {editing ? (
        <AstrophotoEditModal
          key={editing.id}
          photo={editing}
          albums={albums}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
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
