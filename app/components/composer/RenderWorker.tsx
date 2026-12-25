"use client";

// Admin-only background worker: finds finished pictures that are
// missing or out of date (album filter changed, auto-picked cover
// changed, first deploy…) and re-renders them in this browser. Mounted
// by admin surfaces; only one instance runs per page.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { listRenderJobs } from "@/app/compose-actions";
import {
  enqueueRenderJobs,
  onRenderRepairRequest,
  subscribeRenderQueue,
} from "@/lib/compose/jobs";

let mountedCount = 0;

export function RenderWorker() {
  const router = useRouter();
  const [active, setActive] = useState(false);
  const [q, setQ] = useState({ pending: 0, done: 0, failed: 0, lastError: null as string | null });
  const running = useRef(false);
  const again = useRef(false);

  // Single instance per page.
  useEffect(() => {
    mountedCount += 1;
    setActive(mountedCount === 1);
    return () => {
      mountedCount -= 1;
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    async function repair(force = false) {
      if (running.current) {
        again.current = true;
        return;
      }
      running.current = true;
      try {
        do {
          again.current = false;
          const jobs = await listRenderJobs(force);
          if (jobs.length > 0) {
            await enqueueRenderJobs(jobs, { repair: true });
            router.refresh();
          }
        } while (again.current);
      } catch {
        // Offline / signed out — try again on the next request.
      } finally {
        running.current = false;
      }
    }
    const offQ = subscribeRenderQueue(setQ);
    const offReq = onRenderRepairRequest(() => void repair());
    (window as unknown as { __rerenderAll?: () => Promise<void> }).__rerenderAll = () => repair(true);
    void repair();
    return () => {
      offQ();
      offReq();
    };
  }, [active, router]);

  if (!active || (q.pending === 0 && q.failed === 0)) return null;
  // Nobody has to press anything here, so it never lies on top of a button:
  // it is above the bars at the bottom, beside "back to top" and under the
  // photo editor.
  return createPortal(
    <div
      className="fixed inset-x-0 z-[80] flex justify-center px-[4.5rem] pointer-events-none transition-[bottom] duration-300"
      style={{ bottom: "calc(1.75rem + var(--mw-bottom, 0px))" }}
    >
      <div
        role="status"
        data-testid="render-note"
        className="rounded-pill bg-white/95 border border-pink-200 shadow-soft px-3 py-1.5 text-[11px] font-semibold text-pink-800 flex items-center gap-2 max-w-full"
      >
        {q.pending > 0 ? (
          <>
            <span className="shrink-0 w-2 h-2 rounded-full bg-pink-400 animate-pulse" aria-hidden />
            updating pictures · {q.done} done, {q.pending} to go
          </>
        ) : (
          <>
            <span className="shrink-0 text-pink-600">couldn’t update {q.failed} picture{q.failed === 1 ? "" : "s"}</span>
            {q.lastError ? <span className="min-w-0 max-w-[220px] truncate text-ink/75 font-normal">{q.lastError}</span> : null}
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
