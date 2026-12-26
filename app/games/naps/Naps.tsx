"use client";

import { useEffect, useRef, useState } from "react";
import { around, count, isDone, layDown, opens, SIZES, think, TREATS, type Naps as Room } from "@/lib/games/naps";
import { keepBest, useBests } from "@/lib/games/scores";
import { play } from "@/lib/games/sound";
import { Act, Choice, Count, Ending, Frame, QUIET, Stars, Told, useKeys, useReady, useSoon, wayOf } from "../Frame";

/** The colour of each number. */
const INK = ["", "#2F7FBF", "#3E8A3A", "#C8365F", "#5B49B8", "#A0561F", "#157F78", "#72243E", "#444"];

type Game = { room: Room | null; open: ReadonlySet<number>; marks: ReadonlySet<number>; woken: ReadonlySet<number> };
const EMPTY: Game = { room: null, open: new Set(), marks: new Set(), woken: new Set() };

const Cat = ({ awake }: { awake: boolean }) => (
  <svg viewBox="-20 -20 40 40" aria-hidden className="block h-full w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M-13.5-15.5-4-9c2.5-.6 5.5-.6 8 0l9.5-6.500C15-9 16-3 15.5 3 15 11.5 8 16 0 16S-15 11.5-15.5 3C-16-3-15-9-13.5-15.500Z" fill="#FAC775" stroke="#D98F1E" strokeWidth="1.6" />
    <path d={awake ? "M-6 0v2.500M6 0v2.5" : "M-9 2q2.5 2.5 5 0M4 2q2.5 2.5 5 0"} stroke="#72243E" strokeWidth={awake ? 3.2 : 1.8} />
    <path d="M-2 6h4L0 8.500Z" fill="#D4537E" />
  </svg>
);

