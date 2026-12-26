"use client";

import { useEffect, useRef, useState } from "react";
import { keepBest, useBests } from "@/lib/games/scores";
import { ALL, FACTS, FAMOUS, questions, ROUND, shapeOf, type Question, type ShapeId } from "@/lib/games/shapes";
import { play } from "@/lib/games/sound";
import { Choice, Count, Ending, Frame, LOUD, QUIET, Stars, useKeys, useReady } from "../Frame";

const LEVELS = [
  ["easy", "the famous ones"],
  ["medium", "all 27"],
  ["hard", "without lines"],
] as const;
type Level = (typeof LEVELS)[number][0];

/** Brighter stars are bigger. `magnitude` is ten times what astronomers say. */
const radius = (magnitude: number) => Math.max(0.7, 4.6 - magnitude * 0.075);

function Sky({ shape, lines, named }: { shape: ShapeId; lines: boolean; named: boolean }) {
  const s = shapeOf(shape);
  const dots = (list: number[], own: boolean) =>
    Array.from({ length: list.length / 3 }, (_, i) => {
      const [x, y, m] = list.slice(i * 3, i * 3 + 3);
      return <circle key={`${own}${i}`} cx={x} cy={y} r={Math.round(radius(m) * 10) / 10} fill={own ? "#FFF6E0" : "#CFCBF7"} fillOpacity={own ? 1 : Math.max(0.35, 0.95 - m / 90)} />;
    });
  return (
    <svg viewBox="0 0 320 320" role="img" aria-label={named ? `the stars of ${s.name}` : `a constellation: ${s.lines.length} lines between ${s.own.length / 3} stars`} className="block h-full w-full">
      <g>{dots(s.others, false)}</g>
      {lines ? (
        <g fill="none" stroke="#AFA9EC" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="slide-in">
          {s.lines.map((l, i) => (
            <polyline key={i} points={l.join(" ")} pathLength={1} className={named ? "" : "draw-lines"} />
          ))}
        </g>
      ) : null}
      <g>{dots(s.own, true)}</g>
    </svg>
  );
}

