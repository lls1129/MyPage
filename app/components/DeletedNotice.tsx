"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { restoreDeleted } from "@/app/admin/deleted/actions";
import { atTheBottom } from "@/lib/bottom-edge";
import { requestRenderRepair } from "@/lib/compose/jobs";
import type { DeletedKind } from "@/lib/deleted";

// "3 photos deleted · undo" at the bottom of the screen. PageShell shows
// it (admin only) and the note itself lives here, outside React, so it
// survives what a delete often does: emptying the list it came from, or
// moving on to another page.

export type JustDeleted = { kind: DeletedKind; ids: string[]; what: string };

let current: JustDeleted | null = null;
const listeners = new Set<() => void>();

/** Show the note for something that was just deleted; null hides it. */
export function announceDeleted(deleted: JustDeleted | null) {
  current = deleted;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function DeletedNotice() {
  const deleted = useSyncExternalStore(subscribe, () => current, () => null);
  return deleted ? <Notice key={deleted.ids.join()} deleted={deleted} /> : null;
}

function Notice({ deleted }: { deleted: JustDeleted }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function undo() {
    setBusy(true);
    setError(null);
    try {
      const r = await restoreDeleted(deleted.kind, deleted.ids);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      announceDeleted(null);
      // An album's automatic cover may be this picture again.
      requestRenderRepair();
      router.refresh();
    } catch {
      setError("couldn’t reach the server.");
    } finally {
      setBusy(false);
    }
  }

  const btn =
    "rounded-pill border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 bg-cream/10 text-cream border-cream/30 hover:bg-cream/20";
  return (
    <div className="fixed inset-x-0 bottom-3 z-[90] flex justify-center px-3 pointer-events-none">
      <div
        ref={atTheBottom}
        role="status"
        data-testid="deleted-notice"
        className="theme-keep pointer-events-auto flex flex-wrap items-center gap-2 rounded-lg bg-skynavy-900/90 text-cream border border-cream/30 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-sm px-4 py-2 max-w-full"
      >
        <span className="text-[12px] font-semibold">{error ?? `${deleted.what} deleted`}</span>
        <button type="button" onClick={undo} disabled={busy} className={btn}>
          {busy ? "bringing back…" : "↺ undo"}
        </button>
        <Link href="/admin/deleted" onClick={() => announceDeleted(null)} className={btn}>
          recently deleted
        </Link>
        <button type="button" onClick={() => announceDeleted(null)} aria-label="close" className={btn}>
          ✕
        </button>
      </div>
    </div>
  );
}

/** Hides the note while something else needs its place (the selection bar). */
export function useClearDeletedNotice() {
  useEffect(() => announceDeleted(null), []);
}

/** The way to /admin/deleted from a page's toolbar, when it holds something. */
export function RecentlyDeletedLink({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <Link
      href="/admin/deleted"
      className="lift inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-sm font-semibold border bg-white text-lavender-600 border-pink-100 hover:border-pink-200"
    >
      ↺ recently deleted
      <span className="text-[11px] bg-lavender-50 text-lavender-600 rounded-full px-1.5">{count}</span>
    </Link>
  );
}
