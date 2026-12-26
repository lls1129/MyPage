"use client";

import { useEffect, useRef, useState } from "react";
import { keepBest, useBests } from "@/lib/games/scores";
import { play } from "@/lib/games/sound";
import { beside, covered, grab, isDone, isJoined, lead, leadTo, LEVELS, noThreads, tangle, type Threads, type Yarn as Tangle } from "@/lib/games/yarn";
import { Act, allSpots, Choice, Count, Ending, Frame, QUIET, Told, toTheBoard, useKeys, useReady, useSoon, wayOf } from "../Frame";
import { SIGNS } from "../signs";

const YARNS = [
  { name: "rose", colour: "#E9577F", sign: SIGNS.heart },
  { name: "sun", colour: "#EFA42A", sign: SIGNS.star },
  { name: "leaf", colour: "#5FA447", sign: SIGNS.leaf },
  { name: "sky", colour: "#3C8FD6", sign: SIGNS.drop },
  { name: "lilac", colour: "#8F78E8", sign: SIGNS.moon },
  { name: "cocoa", colour: "#A0643A", sign: SIGNS.square },
  { name: "sea", colour: "#23A395", sign: SIGNS.flower },
];

type Game = { yarn: Tangle; solution: Threads; threads: Threads; past: Threads[]; hints: number };
const fresh = (level: number): Game => {
  const { yarn, solution } = tangle(LEVELS[level].side, LEVELS[level].colours);
  return { yarn, solution, threads: noThreads(yarn), past: [], hints: 0 };
};