export function StarShapes() {
  const ready = useReady();
  const bests = useBests();
  const [level, setLevel] = useState<Level>("easy");
  const [round, setRound] = useState(0);
  const [list, setList] = useState<Question[] | null>(null);
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [chosen, setChosen] = useState<ShapeId | null>(null);
  const [record, setRecord] = useState(false);
  const next = useRef<HTMLButtonElement>(null);
  const names = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setList(questions(level === "easy" ? FAMOUS : ALL));
    setAt(0);
    setAnswers([]);
    setChosen(null);
  }, [level, round]);

  const q = list?.[at];
  const over = !!list && at >= ROUND;
  const right = answers.filter(Boolean).length;

  const answer = (id: ShapeId) => {
    if (!q || chosen) return;
    const ok = id === q.shape;
    setChosen(id);
    setAnswers([...answers, ok]);
    play(ok ? "better" : "oh", right % 6);
  };
  const go = () => {
    if (!chosen) return;
    setChosen(null);
    setAt(at + 1);
    // The button that was pressed goes away. From here one gets to the names.
    names.current?.focus({ preventScroll: true });
    if (at + 1 === ROUND) {
      setRecord(keepBest(`stars:${level}`, right) && right > 0);
      play("win");
    }
  };
  useEffect(() => {
    if (chosen) next.current?.focus({ preventScroll: true });
  }, [chosen]);
  useKeys((key) => {
    const n = Number(key);
    if (!q || chosen || !(n >= 1 && n <= 4)) return false;
    answer(q.names[n - 1]);
    return true;
  });

  const shape = q ? shapeOf(q.shape) : null;
  const best = bests[`stars:${level}`];

  return (
    <Frame
      slug="stars"
      numbers={
        <>
          <Count label="shape">
            {Math.min(at + 1, ROUND)} of {ROUND}
          </Count>
          <Count label="right">{right}</Count>
          <Count label="best">{ready && best !== undefined ? best : "–"}</Count>
        </>
      }
      buttons={
        <button type="button" className={QUIET} onClick={() => setRound((n) => n + 1)}>
          ↻ new game
        </button>
      }
      choices={<Choice label="how hard" options={LEVELS} value={level} onChoose={setLevel} />}
      help={<p>these are the real stars, as bright as they are and where they are, with north at the top. four names, one is right. “without lines” is how the sky itself asks.</p>}
      keys="with a keyboard: 1 to 4 for the names, enter for the next one."
    >
      <div data-board data-shape={q?.shape} className="game-board night theme-keep relative aspect-square overflow-hidden rounded-lg border border-skynavy-500 bg-[radial-gradient(circle_at_50%_30%,#2B2468,#12102F)] [--above-wide:292px] [--above:350px]">
        {q ? <Sky key={q.shape} shape={q.shape} lines={level !== "hard" || !!chosen} named={!!chosen} /> : null}
        {chosen && shape ? (
          <p className="pop-in pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-skynavy-900 to-transparent px-4 pb-3 pt-8 text-center font-script text-[26px] leading-tight text-cream">
            {shape.name}
            <span className="font-sans text-sm font-medium text-cream/80">
              {" "}
              {shape.meaning === shape.name ? "" : `· ${shape.meaning}`}
            </span>
          </p>
        ) : null}
        {over ? (
          <Ending night title={right === ROUND ? "you know them all ✦" : right >= 7 ? "at home up there" : right >= 4 ? "a good start" : "they’ll be back tomorrow night"} onAgain={() => setRound((n) => n + 1)}>
            <Stars got={right >= 9 ? 3 : right >= 6 ? 2 : right >= 3 ? 1 : 0} of={3} />
            {right} of {ROUND} were right{record ? ". your best so far" : ""}.
          </Ending>
        ) : null}
      </div>
      <div className="mt-3 w-full max-w-[640px]">
        <div ref={names} tabIndex={-1} role="group" aria-label={`shape ${Math.min(at + 1, ROUND)} of ${ROUND}, which one is it?`} className={`grid grid-cols-2 gap-2 outline-none ${over ? "invisible" : ""}`}>
          {(q?.names ?? ["", "", "", ""]).map((id, i) => {
            const state = !chosen || !id ? "" : id === q!.shape ? "right" : id === chosen ? "wrong" : "other";
            return (
              <button
                key={`${at}-${i}`}
                type="button"
                data-answer={id || undefined}
                disabled={!id || !!chosen}
                onClick={() => id && answer(id)}
                className={`flex min-h-11 items-center gap-2 rounded-md border px-3 py-1.5 text-left text-sm font-semibold transition-colors ${
                  { "": "border-pink-100 bg-white text-pink-800 hover:border-pink-200", right: "border-amber-400 bg-amber-100 text-amber-900", wrong: "border-lavender-200 bg-lavender-50 text-lavender-800", other: "border-pink-100 bg-white text-pink-800 opacity-45" }[state]
                }`}
              >
                <span aria-hidden className="w-4 shrink-0 text-center text-xs text-lavender-600">
                  {state === "right" ? "✓" : state === "wrong" ? "✕" : i + 1}
                </span>
                <span className="min-w-0 leading-tight">{id ? shapeOf(id as ShapeId).name : "…"}</span>
              </button>
            );
          })}
        </div>
        {/* (The room for it is there from the start, so nothing jumps.) */}
        <div className="mt-2.5 flex min-h-12 items-center justify-between gap-4">
          <p role="status" className="text-sm leading-snug text-ink/80">
            {chosen && q ? (
              <>
                <strong className="text-pink-800">{chosen === q.shape ? "yes!" : `it’s ${shape!.name}.`}</strong> {FACTS[q.shape]}
              </>
            ) : null}
          </p>
          {chosen ? (
            <button ref={next} type="button" onClick={go} className={LOUD}>
              {at + 1 === ROUND ? "and? →" : "next →"}
            </button>
          ) : null}
        </div>
      </div>
    </Frame>
  );
}
