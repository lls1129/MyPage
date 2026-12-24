"use client";

/** "There's unsaved text from last time": goes with useUnsaved. */
export function UnsavedNotice({
  at,
  onRestore,
  onDiscard,
}: {
  at: number;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  const when = new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const btn = "rounded-pill bg-white text-amber-900 border border-amber-200 hover:border-amber-400 px-3 py-1 text-xs font-semibold";
  return (
    <div
      role="status"
      data-testid="unsaved"
      className="flex flex-wrap items-center gap-2 rounded-md bg-amber-100/60 border border-amber-200 px-3 py-2 text-[12px] text-amber-900 font-semibold"
    >
      <span className="mr-auto">you left some text here without saving it ({when}).</span>
      <button type="button" onClick={onRestore} className={btn}>
        ↺ bring it back
      </button>
      <button type="button" onClick={onDiscard} className={btn}>
        throw it away
      </button>
    </div>
  );
}