export function Yarn() {
  const ready = useReady();
  const bests = useBests();
  const [level, setLevel] = useState(0);
  const [game, setGame] = useState<Game | null>(null);
  /** The same, for fingers that are quicker than the picture. */
  const now = useRef<Game | null>(null);
  const hand = useRef<number | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);

  const set = (g: Game) => {
    now.current = g;
    setGame(g);
  };
  const hold = (colour: number | null) => {
    hand.current = colour;
    setHeld(colour);
  };
  const start = (which = level) => {
    hold(null);
    setLevel(which);
    set(fresh(which));
  };
  useEffect(() => set(fresh(0)), []);

  const done = game ? isDone(game.yarn, game.threads) : false;
  const ended = useSoon(done);
  const size = LEVELS[level];

  const take = (spot: number) => {
    const g = now.current;
    if (!g || isDone(g.yarn, g.threads)) return false;
    const got = grab(g.yarn, g.threads, spot);
    if (!got) return false;
    hold(got.colour);
    set({ ...g, threads: got.threads, past: [...g.past.slice(-30), g.threads] });
    play("tap");
    return true;
  };
  const change = (threads: Threads, colour: number) => {
    const g = now.current!;
    if (threads === g.threads) return;
    const joined = isJoined(g.yarn, threads, colour) && !isJoined(g.yarn, g.threads, colour);
    set({ ...g, threads });
    if (isDone(g.yarn, threads)) {
      hold(null);
      play("win");
      if (!g.hints) keepBest(`yarn:${g.yarn.side}`, (bests[`yarn:${g.yarn.side}`] ?? 0) + 1);
    } else if (joined) play("better", colour);
  };

  /** The spot under a finger; null right between two, where it isn't clear yet. */
  const spotAt = (e: { clientX: number; clientY: number }, r: DOMRect, sure = false) => {
    const { side } = now.current!.yarn;
    const inside = (v: number) => Math.min(side - 0.001, Math.max(0, v * side));
    const [x, y] = [inside((e.clientX - r.left) / r.width), inside((e.clientY - r.top) / r.height)];
    const spot = Math.floor(y) * side + Math.floor(x);
    const clear = Math.max(Math.abs((x % 1) - 0.5), Math.abs((y % 1) - 0.5)) < 0.36;
    const tip = hand.current === null ? undefined : now.current!.threads[hand.current].at(-1);
    return sure || clear || (tip !== undefined && beside(side, tip, spot)) ? spot : null;
  };

  const hint = () => {
    const g = now.current;
    if (!g || done) return;
    const same = (a: number[], b: number[]) => a.join() === b.join() || a.join() === b.toReversed().join();
    const colour = g.solution.findIndex((s, c) => !same(s, g.threads[c]));
    if (colour < 0) return;
    const way = g.solution[colour];
    const cut = (t: number[]) => {
      const at = t.findIndex((spot) => way.includes(spot));
      return at < 0 ? t : t.slice(0, at);
    };
    set({ ...g, hints: g.hints + 1, past: [...g.past, g.threads] });
    change(g.threads.map((t, c) => (c === colour ? way : cut(t))), colour);
  };
  const back = () => {
    const g = now.current;
    if (!g?.past.length || done) return;
    hold(null);
    set({ ...g, threads: g.past[g.past.length - 1], past: g.past.slice(0, -1) });
  };

  useKeys((key, e) => {
    const g = now.current;
    if (!g || done) return false;
    const { side } = g.yarn;
    const way = wayOf(key);
    if (way) {
      toTheBoard();
      const at = cursor ?? g.yarn.ends[0][0];
      const to = at + { left: -1, right: 1, up: -side, down: side }[way];
      if (cursor === null) setCursor(at);
      else if (to >= 0 && to < side * side && beside(side, at, to)) {
        if (held === null) setCursor(to);
        else {
          const next = lead(g.yarn, g.threads, held, to);
          if (!next) return true;
          change(next, held);
          setCursor(to);
          if (isJoined(g.yarn, next, held)) hold(null);
        }
      }
      return true;
    }
    if ((key === " " || key === "Enter") && cursor !== null && !(e.target as Element).closest?.("button, a")) {
      if (held !== null) hold(null);
      else take(cursor);
      return true;
    }
    return false;
  });

  const joined = game ? game.yarn.ends.filter((_, c) => isJoined(game.yarn, game.threads, c)).length : 0;
  const side = game?.yarn.side ?? size.side;
  const open = game ? side * side - covered(game.yarn, game.threads) : side * side;
  const xy = (spot: number) => [(spot % side) * 20 + 10, Math.floor(spot / side) * 20 + 10];

  return (
    <Frame
      slug="yarn"
      numbers={
        <>
          <Count label="joined">
            {joined} of {size.colours}
          </Count>
          <Count label="empty">{open}</Count>
          <Count label="done">{ready ? (bests[`yarn:${size.side}`] ?? 0) : "–"}</Count>
        </>
      }
      buttons={
        <>
          <Act sign="↶" label="undo" disabled={!game?.past.length || done} onClick={back} />
          <button type="button" className={QUIET} disabled={!game || done} onClick={hint}>
            hint
          </button>
          <Act sign="↻" label="new one" onClick={() => start()} />
        </>
      }
      choices={<Choice label="how big" options={LEVELS.map((l, i) => [i, `${l.side} × ${l.side}`] as const)} value={level} onChoose={start} />}
      help={
        <p>
          lead each ball of yarn to the cat of its color. threads can’t cross, a new one cuts the old one, and in the end no spot may be empty.
          there’s always a way.
        </p>
      }
      keys="with a keyboard: arrows to a ball, space to pick up the thread, arrows to lead it."
    >
      <div data-board className="game-board relative aspect-square select-none rounded-lg border border-pink-100 bg-white p-1.5 shadow-soft">
        <svg
          viewBox={`0 0 ${side * 20} ${side * 20}`}
          role="img"
          aria-label={`${size.colours} balls of yarn and ${size.colours} cats, tangled up`}
          className={`block h-full w-full touch-none ${done ? "" : held === null ? "cursor-grab" : "cursor-grabbing"}`}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          onPointerDown={(e) => {
            // (One finger leads the thread; a second one doesn’t count.)
            if (e.button || !game || !e.isPrimary) return;
            setCursor(null);
            if (take(spotAt(e, e.currentTarget.getBoundingClientRect(), true)!)) e.currentTarget.setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!e.isPrimary) return;
            const r = e.currentTarget.getBoundingClientRect();
            for (const at of allSpots(e)) {
              // (With the last thread it's done, and the hand is empty.)
              const g = now.current;
              if (hand.current === null || !g || !e.buttons) return;
              const spot = spotAt(at, r);
              if (spot !== null) change(leadTo(g.yarn, g.threads, hand.current, spot), hand.current);
            }
          }}
          onPointerUp={(e) => e.isPrimary && hold(null)}
          onPointerCancel={(e) => e.isPrimary && hold(null)}
        >
          {Array.from({ length: side * side }, (_, i) => {
            const c = game?.threads.findIndex((t) => t.includes(i)) ?? -1;
            const [x, y] = xy(i);
            return <rect key={i} data-spot={i} x={x - 9.2} y={y - 9.2} width="18.4" height="18.4" rx="4" fill={c >= 0 ? YARNS[c].colour : "var(--color-lavender-50)"} fillOpacity={c >= 0 ? 0.2 : 1} />;
          })}
          {game?.threads.map((t, c) =>
            t.length > 1 ? (
              <g key={c} data-thread={c}>
                <path d={`M${t.map((s) => xy(s).join(" ")).join("L")}`} stroke={YARNS[c].colour} strokeWidth="6.4" />
                <path d={`M${t.map((s) => xy(s).join(" ")).join("L")}`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.1" strokeDasharray="1.6 2.6" />
              </g>
            ) : null
          )}
          {game?.yarn.ends.map(([ball, cat], c) => {
            const { colour, sign } = YARNS[c];
            const awake = isJoined(game.yarn, game.threads, c);
            const [bx, by] = xy(ball);
            const [cx, cy] = xy(cat);
            return (
              <g key={c}>
                <g data-ball={c} transform={`translate(${bx} ${by})`}>
                  <circle r="7.8" fill={colour} />
                  <path d="M-6.6-3.6C-3-7.6 3-7.6 6.6-3.6M-6.6 3.6C-3 7.6 3 7.6 6.6 3.6M-7.6-.8C-7-3-5-5-3-5.6M7.6.8C7 3 5 5 3 5.6" stroke="#fff" strokeOpacity=".55" strokeWidth="1" />
                  <path d={sign} transform="scale(.8)" fill="#fff" />
                </g>
                <g data-cat={c} transform={`translate(${cx} ${cy})`}>
                  <path d="M-7.6-8.4-3-5.7c1.9-.4 4.1-.4 6 0l4.6-2.7c.9 2.5 1.1 5.5.9 8.3C8.2 5 4.5 8.2 0 8.2S-8.2 5-8.5-.1c-.2-2.8 0-5.8.9-8.3Z" fill={colour} />
                  <path d={awake ? "M-4.3 1.2v1.2M4.3 1.2v1.2" : "M-5.7 1.5q1.4 1.5 2.8 0M2.9 1.5q1.4 1.5 2.8 0"} stroke="#fff" strokeWidth={awake ? 1.9 : 1.1} />
                  <path d="M-1.1 3.8q1.1 1.5 2.2 0" stroke="#fff" strokeWidth="1" />
                  <path d={sign} transform="translate(0 -2.5) scale(.48)" fill="#fff" />
                </g>
              </g>
            );
          })}
          {cursor !== null && !done ? <rect x={xy(cursor)[0] - 9.2} y={xy(cursor)[1] - 9.2} width="18.4" height="18.4" rx="4" stroke="var(--color-pink-600)" strokeWidth="1.3" strokeDasharray={held === null ? "3 2.5" : undefined} /> : null}
        </svg>
        {ended && game ? (
          <Ending title="all untangled ✿" again="↻ another one" onAgain={() => start()}>
            every cat has its yarn{game.hints ? `, with ${game.hints} ${game.hints === 1 ? "hint" : "hints"}` : ""}.
          </Ending>
        ) : null}
      </div>
      <p className="mt-2 min-h-5 text-xs font-semibold text-pink-800">{game && !done && joined === size.colours ? "all of them are joined, but some spots are still empty" : null}</p>
      <Told>{held === null ? (joined ? `${joined} of ${size.colours} joined` : null) : `${YARNS[held].name} in hand`}</Told>
    </Frame>
  );
}
