"use client";

import { useState, useTransition } from "react";
import { applyQuickEdit, makeCopy } from "@/lib/compose/jobs";
import { canUndoDelete, deleteQuestion } from "@/lib/deleted";
import { announceDeleted } from "../../../components/DeletedNotice";
import { useRouter } from "next/navigation";
import type { Astrophoto } from "@/lib/supabase/astrophotos";
import type { Album } from "@/lib/supabase/albums";
import {
  toggleAstrophotoHidden,
  deleteAstrophoto,
  convertAstrophotoToPhoto,
} from "../../admin-actions";
import { AstrophotoEditModal } from "../../components/AstrophotoEditModal";

export function AdminBar({
  photo,
  albums,
}: {
  photo: Astrophoto;
  albums: Album[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // This astrophoto, or a copy that was just made of it.
  const [editing, setEditing] = useState<Astrophoto | null>(null);
  const [error, setError] = useState<string | null>(null);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    start(async () => {
      setError(null);
      const result = await fn();
      if (!result.ok) {
        setError(result.error ?? "Action failed.");
        return;
      }
      router.refresh();
    });
  }

  function onDelete() {
    if (!confirm(deleteQuestion(`“${photo.object_name || "untitled"}”`, canUndoDelete(photo)))) return;
    start(async () => {
      setError(null);
      const result = await deleteAstrophoto(photo.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.undoable) announceDeleted({ kind: "astrophoto", ids: [photo.id], what: "1 astrophoto" });
      router.push("/astronomy");
    });
  }

  function onCopy() {
    start(async () => {
      setError(null);
      try {
        setEditing(await makeCopy("astrophoto", photo.id));
      } catch (e) {
        setError(e instanceof Error ? e.message : "couldn’t make a copy.");
      }
    });
  }

  function onConvertToPhoto() {
    if (
      !confirm(
        `Move "${photo.object_name || "untitled"}" into the personal photos album? Equipment metadata will be dropped.`
      )
    )
      return;
    start(async () => {
      setError(null);
      const result = await convertAstrophotoToPhoto(photo.id);
      if (!result.ok) {
        setError(result.error ?? "Convert failed.");
        return;
      }
      router.push("/photos");
    });
  }

  return (
    <>
      <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-4 flex flex-wrap items-center gap-2">
        <span className="label text-lavender-600 mr-2">admin ✦</span>
        <Btn onClick={() => run(() => applyQuickEdit("astrophoto", photo.id, { rotate: "left" }))} disabled={pending}>
          ↶ rotate
        </Btn>
        <Btn onClick={() => run(() => applyQuickEdit("astrophoto", photo.id, { rotate: "right" }))} disabled={pending}>
          ↷ rotate
        </Btn>
        <Btn onClick={() => setEditing(photo)} disabled={pending}>
          ✎ edit
        </Btn>
        <Btn onClick={onCopy} disabled={pending}>
          ⧉ make a copy
        </Btn>
        <Btn
          onClick={() => run(() => toggleAstrophotoHidden(photo.id, !photo.hidden))}
          disabled={pending}
        >
          {photo.hidden ? "○ show" : "◐ hide"}
        </Btn>
        <Btn onClick={onConvertToPhoto} disabled={pending}>
          ✿ to photos
        </Btn>
        <Btn onClick={onDelete} disabled={pending} danger>
          ✕ delete
        </Btn>
        {error ? (
          <span className="text-xs text-pink-600 font-semibold ml-2">{error}</span>
        ) : null}
      </div>

      {editing ? (
        <AstrophotoEditModal
          key={editing.id}
          photo={editing}
          albums={albums}
          onClose={() => {
            setEditing(null);
            // After editing a copy, look at the copy.
            if (editing.id !== photo.id) router.push(`/astronomy/photo/${editing.id}`);
          }}
        />
      ) : null}
    </>
  );
}

function Btn({
  children,
  onClick,
  disabled,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        "lift inline-flex items-center rounded-pill px-3 py-1.5 text-xs font-semibold border transition-colors disabled:opacity-50 disabled:cursor-wait " +
        (danger
          ? "bg-white text-pink-800 border-pink-200 hover:border-pink-400"
          : "bg-pink-50 text-pink-800 border-pink-100 hover:border-pink-200")
      }
    >
      {children}
    </button>
  );
}
