// Browser side of finished pictures: render a job at full resolution,
// upload it, and tell the server. Plus a tiny global queue so every
// admin page shares one worker (and the "updating pictures" status).

import {
  commitRender,
  copyPicture,
  quickEdit,
  renderJobFor,
  signRenderUpload,
  type PictureRow,
  type QuickPatch,
  type RenderJob,
} from "@/app/compose-actions";
import { createRenderQueue } from "./queue";
import type { PhotoEdits, RenderKind } from "./spec";
import { sendToStorage } from "@/lib/supabase/browser";

/** Longest side of an uploaded finished picture. */
export const FINISHED_MAX_EDGE = 3200;

export async function runRenderJob(job: RenderJob): Promise<{ ok: boolean; error?: string }> {
  // Fetched with the first job: visitors' pages import this file too.
  const [{ canvasToJpeg, loadSource, readyFonts }, { renderToCanvas }] = await Promise.all([
    import("./load"),
    import("./render"),
  ]);
  const [img, fonts] = await Promise.all([loadSource(job.spec.source, "full"), readyFonts()]);
  const canvas = document.createElement("canvas");
  const L = renderToCanvas(canvas, img, job.spec, {
    mode: { kind: "final", maxEdge: FINISHED_MAX_EDGE },
    fonts,
  });
  const blob = await canvasToJpeg(canvas, 0.9);
  // Free the backing store early (big canvases add up on iOS).
  canvas.width = canvas.height = 0;
  const sign = await signRenderUpload(job.kind, job.id);
  if (!sign.ok) return { ok: false, error: sign.error };
  await sendToStorage(sign.bucket, sign, blob);
  const r = await commitRender(job.kind, job.id, job.key, sign.publicUrl, L.outW, L.outH, job.versionId);
  // "changed while rendering" just means a newer job superseded this one.
  if (!r.ok && r.stale) return { ok: true };
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

// ---- shared queue ------------------------------------------------------

const queue = createRenderQueue(runRenderJob);
export const subscribeRenderQueue = queue.subscribe;
/** Queue jobs; resolves when these jobs have finished. `repair`: nobody is
 *  waiting for them, so they let others go first. */
export const enqueueRenderJobs = queue.add;

/** After a quick change elsewhere (album moved, grid rotate button…):
 *  re-render this target's finished picture if it went stale. */
export async function refreshFinishedPicture(kind: RenderKind, id: string): Promise<void> {
  const job = await renderJobFor(kind, id);
  if (job) await enqueueRenderJobs([job]);
}

/** quickEdit + render the result. Resolves once the picture is done. */
export async function applyQuickEdit(
  kind: RenderKind,
  id: string,
  patch: QuickPatch
): Promise<{ ok: boolean; error?: string }> {
  const r = await quickEdit(kind, id, patch);
  if (!r.ok) return { ok: false, error: r.error };
  if (r.job) await enqueueRenderJobs([r.job]);
  // An album's filter is inherited by its photos — re-render those too.
  if (kind === "album" && ("filter" in patch)) requestRenderRepair();
  return { ok: true };
}

/** Make another version of a photo and finish its picture. Resolves with
 *  the new photo once it is ready to be shown. */
export async function makeCopy<K extends keyof PictureRow>(
  kind: K,
  id: string,
  edits?: PhotoEdits
): Promise<PictureRow[K]> {
  const r = await copyPicture(kind, id, edits);
  if (!r.ok) throw new Error(r.error);
  if (r.job) await enqueueRenderJobs([r.job]);
  return r.row;
}

// ---- background repair ---------------------------------------------------

let repairListener: (() => void) | null = null;

/** Ask the admin-wide RenderRepair worker to look for stale pictures. */
export function requestRenderRepair() {
  repairListener?.();
}

export function onRenderRepairRequest(fn: () => void): () => void {
  repairListener = fn;
  return () => {
    if (repairListener === fn) repairListener = null;
  };
}
