"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { longer, tempo } from "@/lib/games/melody";
import { keepBest, useBests } from "@/lib/games/scores";
import { play, useSound, wake } from "@/lib/games/sound";
import { hushMusic } from "@/lib/music";
import { Count, Ending, Frame, LOUD, QUIET, Told, useAway, useKeys, useReady } from "../Frame";

/** The five singers, from the lowest to the highest. */
const CATS = [
  { name: "plum", fur: "#A893E8", edge: "#6B55B8", light: "#D9CEFA" },
  { name: "sky", fur: "#7DB8EE", edge: "#2F78B4", light: "#CBE4FA" },
  { name: "mint", fur: "#8FD1A6", edge: "#3D8A59", light: "#D0F0DB" },
  { name: "honey", fur: "#FFC95E", edge: "#BF7F0A", light: "#FFECC2" },
  { name: "rose", fur: "#F48BAE", edge: "#B93360", light: "#FCD7E3" },
];
const HEARTS = 3;

/** `listen`: the cats sing; `sing`: it's one's own turn. */
type Stage = "before" | "listen" | "sing" | "right" | "wrong" | "paused" | "over";

export function Melody() {
  const ready = useReady();
  const bests = useBests();
  const [sound, toggleSound] = useSound();
  const [stage, setStage] = useState<Stage>("before");
  const [notes, setNotes] = useState<number[]>([]);
  /** How many notes of it have been sung back. */
  const [at, setAt] = useState(0);
  const [hearts, setHearts] = useState(HEARTS);
  const [lit, setLit] = useState<{ cat: number; turn: number } | null>(null);
  const [record, setRecord] = useState(false);
  const turn = useRef(0);

  const sing = (cat: number) => {
    setLit({ cat, turn: ++turn.current });
    play("good", cat);
  };
  // A mouth doesn't stay open.
  useEffect(() => {
    if (!lit) return;
    const t = setTimeout(() => setLit(null), 260);
    return () => clearTimeout(t);
  }, [lit]);

  // The cats sing it, one note after the other.
  useEffect(() => {
    if (stage !== "listen") return;
    let i = 0;
    let t = setTimeout(function next() {
      if (i === notes.length) {
        setAt(0);
        setStage("sing");
        return;
      }
      sing(notes[i++]);
      t = setTimeout(next, i === notes.length ? 420 : tempo(notes.length));
    }, 650);
    return () => clearTimeout(t);
  }, [stage, notes]);
  useEffect(() => {
    if (stage !== "right" && stage !== "wrong") return;
    const t = setTimeout(() => {
      if (stage === "right") setNotes(longer(notes));
      setStage("listen");
    }, stage === "right" ? 800 : 1300);
    return () => clearTimeout(t);
  }, [stage, notes]);
  useAway(["listen", "sing", "right", "wrong"].includes(stage), () => setStage("paused"));

  const start = () => {
    setNotes(longer(longer([])));
    setHearts(HEARTS);
    setRecord(false);
    setStage("listen");
  };
  const press = (cat: number) => {
    if (stage !== "sing") return;
    if (notes[at] === cat) {
      sing(cat);
      if (at + 1 < notes.length) return setAt(at + 1);
      setAt(at + 1);
      if (keepBest("melody", notes.length)) setRecord(true);
      setTimeout(() => play("better", 5), 320);
      setStage("right");
      return;
    }
    setLit({ cat, turn: ++turn.current });
    play("oh");
    const left = hearts - 1;
    setHearts(left);
    setStage(left ? "wrong" : "over");
  };
  useKeys((key) => {
    if (/^[1-5]$/.test(key)) {
      press(Number(key) - 1);
      return true;
    }
    return false;
  });

  const right = notes.length - 1 > 1 ? notes.length - 1 : 0;
  const best = bests.melody;
  const says =
    stage === "listen" ? "listen…" : stage === "sing" ? "your turn" : stage === "right" ? "lovely ✿" : stage === "wrong" ? "not quite. once more:" : "";
  return (
    <Frame
      slug="melody"
      numbers={
        <>
          <Count label="notes">{notes.length || "–"}</Count>
          <Count label="hearts">
            <span role="img" aria-label={`${hearts} of ${HEARTS}`} className="text-pink-400">
              {"♥".repeat(hearts)}
              {"♡".repeat(HEARTS - hearts)}
            </span>
          </Count>
          <Count label="best">{ready && best ? `${best} notes` : "–"}</Count>
        </>
      }
      buttons={
        <button type="button" className={QUIET} disabled={stage === "before" || stage === "over"} onClick={() => setStage(stage === "paused" ? "listen" : "paused")}>
          {stage === "paused" ? "▶ go on" : "❚❚ pause"}
        </button>
      }
      help={<p>five cats sing a little tune. sing it back by tapping them, and it gets one note longer each time. a wrong note costs a heart, then they sing it for you again. it works without sound, too: watch their mouths.</p>}
      keys="with a keyboard: 1 to 5, clockwise from the top."
    >
      <div data-board data-stage={stage} className="game-board @container relative aspect-square select-none rounded-lg border border-pink-100 bg-[radial-gradient(circle,var(--color-pink-50),var(--color-lavender-100))] shadow-soft">
        <p className="absolute inset-0 m-auto flex h-fit w-[34%] flex-col items-center text-center">
          <span className="font-script text-[clamp(22px,7cqw,34px)] leading-tight text-pink-600">{says}</span>
          <span aria-hidden className="mt-2 flex flex-wrap justify-center gap-1">
            {stage !== "before" && stage !== "over"
              ? notes.map((_, i) => <span key={i} className={`h-2 w-2 rounded-full ${i < at && (stage === "sing" || stage === "right") ? "bg-pink-400" : "bg-lavender-200"}`} />)
              : null}
          </span>
        </p>
        {CATS.map((c, i) => {
          const angle = ((i * 72 - 90) * Math.PI) / 180;
          const singing = lit?.cat === i;
          const bad = singing && (stage === "wrong" || stage === "over");
          return (
            <button
              key={c.name}
              type="button"
              data-singer={i}
              data-singing={singing || undefined}
              aria-label={`${c.name}, note ${i + 1}`}
              aria-disabled={stage !== "sing"}
              onPointerDown={(e) => {
                if (e.button) return;
                press(i);
              }}
              // (A mouse and a finger have been heard already.)
              onClick={(e) => e.detail === 0 && press(i)}
              className={`absolute flex h-[31%] w-[31%] items-center justify-center rounded-full border-4 p-[4%] transition-[scale,box-shadow] duration-100 ${singing ? "z-10 scale-110" : ""} ${stage === "sing" ? "cursor-pointer touch-none" : "cursor-default touch-manipulation"}`}
              style={{
                left: `${50 + Math.cos(angle) * 32.5 - 15.5}%`,
                top: `${51.5 + Math.sin(angle) * 32.5 - 15.5}%`,
                background: singing ? c.fur : c.light,
                borderColor: bad ? "#B3261E" : singing ? "#fff" : c.fur,
                boxShadow: singing ? `0 0 0 6px ${c.fur}66, 0 0 34px ${c.fur}` : undefined,
              }}
            >
              <svg viewBox="-20 -20 40 40" aria-hidden className="block h-full w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d="M-13.5-15.5-4-9c2.5-.6 5.5-.6 8 0l9.5-6.500C15-9 16-3 15.5 3 15 11.5 8 16 0 16S-15 11.5-15.5 3C-16-3-15-9-13.5-15.500Z" fill={singing ? c.light : c.fur} stroke={c.edge} strokeWidth="1.6" />
                <path d={singing ? "M-9 1q2.5-3 5 0M4 1q2.5-3 5 0" : "M-6-1.500v2.500M6-1.500v2.5"} stroke="#4B1528" strokeWidth={singing ? 1.9 : 3.2} />
                {singing ? <ellipse cy="8" rx="3.2" ry="4" fill="#8C1D40" /> : <path d="M-3.5 6q1.75 2 3.5 0 1.75 2 3.5 0" stroke="#4B1528" strokeWidth="1.5" />}
              </svg>
              <span aria-hidden className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full border border-pink-100 bg-white text-xs font-bold text-pink-800 pointer-coarse:hidden">
                {i + 1}
              </span>
            </button>
          );
        })}
        {stage === "before" ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2.5 rounded-[inherit] bg-white/88 p-5 text-center">
            <p className="font-script text-[32px] leading-tight text-pink-600">the choir is ready</p>
            <p className="max-w-[28ch] text-sm font-medium text-ink/80">it’s nicest with sound. without, watch who opens their mouth.</p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                className={LOUD}
                onClick={() => {
                  if (sound) void wake();
                  else toggleSound();
                  hushMusic(); // (or one wouldn’t hear the cats)
                  start();
                }}
              >
                <Icon name="sound" /> start with sound
              </button>
              {sound ? null : (
                <button type="button" className={QUIET} onClick={start}>
                  start quietly
                </button>
              )}
            </div>
          </div>
        ) : null}
        {stage === "paused" ? (
          <Ending round={false} title="a little rest" again="▶ go on" onAgain={() => setStage("listen")}>
            the cats will sing it again.
          </Ending>
        ) : null}
        {stage === "over" ? (
          <Ending title={record ? "your longest tune ✿" : "that was a nice one"} onAgain={start}>
            {right ? `you sang ${right} notes back` : "the first tune is the hardest"}
            {best && !record && best > right ? `. your best is ${best}` : ""}.
          </Ending>
        ) : null}
      </div>
      <Told>{stage === "listen" || stage === "sing" ? says : null}</Told>
    </Frame>
  );
}
