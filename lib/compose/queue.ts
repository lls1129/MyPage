import type { RenderKind } from "./spec";

// Finished pictures are made one after the other (big canvases). What the
// admin is waiting for goes first; background repairs get their turn while
// nobody is waiting for anything.

export type QueueState = { pending: number; done: number; failed: number; lastError: string | null };

type Job = { kind: RenderKind; id: string; key: string };
type Queued<J> = { job: J; finished: () => void };

const target = (j: Job) => `${j.kind}:${j.id}`;

export function createRenderQueue<J extends Job>(run: (job: J) => Promise<{ ok: boolean; error?: string }>) {
  let state: QueueState = { pending: 0, done: 0, failed: 0, lastError: null };
  const listeners = new Set<(s: QueueState) => void>();
  const asked: Queued<J>[] = [];
  const repairs: Queued<J>[] = [];
  let working = false;
  /** Latest queued job per target — older queued jobs for the same
   *  target are skipped (the newer one renders the newer state). */
  const latest = new Map<string, string>();

  function emit(patch: Partial<QueueState>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l(state));
  }

  async function work() {
    if (working) return;
    working = true;
    for (let next; (next = asked.shift() ?? repairs.shift()); ) {
      const { job, finished } = next;
      try {
        if (latest.get(target(job)) === job.key) {
          const r = await run(job);
          if (r.ok) emit({ done: state.done + 1 });
          else emit({ failed: state.failed + 1, lastError: r.error ?? "render failed" });
        }
      } catch (e) {
        emit({ failed: state.failed + 1, lastError: e instanceof Error ? e.message : String(e) });
      }
      emit({ pending: state.pending - 1 });
      finished();
    }
    working = false;
  }

  return {
    subscribe(fn: (s: QueueState) => void): () => void {
      listeners.add(fn);
      fn(state);
      return () => listeners.delete(fn);
    },
    /** Queue jobs; resolves when these jobs have finished. */
    add(jobs: J[], { repair = false } = {}): Promise<void> {
      // A repair may have been planned before the change that is waiting here.
      if (repair) jobs = jobs.filter((j) => !asked.some(({ job }) => target(job) === target(j)));
      if (jobs.length === 0) return Promise.resolve();
      if (state.pending === 0) emit({ done: 0, failed: 0, lastError: null });
      emit({ pending: state.pending + jobs.length });
      for (const j of jobs) latest.set(target(j), j.key);
      const all = jobs.map((job) => new Promise<void>((finished) => (repair ? repairs : asked).push({ job, finished })));
      void work();
      return Promise.all(all).then(() => undefined);
    },
  };
}