export function Naps() {
  const ready = useReady();
  const bests = useBests();
  const [which, setWhich] = useState(0);
  const [game, setGame] = useState<Game>(EMPTY);
  const [marking, setMarking] = useState(false);
  const [tip, setTip] = useState<number | null>(null);
  const [cursor, setCursor] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  /** A finger that stays where it is marks a cushion. */
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const pressed = useRef(false);
  const touch = useRef(false);

  const size = SIZES[which];
  const { room, open, marks, woken } = game;
  const all = size.columns * size.rows;
  const treats = TREATS - woken.size;
  const lost = treats <= 0;
  const done = !!room && !lost && isDone(room, open);
  const over = done || lost;
  const ended = useSoon(over, 900);
  const rest = size.cats - marks.size - woken.size;

  const start = (next = which) => {
    setWhich(next);
    setGame(EMPTY);
    setTip(null);
    setCursor(0);
  };
  useEffect(() => () => clearTimeout(press.current?.timer), []);

  const look = (at: number) => {
    if (over || marks.has(at) || woken.has(at)) return;
    setTip(null);
    const here = room ?? layDown(size, at);
    // On a number all of whose cats are found: look under the rest around it.
    let places = [at];
    if (open.has(at)) {
      const near = around(here, at);
      if (near.filter((i) => marks.has(i) || woken.has(i)).length !== count(here, at)) return;
      places = near.filter((i) => !open.has(i) && !marks.has(i) && !woken.has(i));
      if (!places.length) return;
    }
    const cats = places.filter((i) => here.cats.has(i));
    let next = open;
    for (const i of places) if (!here.cats.has(i)) next = opens(here, next, i);
    const awake = new Set([...woken, ...cats]);
    // (What has opened by itself needs no mark any more.)
    setGame({ room: here, open: next, marks: new Set([...marks].filter((i) => !next.has(i))), woken: awake });
    if (isDone(here, next) && awake.size < TREATS) {
      play("win");
      keepBest(`naps:${size.slug}`, TREATS - awake.size);
    } else play(cats.length ? "oh" : next.size - open.size > 3 ? "good" : "tap", 2);
  };
  /** Puts a "z z" there or takes it away, if there's anything to mark. */
  const mark = (at: number): boolean => {
    if (over || open.has(at) || woken.has(at) || !room) return false;
    setTip(null);
    const next = new Set(marks);
    if (!next.delete(at)) next.add(at);
    setGame({ ...game, marks: next });
    play("tap");
    return true;
  };
  const hint = () => {
    if (over) return;
    if (!room) return setTip(Math.floor(all / 2));
    const safe = [...think(room, open).safe].filter((i) => !open.has(i));
    // A mark in the wrong place comes first: it's taken away, and one can look.
    const wrong = [...marks].find((i) => !room.cats.has(i));
    if (wrong !== undefined) mark(wrong);
    setTip(wrong ?? safe[0] ?? null);
  };

  const spot = (e: { target: EventTarget | null }) => {
    const v = (e.target as Element).closest?.("[data-cushion]")?.getAttribute("data-cushion");
    return v == null ? null : Number(v);
  };
  const letGo = () => {
    clearTimeout(press.current?.timer);
    press.current = null;
  };
  useKeys((key, e) => {
    const at = spot(e);
    if (at === null) {
      // From anywhere else on the page the arrows lead onto the board.
      if (!wayOf(key)) return false;
      grid.current?.querySelector<HTMLElement>(`[data-cushion="${cursor}"]`)?.focus();
      return true;
    }
    if (key === "f" || key === "m") {
      mark(at);
      return true;
    }
    const way = wayOf(key);
    if (!way) return false;
    const [x, y] = [at % size.columns, Math.floor(at / size.columns)];
    const to = Math.min(size.rows - 1, Math.max(0, y + (way === "down" ? 1 : way === "up" ? -1 : 0))) * size.columns + Math.min(size.columns - 1, Math.max(0, x + (way === "right" ? 1 : way === "left" ? -1 : 0)));
    setCursor(to);
    grid.current?.querySelector<HTMLElement>(`[data-cushion="${to}"]`)?.focus();
    return true;
  });

  const best = bests[`naps:${size.slug}`];
  return (
    <Frame
      slug="naps"
      numbers={
        <>
          <Count label="to find">{rest}</Count>
          <Count label="treats">
            <span role="img" aria-label={`${treats} of ${TREATS}`} className="text-pink-400">
              {"♥".repeat(Math.max(0, treats))}
              {"♡".repeat(TREATS - Math.max(0, treats))}
            </span>
          </Count>
          <Count label="best">
            {ready && best ? (
              <span role="img" aria-label={`${best} of ${TREATS} stars`} className="text-amber-600">
                {"★".repeat(best)}
              </span>
            ) : (
              "–"
            )}
          </Count>
        </>
      }
      buttons={
        <>
          <button type="button" aria-pressed={marking} className={`${QUIET} ${marking ? "bg-lavender-100!" : ""}`} onClick={() => setMarking(!marking)}>
            z z mark
          </button>
          <button type="button" className={QUIET} disabled={over} onClick={hint}>
            hint
          </button>
          <Act sign="↻" label="new room" onClick={() => start()} />
        </>
      }
      choices={<Choice label="how many cats" options={SIZES.map((s, i) => [i, s.name] as const)} value={which} onChoose={start} />}
      help={
        <p>
          look under the cushions, but let the cats sleep. a number says how many of them lie right around it, corners too. where you’re sure, put a
          “z z”. whoever wakes up wants a treat, and there are only three. nobody ever has to guess: it can all be worked out.
        </p>
      }
      keys="with a mouse: the right button puts a “z z”. with a keyboard: arrows, enter to look, f for “z z”."
    >
      <div data-board className="game-board @container relative aspect-square select-none rounded-lg border border-pink-100 bg-white p-1.5 shadow-soft" style={{ WebkitTouchCallout: "none" }}>
        <div
          ref={grid}
          role="grid"
          aria-label="cushions"
          className="grid h-full w-full touch-manipulation gap-[2px] sm:gap-[3px]"
          style={{ fontSize: `${46 / size.columns}cqw`, gridTemplateColumns: `repeat(${size.columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${size.rows}, minmax(0, 1fr))` }}
          onPointerDown={(e) => {
            touch.current = e.pointerType !== "mouse";
            pressed.current = false;
            const at = spot(e);
            letGo();
            if (!touch.current || at === null) return;
            press.current = {
              x: e.clientX,
              y: e.clientY,
              timer: setTimeout(() => {
                // (Where nothing can be marked, it's a slow tap.)
                if (!mark(at)) return;
                pressed.current = true;
                navigator.vibrate?.(12);
              }, 380),
            };
          }}
          onPointerMove={(e) => press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 10 && letGo()}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onPointerLeave={letGo}
          onContextMenu={(e) => {
            e.preventDefault();
            const at = spot(e);
            if (!touch.current && at !== null) mark(at);
          }}
          onClick={(e) => {
            const at = spot(e);
            // (A long press has already done its work.)
            if (at === null || pressed.current) return void (pressed.current = false);
            setCursor(at);
            if (marking && !open.has(at)) mark(at);
            else look(at);
          }}
        >
          {Array.from({ length: all }, (_, i) => {
            const isOpen = open.has(i);
            const awake = woken.has(i);
            const marked = marks.has(i);
            const cat = awake || (over && !!room?.cats.has(i));
            const near = isOpen && room ? count(room, i) : 0;
            const row = Math.floor(i / size.columns) + 1;
            return (
              <button
                key={i}
                type="button"
                data-cushion={i}
                data-state={isOpen ? "open" : awake ? "awake" : marked ? "marked" : "shut"}
                tabIndex={i === cursor ? 0 : -1}
                aria-label={`row ${row}, ${(i % size.columns) + 1}: ${isOpen ? (near ? `${near} ${near === 1 ? "cat" : "cats"} around` : "nobody around") : awake ? "a cat, awake" : cat ? "a sleeping cat" : marked ? "marked" : "a cushion"}`}
                className={`relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-[22%] text-[1em] font-bold leading-none ${
                  isOpen ? "bg-lavender-50" : cat ? (awake ? "bg-amber-100" : "bg-lavender-100") : `border border-pink-200 bg-pink-100 ${marked ? "" : "[background-image:radial-gradient(var(--color-pink-400)_7%,transparent_9%)]"}`
                } ${tip === i ? "ring-3 ring-amber-400" : ""}`}
              >
                {cat ? (
                  <span className="pop-in block h-[84%] w-[84%]">
                    <Cat awake={awake} />
                  </span>
                ) : near ? (
                  <span style={{ color: INK[near] }} className="rounded-full bg-white/85 px-[.28em] py-[.1em]">
                    {near}
                  </span>
                ) : marked ? (
                  <span aria-hidden className="pop-in font-script text-lavender-600">
                    zz
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {ended ? (
          <Ending
            title={
              done ? (
                <>
                  <Stars got={Math.max(0, treats)} of={TREATS} />
                  sweet dreams ✿
                </>
              ) : (
                "everybody is awake"
              )
            }
            again={done ? "↻ another room" : "↻ once more"}
            onAgain={() => start()}
          >
            {done ? (woken.size ? `all found, and ${woken.size === 1 ? "one woke" : `${woken.size} woke`} up.` : "all found, and nobody woke up.") : "three woke up, and the treats are gone. they’ll nap again."}
          </Ending>
        ) : null}
      </div>
      <Told>{tip !== null ? `hint: row ${Math.floor(tip / size.columns) + 1}, ${(tip % size.columns) + 1}` : woken.size && !over ? `a cat woke up. ${treats} treats left` : null}</Told>
    </Frame>
  );
}
