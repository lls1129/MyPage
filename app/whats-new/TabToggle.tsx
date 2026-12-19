"use client";

// The admin's switch for the temporary "new ✦" tab. Its own small file
// because /admin uses it too (and shouldn't load the tour's demos).

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setWhatsNewVisible } from "./actions";

const PRIMARY =
  "lift inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-sm font-semibold bg-pink-200 text-white shadow-soft hover:bg-pink-400 disabled:opacity-60";
const SECONDARY =
  "lift inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-sm font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200 disabled:opacity-60";

/** Admin: show / hide the temporary tab for everyone. */
export function TabToggle({ visible }: { visible: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-testid="tab-toggle">
      <p className="text-sm text-ink/80 flex-1 min-w-[220px]">
        {visible ? (
          <>
            the <strong className="text-lavender-800">new ✦</strong> tab is{" "}
            <strong className="text-pink-800">showing</strong> for everyone.
          </>
        ) : (
          <>
            the <strong className="text-lavender-800">new ✦</strong> tab is{" "}
            <strong className="text-pink-800">hidden</strong> — visitors can’t see or open this page. you still can.
          </>
        )}
      </p>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setErr(null);
            const r = await setWhatsNewVisible(!visible);
            if (!r.ok) setErr(r.error);
            else router.refresh();
          })
        }
        className={visible ? SECONDARY : PRIMARY}
        data-testid="tab-toggle-button"
      >
        {pending ? "saving…" : visible ? "hide the tab" : "show the tab again"}
      </button>
      {err ? <p className="basis-full text-xs text-pink-600 font-semibold">{err}</p> : null}
    </div>
  );
}
