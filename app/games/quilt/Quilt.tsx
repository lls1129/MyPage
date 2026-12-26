"use client";

import { useEffect, useRef, useState } from "react";
import { fits, fitsSomewhere, isStuck, placesOf, readWork, sew, SHAPES, SIDE, startWork, type Patch, type Work } from "@/lib/games/quilt";
import { keepBest, useBests } from "@/lib/games/scores";
import { play } from "@/lib/games/sound";
import { Count, Ending, Frame, QUIET, Told, toTheBoard, useKeys, useReady, useSoon, wayOf } from "../Frame";

const KEPT = "mw_game_quilt"; // a quilt lies here until one goes on with it

const FABRICS = ["cherry", "sky", "lemon", "mint", "lilac", "peach"];
/** Each fabric: its colour and what is printed on it. */
const PRINT: React.CSSProperties[] = [
  { backgroundColor: "#EE7D9F", backgroundImage: "radial-gradient(#fff 22%, transparent 26%)", backgroundSize: "36% 36%" },
  { backgroundColor: "#7DB5EA", backgroundImage: "linear-gradient(90deg, rgb(255 255 255 / .55) 50%, transparent 50%)", backgroundSize: "34% 100%" },
  { backgroundColor: "#FFCB57", backgroundImage: "linear-gradient(90deg, rgb(255 255 255 / .45) 50%, transparent 50%), linear-gradient(rgb(255 255 255 / .45) 50%, transparent 50%)", backgroundSize: "50% 50%" },
  { backgroundColor: "#8CCBA0", backgroundImage: "linear-gradient(45deg, rgb(255 255 255 / .5) 25%, transparent 25% 50%, rgb(255 255 255 / .5) 50% 75%, transparent 75%)", backgroundSize: "44% 44%" },
  { backgroundColor: "#AF9BEB", backgroundImage: "radial-gradient(circle, rgb(255 255 255 / .75) 14%, transparent 16% 28%, rgb(255 255 255 / .6) 30% 40%, transparent 42%)", backgroundSize: "100% 100%", backgroundRepeat: "no-repeat" },
  { backgroundColor: "#F6A173", backgroundImage: "linear-gradient(rgb(255 255 255 / .5) 50%, transparent 50%)", backgroundSize: "100% 34%" },
];

const Square = ({ fabric, className = "", style }: { fabric: number; className?: string; style?: React.CSSProperties }) => (
  <span aria-hidden className={`block rounded-[18%] p-[7%] ${className}`} style={{ ...PRINT[fabric], ...style }}>
    {/* (White in every theme.) */}
    <span className="block h-full w-full rounded-[14%] border border-dashed" style={{ borderColor: "#fffffff0" }} />
  </span>
);

/** A patch; `cell` is the size of one square, in % of its box or in pixels. */
const PatchPicture = ({ patch, cell }: { patch: Patch; cell: number }) => {
  const { cells, wide, high } = SHAPES[patch.shape];
  return (
    <span className="relative block" style={{ width: wide * cell, height: high * cell }}>
      {cells.map(([x, y]) => (
        <Square key={`${x}${y}`} fabric={patch.fabric} className="absolute" style={{ left: x * cell + 1, top: y * cell + 1, width: cell - 2, height: cell - 2 }} />
      ))}
    </span>
  );
};

type Held = { which: number; /** Where its corner would come to lie. */ x: number; y: number; on: boolean };

function readKept(): Work | null {
  try {
    return readWork(JSON.parse(localStorage.getItem(KEPT) ?? "null"));
  } catch {
    return null;
  }
}

