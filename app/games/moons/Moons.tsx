"use client";

import { useEffect, useRef, useState } from "react";
import { FULL, highest, isStuck, MOONS, push, readSky, SIDE, startSky, type Sky, type Way } from "@/lib/games/moons";
import { keepBest, useBests } from "@/lib/games/scores";
import { play } from "@/lib/games/sound";
import { MoonFace } from "../art";
import { Count, Ending, Frame, QUIET, Told, useKeys, useReady, useSwipes, wayOf } from "../Frame";

const KEPT = "mw_game_moons"; // a game goes on where it was left
const TINTS = ["#2A2561", "#352E78", "#423A92", "#5148A8", "#6357B8", "#7A5A9E", "#8D4F7C", "#4C62A8", "#6B5C94", "#80653F", "#4A2A55", "#7FB2DC"];

function readKept(): Sky | null {
  try {
    return readSky(JSON.parse(localStorage.getItem(KEPT) ?? "null"));
  } catch {
    return null;
  }
}

export function Moons() {
  const ready = useReady();
  const bests = useBests();
  const [sky, setSky] = useState<Sky | null>(null);
  const before = useRef<Sky | null>(null);
  const [undo, setUndo] = useState(false);
  const [party, setParty] = useState<number | null>(null);
  /** This game had its end before, and was undone since. */
  const [paid, setPaid] = useState(false);

  useEffect(() => {
    const kept = readKept();
    setSky(kept && !isStuck(kept) ? kept : startSky());
  }, []);
  useEffect(() => {
    if (!sky) return;
    try {
      localStorage.setItem(KEPT, JSON.stringify(sky));
    } catch {
      // Then it starts anew next time.
    }
  }, [sky]);

  const over = sky ? isStuck(sky) : false;
  const top = sky ? highest(sky) : 0;
  const known = Math.max(top, bests["moons:level"] ?? 0);

  const go = (way: Way) => {
    if (!sky || over) return;
    const next = push(sky, way);
    if (!next) return;
    before.current = sky;
    setUndo(true);
    setSky(next);
    const grown = Math.max(0, ...next.moons.filter((m) => m.now === "grown").map((m) => m.level));
    play(grown ? "good" : "tap", grown - 1);
    keepBest("moons", next.score);
    // The first time one gets this far there is something to celebrate.
    const reached = highest(next);
    if (keepBest("moons:level", reached) && reached >= FULL) {
      setParty(reached);
      play("win");
    } else if (party) setParty(null);
  };
  const again = () => {
    before.current = null;
    setUndo(false);
    setParty(null);
    setPaid(false);
    setSky(startSky());
  };
  const back = () => {
    if (!before.current) return;
    if (over) setPaid(true);
    setSky({ ...before.current, moons: before.current.moons.filter((m) => m.now !== "gone").map(({ id, level, at }) => ({ id, level, at })) });
    before.current = null;
    setUndo(false);
    setParty(null);
  };

  useKeys((key) => {
    const way = wayOf(key);
    if (way) go(way);
    return !!way;
  });
  const swipes = useSwipes((way) => go(way));

  return (
    <Frame
      slug="moons"
      numbers={
        <>
          <Count label="points">{sky?.score ?? 0}</Count>
          <Count label="best">{ready ? Math.max(bests.moons ?? 0, sky?.score ?? 0) : "–"}</Count>
        </>
      }
      buttons={
        <>
          <button type="button" className={QUIET} disabled={!undo} onClick={back}>
            ↶ undo
          </button>
          <button type="button" className={QUIET} onClick={again}>
            ↻ new game
          </button>
        </>
      }
      choices={
        <ol aria-label="the twelve moons" className="grid grid-cols-6 gap-1.5 rounded-md bg-skynavy-700 p-2.5 theme-keep">
          {MOONS.map((m, i) => (
            <li key={m.name} title={i < known ? m.name : "not yet"} className={`aspect-square ${i < known ? "" : "opacity-20 brightness-0 invert"}`}>
              <span className="sr-only">{i < known ? m.name : "not yet"}</span>
              <MoonFace level={i + 1} />
            </li>
          ))}
        </ol>
      }
      help={<p>swipe, and all moons drift that way. two equal ones that meet become the next: crescent, half moon, full moon and seven rarer ones. your game waits here until you come back.</p>}
      keys="with a keyboard: the arrow keys."
    >
      <div {...swipes} data-board className="game-board night theme-keep relative aspect-square touch-none select-none rounded-lg border border-skynavy-500 bg-[radial-gradient(circle_at_50%_20%,#2B2468,#12102F)] p-2 sm:p-2.5">
        <div className="relative h-full w-full">
          {Array.from({ length: SIDE * SIDE }, (_, i) => (
            <span key={i} aria-hidden className="absolute h-1/4 w-1/4 p-1 sm:p-1.5" style={{ left: `${(i % SIDE) * 25}%`, top: `${Math.floor(i / SIDE) * 25}%` }}>
              <span className="block h-full w-full rounded-md bg-cream/6" />
            </span>
          ))}
          {sky?.moons
            .toSorted((a, b) => a.id - b.id) // (moved in the page they would jump)
            .map((m) => (
              <span
                key={m.id}
                data-moon={m.now === "gone" ? undefined : m.level}
                data-at={m.at}
                aria-hidden
                className={`absolute left-0 top-0 h-1/4 w-1/4 p-1 transition-[transform,opacity] duration-[130ms] ease-out motion-reduce:transition-none sm:p-1.5 ${m.now === "gone" ? "opacity-0 delay-75" : "z-10"}`}
                style={{ transform: `translate(${(m.at % SIDE) * 100}%, ${Math.floor(m.at / SIDE) * 100}%)` }}
              >
                <span
                  key={`${m.level}-${m.now === "new"}`}
                  className={`block h-full w-full rounded-md p-[7%] ${m.now === "new" ? "pop-in" : m.now === "grown" ? "grow-in" : ""}`}
                  style={{ background: TINTS[m.level - 1], boxShadow: m.level >= FULL ? "0 0 18px rgb(255 225 160 / .28)" : undefined }}
                >
                  <MoonFace level={m.level} />
                </span>
              </span>
            ))}
        </div>
        {party && !over ? (
          <p key={party} className="pop-in pointer-events-none absolute inset-x-0 -top-3 z-20 mx-auto w-fit rounded-pill bg-amber-100 px-4 py-1.5 text-sm font-semibold text-amber-900 shadow-soft">
            ✦ {MOONS[party - 1].name}! ✦
          </p>
        ) : null}
        {over && sky ? (
          <Ending round={!paid} night title="no more room in the sky" onAgain={again}>
            you came as far as the {MOONS[top - 1].name}, with {sky.score} points{sky.score >= (bests.moons ?? 0) ? ". your best so far ✿" : "."}
          </Ending>
        ) : null}
      </div>
      <Told>
        {sky
          ? Array.from({ length: SIDE }, (_, r) => Array.from({ length: SIDE }, (_, c) => sky.moons.find((m) => m.now !== "gone" && m.at === r * SIDE + c)).map((m) => (m ? MOONS[m.level - 1].name : "empty")).join(", ")).join("; ")
          : null}
      </Told>
    </Frame>
  );
}
