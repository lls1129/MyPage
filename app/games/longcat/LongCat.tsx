"use client";

import { useEffect, useRef, useState } from "react";
import { COLUMNS, pace, ROWS, startCat, step, turn, type Cat } from "@/lib/games/longcat";
import type { Way } from "@/lib/games/moons";
import { keepBest, useBests } from "@/lib/games/scores";
import { play } from "@/lib/games/sound";
import { allSpots, Choice, Count, Ending, Frame, LOUD, QUIET, Told, useAway, useCalm, useKeys, useReady, wayOf } from "../Frame";
import { CELL, paint, type Puff } from "./paint";

type Stage = "before" | "playing" | "paused" | "over";

export function LongCat() {
  const ready = useReady();
  const calm = useCalm();
  const bests = useBests();
  const [stage, setStage] = useState<Stage>("before");
  const [walls, setWalls] = useState(false);
  const [shown, setShown] = useState({ points: 0, long: 0 });
  const [record, setRecord] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cat = useRef<Cat | null>(null);
  /** Where the tip of its tail was one step ago. */
  const was = useRef<number | null>(null);
  const puffs = useRef<Puff[]>([]);
  const finger = useRef<{ x: number; y: number; id: number } | null>(null);
  const what = walls ? "longcat:fence" : "longcat";

  useEffect(() => {
    const el = canvas.current!;
    const fit = () => {
      const width = Math.round(el.clientWidth * Math.min(2, devicePixelRatio || 1));
      if (!width) return;
      if (el.width !== width) [el.width, el.height] = [width, Math.round((width * ROWS) / COLUMNS)];
      cat.current ??= startCat();
      paint(el.getContext("2d")!, cat.current, was.current, 1, [], walls, 0);
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [walls, stage]);

  useEffect(() => {
    if (stage !== "playing") return;
    const c = canvas.current!.getContext("2d")!;
    let last = performance.now();
    let passed = 0;
    let frame = requestAnimationFrame(function next(now) {
      // (After a hitch it goes on where it was, instead of jumping.)
      const time = Math.min(100, Math.max(0, now - last));
      last = now;
      passed += time;
      const lasts = pace(cat.current!.eaten);
      if (passed >= lasts) {
        passed -= lasts;
        const before = cat.current!;
        const { cat: after, happened } = step(before, walls);
        was.current = after.over || after.body.length > before.body.length ? null : before.body[before.body.length - 1];
        cat.current = after;
        // (For the tests, which can't see what is painted.)
        Object.assign(canvas.current!.dataset, { head: after.body[0], fish: after.fish });
        if (happened) {
          play(happened === "gold" ? "better" : "good", after.eaten % 7);
          puffs.current.push({ x: after.body[0] % COLUMNS, y: Math.floor(after.body[0] / COLUMNS), age: 0, text: happened === "gold" ? "+5" : "+1" });
          setShown({ points: after.points, long: after.body.length + after.grows });
        }
        if (after.over) {
          paint(c, after, null, 1, [], walls, now / 1000);
          setRecord(keepBest(what, after.points));
          play(after.over === "full" ? "win" : "oh");
          setStage("over");
          return;
        }
      }
      for (const p of puffs.current) p.age += time / 1000;
      puffs.current = puffs.current.filter((p) => p.age < 0.8);
      paint(c, cat.current!, was.current, calm ? 1 : passed / lasts, puffs.current, walls, calm ? 0 : now / 1000);
      frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [stage, walls, calm, what]);

  useAway(stage === "playing", () => setStage("paused"));

  const start = () => {
    cat.current = startCat();
    was.current = null;
    puffs.current = [];
    setShown({ points: 0, long: cat.current.body.length });
    setStage("playing");
  };
  const go = (way: Way) => {
    if (stage === "before") start();
    if (stage === "before" || stage === "playing") cat.current = turn(cat.current!, way);
  };
  useKeys((key, e) => {
    const way = wayOf(key);
    if (way) {
      go(way);
      return stage !== "over";
    }
    const onButton = key === " " && (e.target as Element).closest?.("button, a");
    // (Held down, it would go on and off and on.)
    if (((key === " " && !onButton) || key === "p") && (stage === "playing" || stage === "paused")) e.repeat || setStage(stage === "playing" ? "paused" : "playing");
    else if (key === "Escape" && stage === "playing") setStage("paused");
    else return false;
    return true;
  });

  const best = bests[what];
  return (
    <Frame
      slug="longcat"
      numbers={
        <>
          <Count label="points">{shown.points}</Count>
          <Count label="as long as">{shown.long || 3}</Count>
          <Count label="best">{ready && best ? best : "–"}</Count>
        </>
      }
      buttons={
        <button type="button" className={QUIET} disabled={stage === "before" || stage === "over"} onClick={() => setStage(stage === "paused" ? "playing" : "paused")}>
          {stage === "paused" ? "▶ go on" : "❚❚ pause"}
        </button>
      }
      choices={
        <Choice
          label="the edge"
          options={[["open", "without a fence"], ["fence", "with a fence"]] as const}
          value={walls ? "fence" : "open"}
          onChoose={(v) => {
            setWalls(v === "fence");
            cat.current = null;
            was.current = null;
            setShown({ points: 0, long: 0 });
            setStage("before");
          }}
        />
      }
      help={<p>every fish makes the cat a little longer and a little quicker. a golden one counts five, but it doesn’t wait. without a fence it walks out on one side and in on the other. it only mustn’t step on itself.</p>}
      keys="with a keyboard: the arrow keys, space for a break."
    >
      <div
        data-board
        data-stage={stage}
        onPointerDown={(e) => {
          if (e.button || (e.target as Element).closest("button")) return;
          finger.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          // One long stroke can have many turns in it.
          for (const at of allSpots(e)) {
            const f = finger.current;
            if (f?.id !== e.pointerId) return;
            const [dx, dy] = [at.clientX - f.x, at.clientY - f.y];
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) continue;
            finger.current = { x: at.clientX, y: at.clientY, id: f.id };
            go(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "up" : "down");
            // (Only one of them may start the game.)
            if (stage === "before") return;
          }
        }}
        onPointerUp={() => (finger.current = null)}
        onPointerCancel={() => (finger.current = null)}
        className="game-board theme-keep relative aspect-square touch-none select-none overflow-hidden rounded-lg border border-pink-100 bg-[#E9F3E2] shadow-soft"
      >
        <canvas ref={canvas} role="img" aria-label="a long cat, looking for fish" className="absolute inset-0 h-full w-full" />
        {stage === "before" ? (
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 bg-[linear-gradient(transparent,#E9F3E2_18%)] px-4 pb-[6%] pt-[7%] text-center text-pink-800">
            <p className="font-script text-[28px] leading-tight">somebody is hungry</p>
            <p className="text-sm font-medium">
              <span className="pointer-fine:hidden">stroke over the picture: that’s where it goes.</span>
              <span className="pointer-coarse:hidden">steer it with the arrow keys, or stroke with the mouse.</span>
            </p>
            <button type="button" onClick={start} className={LOUD}>
              ▶ start
            </button>
          </div>
        ) : null}
        {stage === "paused" ? (
          <Ending round={false} title="a little nap" again="▶ go on" onAgain={() => setStage("playing")}>
            the fish wait.
          </Ending>
        ) : null}
        {stage === "over" ? (
          <Ending title={cat.current?.over === "full" ? "nothing but cat ✿" : record ? "your longest cat ✿" : cat.current?.over === "wall" ? "bonk" : "ouch, my tail"} onAgain={start}>
            {shown.points} points, as long as {shown.long || 3} cushions{best && !record ? `. your best is ${best}` : ""}.
          </Ending>
        ) : null}
      </div>
      <Told>{stage === "playing" && shown.points && shown.points % 5 === 0 ? `${shown.points} points` : null}</Told>
    </Frame>
  );
}
