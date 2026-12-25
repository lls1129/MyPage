"use client";

import { useEffect, useRef, useState } from "react";
import { keepBest, useBests } from "@/lib/games/scores";
import { play } from "@/lib/games/sound";
import { HEARTS, HEIGHT, startFall, step, timesFor, WIDTH, type Fall, type Wish } from "@/lib/games/starfall";
import { Count, Ending, forTheGame, Frame, LOUD, QUIET, Told, useCalm, useReady, wayOf } from "../Frame";
import { paint, sparksOf, type Spark } from "./paint";

type Stage = "before" | "playing" | "paused" | "over";

export function Starfall() {
  const ready = useReady();
  const calm = useCalm();
  const bests = useBests();
  const [stage, setStage] = useState<Stage>("before");
  const [shown, setShown] = useState({ score: 0, hearts: HEARTS, times: 1 });
  const [record, setRecord] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const fall = useRef<Fall>(startFall());
  const wish = useRef<Wish>({ to: null, walk: 0 });
  const sparks = useRef<Spark[]>([]);
  const mood = useRef<{ face: "open" | "happy" | "wet"; until: number }>({ face: "happy", until: 0 });

  // The canvas is as sharp as the screen.
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const fit = () => {
      const width = Math.round(el.clientWidth * Math.min(2, devicePixelRatio || 1));
      if (!width) return;
      if (el.width !== width) [el.width, el.height] = [width, Math.round((width * HEIGHT) / WIDTH)];
      paint(c, fall.current, sparks.current, mood.current.face, calm);
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [calm, stage]);

  useEffect(() => {
    if (stage !== "playing") return;
    const c = canvas.current!.getContext("2d")!;
    let last = performance.now();
    let frame = requestAnimationFrame(function next(now) {
      // (After a hitch it goes on where it was, instead of jumping.)
      let time = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const f = fall.current;
      for (; time > 0; time -= 1 / 60) {
        const seconds = Math.min(time, 1 / 60);
        for (const h of step(f, seconds, wish.current)) {
          sparks.current.push(...sparksOf(h, calm));
          if (h.what === "caught" || h.what === "bright") play(h.what === "bright" ? "better" : "good", Math.min(9, f.streak % 10));
          if (h.what === "heart") play("better", 4);
          if (h.what === "wet") play("oh");
          mood.current = { face: h.what === "wet" ? "wet" : h.what === "missed" ? "open" : "happy", until: f.time + 0.6 };
        }
        for (const s of sparks.current) {
          s.age += seconds;
          s.x += s.dx * seconds;
          s.y += s.dy * seconds;
          if (!s.text) s.dy += 260 * seconds;
        }
      }
      sparks.current = sparks.current.filter((s) => s.age < 0.7);
      if (mood.current.until < f.time) mood.current.face = "open";
      paint(c, f, sparks.current, mood.current.face, calm);
      const times = timesFor(f.streak);
      setShown((s) => (s.score === f.score && s.hearts === f.hearts && s.times === times ? s : { score: f.score, hearts: f.hearts, times }));
      if (f.over) {
        setRecord(keepBest("starfall", f.score));
        setStage("over");
        return;
      }
      frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [stage, calm]);

  // It waits while one is somewhere else, or while something lies on top.
  useEffect(() => {
    if (stage !== "playing") return;
    const away = () => (document.hidden || document.querySelector("[role=dialog]")) && setStage("paused");
    const watch = new MutationObserver(away);
    watch.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("visibilitychange", away);
    return () => {
      watch.disconnect();
      document.removeEventListener("visibilitychange", away);
    };
  }, [stage]);

  const start = () => {
    fall.current = startFall();
    wish.current = { to: null, walk: 0 };
    sparks.current = [];
    setShown({ score: 0, hearts: HEARTS, times: 1 });
    setStage("playing");
  };

  useEffect(() => {
    const down = new Set<string>();
    const walk = () => {
      wish.current = { to: null, walk: (down.has("right") ? 1 : 0) - (down.has("left") ? 1 : 0) as Wish["walk"] };
    };
    const press = (e: KeyboardEvent) => {
      if (!forTheGame(e)) return;
      const way = wayOf(e.key);
      if (way === "left" || way === "right") {
        if (stage === "playing") {
          down.add(way);
          walk();
        }
        e.preventDefault();
      } else if ((e.key === " " || e.key === "p" ? stage === "playing" || stage === "paused" : e.key === "Escape" && stage === "playing") && !(e.key === " " && (e.target as Element).closest?.("button, a"))) {
        setStage(stage === "playing" ? "paused" : "playing");
        e.preventDefault();
      }
    };
    const release = (e: KeyboardEvent) => {
      const way = wayOf(e.key);
      if (way && down.delete(way)) walk();
    };
    const gone = () => {
      down.clear();
      wish.current.walk = 0;
    };
    document.addEventListener("keydown", press);
    document.addEventListener("keyup", release);
    window.addEventListener("blur", gone);
    return () => {
      gone();
      document.removeEventListener("keydown", press);
      document.removeEventListener("keyup", release);
      window.removeEventListener("blur", gone);
    };
  }, [stage]);

  // The cat goes where the finger or the mouse is.
  const follow = (e: React.PointerEvent) => {
    if (stage !== "playing") return;
    const r = canvas.current!.getBoundingClientRect();
    wish.current = { to: ((e.clientX - r.left) / r.width) * WIDTH, walk: 0 };
  };

  const best = bests.starfall;
  return (
    <Frame
      slug="starfall"
      numbers={
        <>
          <Count label="points">
            {shown.score}
            {shown.times > 1 ? <span className="ml-1 rounded-pill bg-amber-100 px-1.5 text-xs text-amber-900">× {shown.times}</span> : null}
          </Count>
          <Count label="hearts">
            <span role="img" aria-label={`${shown.hearts} of ${HEARTS}`} className="text-pink-400">
              {"♥".repeat(shown.hearts)}
              {"♡".repeat(HEARTS - shown.hearts)}
            </span>
          </Count>
          <Count label="best">{ready && best ? best : "–"}</Count>
        </>
      }
      buttons={
        <button type="button" className={QUIET} disabled={stage === "before" || stage === "over"} onClick={() => setStage(stage === "paused" ? "playing" : "paused")}>
          {stage === "paused" ? "▶ go on" : "❚❚ pause"}
        </button>
      }
      help={<p>catch the stars in the basket. ten without letting one fall, and each counts double, then three and four times. the pale ones are worth five. rain costs a heart, and now and then a heart comes back.</p>}
      keys="with a mouse: just move it. with a keyboard: ← and →, space for a break."
    >
      <div
        data-board
        data-stage={stage}
        onPointerDown={(e) => {
          if ((e.target as Element).closest("button")) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          follow(e);
        }}
        onPointerMove={follow}
        className="game-board @container night theme-keep relative aspect-4/5 touch-none select-none overflow-hidden rounded-lg border border-skynavy-500 bg-[linear-gradient(#0F0D2E,#2B2468_62%,#6357B8)] [--shape:.8]"
      >
        <Backdrop />
        <canvas ref={canvas} role="img" aria-label="a cat with a basket under falling stars" className={`absolute inset-0 h-full w-full ${stage === "playing" ? "cursor-none" : ""}`} />
        {stage === "before" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-4 pb-[33%] pt-[29%] text-center text-cream">
            <p className="font-script text-[25px] leading-tight @xs:text-[32px]">the sky is falling, softly</p>
            <p className="max-w-[26ch] text-sm font-medium text-cream/80">
              <span className="pointer-fine:hidden">hold a finger on the picture and move the cat.</span>
              <span className="pointer-coarse:hidden">move the cat with the mouse, or with ← and →.</span>
            </p>
            <button type="button" onClick={start} className={LOUD}>
              ▶ start
            </button>
          </div>
        ) : null}
        {stage === "paused" ? (
          <Ending night title="a little break" again="▶ go on" onAgain={() => setStage("playing")}>
            the stars wait.
          </Ending>
        ) : null}
        {stage === "over" ? (
          <Ending night title={record ? "your best night so far ✦" : "soaked, but happy"} onAgain={start}>
            {shown.score} points{best && !record ? `. your best is ${best}` : ""}.
          </Ending>
        ) : null}
      </div>
      <Told>{stage === "over" ? null : shown.hearts < HEARTS ? `${shown.hearts} hearts left` : null}</Told>
    </Frame>
  );
}

/** What doesn't move: stars far away, the moon, the hills. */
const Backdrop = () => (
  <svg viewBox="0 0 400 500" aria-hidden className="absolute inset-0 h-full w-full">
    <g fill="#FFF6E0">
      {[[32, 60, 1.4], [88, 128, 1], [140, 44, 1.2], [196, 96, 0.9], [236, 32, 1.3], [370, 150, 1.2], [52, 210, 1], [120, 262, 1.1], [66, 172, 1], [292, 236, 1.2], [352, 292, 0.9], [22, 318, 1.1], [172, 330, 0.9], [262, 318, 1]].map(([x, y, r]) => (
        <circle key={`${x}`} cx={x} cy={y} r={r} fillOpacity=".7" />
      ))}
    </g>
    <circle cx="322" cy="74" r="30" fill="#FFF1D2" />
    <path d="M308 66a6 6 0 1 0 .1 0ZM332 84a8 8 0 1 0 .1 0ZM328 54a4 4 0 1 0 .1 0Z" fill="#EBD3A2" fillOpacity=".7" />
    <path d="M0 402c60-34 118-26 180-4s140 22 220-14v116H0Z" fill="#534AB7" fillOpacity=".65" />
    <path d="M0 462c80-16 160-12 230-6s120 2 170-6v50H0Z" fill="#3C3489" />
    <path d="M30 470v-7M36 471v-10M42 470v-6M350 466v-7M356 467v-10M362 466v-6" stroke="#6357B8" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
