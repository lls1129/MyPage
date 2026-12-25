"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useTransition } from "react";
import { setAlbumOrder } from "@/app/admin/sort-actions";
import { optimizedSrc } from "@/lib/image-url";
import type { SortableLibrary } from "@/lib/supabase/settings";
import type { Arrangeable } from "./ArrangeAlbums";

/** Albums as small tiles, to drag into another order (with a mouse, a finger
 *  or the arrow keys). Nothing changes on the site until "save". */
export function ArrangeBoard({ library, albums, onClose }: { library: SortableLibrary; albums: Arrangeable[]; onClose: () => void }) {
  const router = useRouter();
  const [ids, setIds] = useState(() => albums.map((a) => a.id));
  const [held, setHeld] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const tiles = useRef(new Map<string, HTMLElement>());
  const before = useRef(new Map<string, DOMRect>());
  const byKey = useRef<string | null>(null);
  const byId = new Map(albums.map((a) => [a.id, a]));
  const byName = [...albums].sort((a, b) => a.name.localeCompare(b.name)).map((a) => a.id);

  const arrange = (next: string[]) => {
    before.current = new Map([...tiles.current].map(([id, el]) => [id, el.getBoundingClientRect()]));
    setIds(next);
  };

  // The tiles glide to their new places.
  useLayoutEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const [id, el] of tiles.current) {
        const from = before.current.get(id);
        const to = el.getBoundingClientRect();
        if (!from || (from.left === to.left && from.top === to.top)) continue;
        el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.8,.3,1)" });
      }
    }
    before.current = new Map();
    // A tile that moves within the page loses the focus.
    if (byKey.current) tiles.current.get(byKey.current)?.querySelector("button")?.focus();
    byKey.current = null;
  }, [ids]);

  const move = (id: string, to: number) => {
    const at = Math.max(0, Math.min(ids.length - 1, to));
    if (ids.indexOf(id) === at) return;
    const next = ids.filter((other) => other !== id);
    next.splice(at, 0, id);
    arrange(next);
    setSaid(`${byId.get(id)?.name} is now number ${at + 1} of ${ids.length}`);
  };

  /** The place a finger or the mouse is over. (Not while tiles still glide.) */
  const over = (x: number, y: number) =>
    ids.findIndex((id) => {
      const el = tiles.current.get(id);
      if (!el || el.getAnimations().length) return false;
      const r = el.getBoundingClientRect();
      return x > r.left && x < r.right && y > r.top && y < r.bottom;
    });

  // Listened to on the window: the tile itself is moved about while it's held.
  const drag = useEffectEvent((e: PointerEvent) => {
    const to = over(e.clientX, e.clientY);
    if (held && to >= 0) move(held, to);
  });
  useEffect(() => {
    if (!held) return;
    const onMove = (e: PointerEvent) => drag(e);
    const drop = () => setHeld(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
    };
  }, [held]);

  const save = () =>
    startSaving(async () => {
      // The order by name isn't stored, so that new albums find their place.
      const answer = await setAlbumOrder(library, ids.join() === byName.join() ? [] : ids).catch(() => null);
      if (!answer?.ok) return setError(answer?.error ?? "that didn’t reach the site. try again in a moment.");
      router.refresh();
      onClose();
    });

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-pink-100 bg-white p-4 shadow-soft md:p-5" data-testid="arrange">
      <p className="text-sm text-ink/80">drag the albums into the order you like, or choose one and use the arrow keys.</p>
      <ol className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
        {ids.map((id, i) => {
          const album = byId.get(id)!;
          return (
            <li
              key={id}
              ref={(el) => void (el ? tiles.current.set(id, el) : tiles.current.delete(id))}
              // (Without a layer of its own, a tile that was held leaves lines behind in Safari.)
              className={"will-change-transform " + (held === id ? "relative z-10" : "")}
            >
              <button
                type="button"
                aria-label={`${album.name}, number ${i + 1} of ${ids.length}`}
                onPointerDown={(e) => {
                  if (e.button === 0) setHeld(id);
                }}
                onKeyDown={(e) => {
                  const to = { ArrowLeft: i - 1, ArrowUp: i - 1, ArrowRight: i + 1, ArrowDown: i + 1, Home: 0, End: ids.length - 1 }[e.key];
                  if (to === undefined) return;
                  e.preventDefault();
                  byKey.current = id;
                  move(id, to);
                }}
                className={
                  "flex w-full touch-none select-none flex-col overflow-hidden rounded-md border bg-pink-50 text-left transition-[box-shadow,scale] " +
                  (held === id ? "scale-105 cursor-grabbing border-pink-400 shadow-[0_10px_24px_rgba(153,53,86,0.3)]" : "cursor-grab border-pink-100 hover:border-pink-200")
                }
              >
                {album.src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={optimizedSrc(album.src, 256)} alt="" draggable={false} className="pointer-events-none aspect-square w-full object-cover" />
                ) : (
                  <span aria-hidden className="flex aspect-square w-full items-center justify-center font-script text-4xl text-pink-400">
                    {album.name.trim().charAt(0) || "✿"}
                  </span>
                )}
                <span className="truncate px-2 py-1.5 text-xs font-semibold text-pink-800">
                  {i + 1} · {album.name}
                  {album.hidden ? " (hidden)" : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={save} disabled={saving} className="lift rounded-pill border border-pink-200 bg-pink-200 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
          {saving ? "saving…" : "save this order"}
        </button>
        <button type="button" onClick={onClose} disabled={saving} className="lift rounded-pill border border-pink-100 bg-white px-4 py-2 text-sm font-semibold text-pink-800 hover:border-pink-200">
          cancel
        </button>
        {ids.join() !== byName.join() ? (
          <button type="button" onClick={() => arrange(byName)} className="ml-auto py-1.5 text-xs font-semibold text-pink-600 hover:text-pink-800">
            back to a–z
          </button>
        ) : null}
      </div>
      <p role="alert" className="text-xs font-semibold text-pink-600 empty:hidden">
        {error}
      </p>
      <p role="status" className="sr-only">
        {said}
      </p>
    </div>
  );
}