export function Quilt() {
  const ready = useReady();
  const bests = useBests();
  const [work, setWork] = useState<Work | null>(null);
  const [before, setBefore] = useState<Work | null>(null);
  /** This quilt had its end before, and was undone since. */
  const [paid, setPaid] = useState(false);
  const [held, setHeld] = useState<Held | null>(null);
  const [gone, setGone] = useState<{ cells: [at: number, fabric: number][]; won: number; lines: number; turn: number } | null>(null);
  const [cell, setCell] = useState(0);
  const quilt = useRef<HTMLDivElement>(null);
  const flying = useRef<HTMLDivElement>(null);
  /** The finger that carries a patch, and where it took hold of it. */
  const finger = useRef<{ id: number; which: number; x: number; y: number; up: number; far: boolean; away: boolean } | null>(null);

  useEffect(() => {
    const kept = readKept();
    setWork(kept && !isStuck(kept) ? kept : startWork());
    const watch = new ResizeObserver(() => setCell(quilt.current!.clientWidth / SIDE));
    watch.observe(quilt.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!work) return;
    try {
      localStorage.setItem(KEPT, JSON.stringify(work));
    } catch {
      // Then it starts anew next time.
    }
  }, [work]);

  const over = work ? isStuck(work) : false;
  const ended = useSoon(over, 900);
  const patchOf = (h: Held | null) => (h && work ? work.patches[h.which] : null);

  const put = (which: number, x: number, y: number) => {
    setHeld(null);
    if (!work) return;
    const done = sew(work, which, x, y);
    if (!done) return play("oh");
    const patch = work.patches[which]!;
    const mine = placesOf(patch.shape, x, y)!;
    setBefore(work);
    setWork(done.work);
    setGone(done.lines ? { cells: [...done.gone].map((at) => [at, mine.includes(at) ? patch.fabric : work.quilt[at] - 1]), won: done.won, lines: done.lines, turn: (gone?.turn ?? 0) + 1 } : null);
    play(done.lines > 1 ? "better" : done.lines ? "good" : "tap", done.lines ? Math.min(6, done.work.streak + done.lines) : 0);
    keepBest("quilt", done.work.points);
  };
  const again = () => {
    setBefore(null);
    setHeld(null);
    setGone(null);
    setPaid(false);
    setWork(startWork());
  };

  /** Where a patch in the middle of which there's a finger would lie. */
  const under = (which: number, clientX: number, clientY: number, up = 0, away = true): Held => {
    const { wide, high } = SHAPES[work!.patches[which]!.shape];
    const r = quilt.current!.getBoundingClientRect();
    const [fx, fy] = [(clientX - r.left) / cell - wide / 2, (clientY - r.top - up) / cell - high / 2];
    const [x, y] = [Math.round(fx), Math.round(fy)];
    // A little beside the edge is still meant for the edge.
    const near = (v: number, size: number, exact: number) => (exact > -1 && exact < SIDE - size + 1 ? Math.min(SIDE - size, Math.max(0, v)) : v);
    const at = { x: near(x, wide, fx), y: near(y, high, fy) };
    // Whoever has hardly moved, or has gone back down, doesn't want to sew.
    return { which, ...at, on: away && clientY < r.bottom + cell * 1.6 && placesOf(work!.patches[which]!.shape, at.x, at.y) !== null };
  };
  const fly = (e: React.PointerEvent) => {
    const f = finger.current!;
    const { wide, high } = SHAPES[work!.patches[f.which]!.shape];
    const box = flying.current!.offsetParent!.getBoundingClientRect();
    flying.current!.style.transform = `translate(${e.clientX - box.left - (wide * cell) / 2}px, ${e.clientY - box.top - f.up - (high * cell) / 2}px)`;
  };

  const carry = {
    onPointerDown: (e: React.PointerEvent) => {
      const which = Number((e.target as Element).closest("[data-patch]")?.getAttribute("data-patch") ?? -1);
      if (e.button || which < 0 || !work?.patches[which] || over) return;
      // (Under a finger one wouldn't see it. So it flies a little above.)
      finger.current = { id: e.pointerId, which, x: e.clientX, y: e.clientY, up: e.pointerType === "mouse" ? 0 : cell * 0.9 + (SHAPES[work.patches[which]!.shape].high * cell) / 2, far: false, away: false };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const f = finger.current;
      if (f?.id !== e.pointerId || !work?.patches[f.which]) return;
      const moved = Math.hypot(e.clientX - f.x, e.clientY - f.y);
      if (!f.far && moved < 6) return;
      f.far = true;
      f.away ||= moved > cell * 0.8;
      fly(e);
      const next = under(f.which, e.clientX, e.clientY, f.up, f.away);
      setHeld((h) => (h && h.which === next.which && h.x === next.x && h.y === next.y && h.on === next.on ? h : next));
    },
    onPointerUp: (e: React.PointerEvent) => {
      const f = finger.current;
      if (f?.id !== e.pointerId || !work?.patches[f.which]) return;
      finger.current = null;
      if (f.far) {
        const to = under(f.which, e.clientX, e.clientY, f.up, f.away);
        if (to.on) put(to.which, to.x, to.y);
        else setHeld(null);
      } else {
        // A tap: the patch is taken, and the next tap on the quilt puts it there.
        setHeld(held?.which === f.which ? null : { which: f.which, x: -9, y: -9, on: false });
        play("tap");
      }
    },
    onPointerCancel: () => {
      if (finger.current) setHeld(null);
      finger.current = null;
    },
  };

  const take = (which: number) => {
    const patch = work?.patches[which];
    if (!patch) return;
    const { wide, high } = SHAPES[patch.shape];
    setHeld({ which, x: Math.floor((SIDE - wide) / 2), y: Math.floor((SIDE - high) / 2), on: true });
  };
  useKeys((key, e) => {
    if (!work || over) return false;
    if (/^[123]$/.test(key)) {
      take(Number(key) - 1);
      return true;
    }
    if (wayOf(key)) toTheBoard();
    const patch = patchOf(held);
    if (!held || !patch) {
      // Without one in hand, the arrows and space take the first one.
      const first = work.patches.findIndex(Boolean);
      if (!wayOf(key) && (key !== " " || (e.target as Element).closest?.("button, a"))) return false;
      take(first);
      return true;
    }
    if (key === "Escape") {
      setHeld(null);
      return true;
    }
    if (!held.on) return false;
    const way = wayOf(key);
    if (way) {
      const { wide, high } = SHAPES[patch.shape];
      const x = Math.min(SIDE - wide, Math.max(0, held.x + (way === "right" ? 1 : way === "left" ? -1 : 0)));
      const y = Math.min(SIDE - high, Math.max(0, held.y + (way === "down" ? 1 : way === "up" ? -1 : 0)));
      setHeld({ ...held, x, y });
      return true;
    }
    if (key === " " || key === "Enter") {
      if (fits(work.quilt, patch.shape, held.x, held.y)) put(held.which, held.x, held.y);
      else play("oh");
      return true;
    }
    return false;
  });

  const patch = patchOf(held);
  const shadow = held?.on && patch && work ? { places: new Set(placesOf(patch.shape, held.x, held.y)), fine: fits(work.quilt, patch.shape, held.x, held.y) } : null;
  const best = Math.max(bests.quilt ?? 0, work?.points ?? 0);
  return (
    <Frame
      slug="quilt"
      numbers={
        <>
          <Count label="points">{work?.points ?? 0}</Count>
          <Count label="best">{ready && best ? best : "–"}</Count>
        </>
      }
      buttons={
        <>
          <button
            type="button"
            className={QUIET}
            disabled={!before}
            onClick={() => {
              if (before) setWork(before);
              if (ended) setPaid(true);
              setBefore(null);
              setHeld(null);
              setGone(null);
            }}
          >
            ↶ undo
          </button>
          <button type="button" className={QUIET} onClick={again}>
            ↻ new quilt
          </button>
        </>
      }
      help={<p>drag the three patches onto the quilt. a row or a column that’s full is finished, and there’s room again; several at once count much more. it ends when none of the patches fits. your quilt waits here until you come back.</p>}
      keys="with a keyboard: 1, 2 or 3 takes a patch, arrows move it, enter sews it on."
    >
      <div {...carry} data-board className="game-board relative select-none [--above:250px] [--shape:.76]" style={{ WebkitTouchCallout: "none" }}>
        <div
          ref={quilt}
          data-quilt
          role="img"
          aria-label={`a quilt of 8 by 8, ${work?.quilt.filter(Boolean).length ?? 0} squares are sewn`}
          onClick={(e) => {
            if (!held || !patch || finger.current) return;
            const to = under(held.which, e.clientX, e.clientY);
            if (to.on) put(to.which, to.x, to.y);
          }}
          className="relative grid aspect-square touch-manipulation grid-cols-8 overflow-hidden rounded-lg border border-pink-100 bg-white shadow-soft"
        >
          {Array.from({ length: SIDE * SIDE }, (_, i) => {
            const here = work?.quilt[i] ?? 0;
            const over = shadow?.places.has(i);
            return (
              <span key={i} data-square={here || undefined} className={`relative p-px ${(Math.floor(i / 8 / 4) + Math.floor((i % 8) / 4)) % 2 ? "bg-lavender-50" : ""}`}>
                {here ? <Square fabric={here - 1} className="h-full w-full" /> : <span className="absolute inset-[12%] rounded-[18%] border border-lavender-100" />}
                {over && patch ? shadow!.fine ? <Square fabric={patch.fabric} className="absolute inset-px opacity-55" /> : <span className="absolute inset-px rounded-[18%] bg-pink-600/35" /> : null}
              </span>
            );
          })}
          {gone ? (
            <span key={gone.turn} className="pointer-events-none absolute inset-0">
              {gone.cells.map(([at, fabric]) => (
                <Square key={at} fabric={fabric} className="sewn absolute m-px" style={{ left: `${(at % SIDE) * 12.5}%`, top: `${Math.floor(at / SIDE) * 12.5}%`, width: "calc(12.5% - 2px)", height: "calc(12.5% - 2px)", animationDelay: `${((at % SIDE) + Math.floor(at / SIDE)) * 18}ms` }} />
              ))}
              <span className="floats absolute inset-x-0 top-[40%] mx-auto w-fit rounded-pill bg-white px-4 py-1 font-script text-[26px] text-pink-600 shadow-soft">+{gone.won}</span>
            </span>
          ) : null}
        </div>
        <div className="mt-2 grid h-[calc(var(--tray)*1px)] grid-cols-3" style={{ "--tray": Math.round(cell * 2.5) } as React.CSSProperties}>
          {[0, 1, 2].map((i) => {
            const p = work?.patches[i];
            const inHand = held?.which === i;
            const flies = inHand && finger.current?.far;
            return (
              <button
                key={i}
                type="button"
                data-patch={p ? i : undefined}
                disabled={!p || over}
                aria-pressed={inHand}
                aria-label={p ? `patch ${i + 1}: ${SHAPES[p.shape].wide} wide, ${SHAPES[p.shape].high} high, ${FABRICS[p.fabric]}` : "sewn on"}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" && e.key !== " ") return;
                  if (held?.on) return; // (then it means: sew)
                  e.preventDefault();
                  e.stopPropagation();
                  take(i);
                }}
                className={`flex touch-none cursor-grab items-center justify-center rounded-md outline-offset-[-3px] ${inHand && !flies ? "bg-lavender-100" : ""}`}
              >
                {p && cell ? (
                  <span className={flies ? "opacity-0" : work && !fitsSomewhere(work.quilt, p.shape) ? "opacity-30" : ""}>
                    <PatchPicture patch={p} cell={cell * 0.48} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div ref={flying} aria-hidden className={`pointer-events-none absolute left-0 top-0 z-30 drop-shadow-lg ${held && patch && finger.current?.far ? "" : "invisible"}`}>
          {patch && cell ? <PatchPicture patch={patch} cell={cell} /> : null}
        </div>
        {ended && work ? (
          <Ending round={!paid} title={work.points >= (bests.quilt ?? 0) ? "your finest quilt ✿" : "nothing fits any more"} onAgain={again}>
            {work.points} points{work.points < (bests.quilt ?? 0) ? `. your best is ${bests.quilt}` : ""}.
          </Ending>
        ) : null}
      </div>
      <Told>{gone ? `${gone.lines} ${gone.lines === 1 ? "line" : "lines"} finished, ${gone.won} points` : held?.on && patch ? `column ${held.x + 1}, row ${held.y + 1}${shadow?.fine ? "" : ", it doesn’t fit"}` : null}</Told>
    </Frame>
  );
}
