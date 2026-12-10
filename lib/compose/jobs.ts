// Browser side of finished pictures: render a job at full resolution,
// upload it, and tell the server. Plus a tiny global queue so every
// admin page shares one worker (and the "updating pictures" status).

import {
  commitRender,
  quickEdit,
  renderJobFor,
  signRenderUpload,
  type QuickPatch,
  type RenderJob,
} from "@/app/compose-actions";
import type { RenderKind } from "./spec";
import { createClient } from "@/lib/supabase/browser";
import { canvasToJpeg, loadSource, readyFonts } from "./load";
import { renderToCanvas } from "./render";

/** Longest side of an uploaded finished picture. */
export const FINISHED_MAX_EDGE = 3200;

export async function runRenderJob(job: RenderJob): Promise<{ ok: boolean; error?: string }> {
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
  const { error } = await createClient()
    .storage.from(sign.bucket)
    .uploadToSignedUrl(sign.path, sign.token, blob, { contentType: "image/jpeg" });
  if (error) return { ok: false, error: error.message };
  const r = await commitRender(job.kind, job.id, job.key, sign.publicUrl, L.outW, L.outH, job.versionId);
  // "changed while rendering" just means a newer job superseded this one.
  if (!r.ok && r.stale) return { ok: true };
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

// ---- shared queue ------------------------------------------------------

type QueueState = { pending: number; done: number; failed: number; lastError: string | null };

let state: QueueState = { pending: 0, done: 0, failed: 0, lastError: null };
const listeners = new Set<(s: QueueState) => void>();
let chain: Promise<unknown> = Promise.resolve();
/** Latest queued job per target — older queued jobs for the same
 *  target are skipped (the newer one renders the newer state). */
const latest = new Map<string, string>();

function emit(patch: Partial<QueueState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l(state));
}

export function subscribeRenderQueue(fn: (s: QueueState) => void): () => void {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}

/** Queue jobs; resolves when these jobs have finished. */
export function enqueueRenderJobs(jobs: RenderJob[], onEach?: () => void): Promise<void> {
  if (jobs.length === 0) return Promise.resolve();
  if (state.pending === 0) emit({ done: 0, failed: 0, lastError: null });
  emit({ pending: state.pending + jobs.length });
  for (const j of jobs) latest.set(`${j.kind}:${j.id}`, j.key);
  const run = jobs.reduce<Promise<unknown>>(
    (p, job) =>
      p.then(async () => {
        try {
          if (latest.get(`${job.kind}:${job.id}`) !== job.key) return; // superseded
          const r = await runRenderJob(job);
          if (r.ok) emit({ done: state.done + 1 });
          else emit({ failed: state.failed + 1, lastError: r.error ?? "render failed" });
        } catch (e) {
          emit({ failed: state.failed + 1, lastError: e instanceof Error ? e.message : String(e) });
        } finally {
          emit({ pending: state.pending - 1 });
          onEach?.();
        }
      }),
    chain
  );
  chain = run.catch(() => undefined);
  return run.then(() => undefined);
}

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
