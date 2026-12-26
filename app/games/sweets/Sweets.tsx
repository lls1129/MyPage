"use client";

import { useEffect, useRef, useState } from "react";
import { keepBest, useBests } from "@/lib/games/scores";
import { play } from "@/lib/games/sound";
import type { Way } from "@/lib/games/moons";
import { areNeighbours, bite, COLUMNS, freshPlate, GOALS, hint, ROWS, runs, starsFor, stirred, swapped, TURNS, type Plate } from "@/lib/games/sweets";
import { SweetPicture, SWEETS } from "../art";
import { Count, Ending, Frame, QUIET, Stars, Told, toTheBoard, useCalm, useKeys, useReady, useSwipes, wayOf } from "../Frame";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** The neighbour on that side, if there is one. */
const towards = (place: number, way: Way) => {
  const to = place + { left: -1, right: 1, up: -COLUMNS, down: COLUMNS }[way];
  return to >= 0 && to < COLUMNS * ROWS && areNeighbours(place, to) ? to : null;
};

export function Sweets() {
  const ready = useReady();
  const calm = useCalm();
  const bests = useBests();
  const [plate, setPlate] = useState<Plate | null>(null);
  const [points, setPoints] = useState(0);
  const [left, setLeft] = useState(TURNS);
  const [eaten, setEaten] = useState<Set<number>>(new Set());
  /** The ones that came just now, and from how far above. */
  const [fresh, setFresh] = useState<Map<number, number>>(new Map());
  const [busy, setBusy] = useState(false);
  const [held, setHeld] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [tip, setTip] = useState<number[]>([]);
  const [said, setSaid] = useState("");
  const [record, setRecord] = useState(false);
  /** Which game this is: what is still falling from the last one doesn't count. */
  const game = useRef(0);

  const start = () => {
    game.current++;
    const first = freshPlate();
    setPlate(first);
    setFresh(new Map(first.map((s) => [s.id, ROWS])));
    setPoints(0);
    setLeft(TURNS);
    setEaten(new Set());
    setBusy(false);
    setHeld(null);
    setTip([]);
    setSaid("");
    setRecord(false);
  };
  useEffect(() => {
    start();
    return () => {
      game.current++;
    };
  }, []);

  const over = left === 0 && !busy;

  const swap = async (a: number, b: number) => {
    if (!plate || busy || over) return;
    const mine = game.current;
    const [slow, quick] = calm ? [160, 60] : [330, 190];
    setHeld(null);
    setTip([]);
    setBusy(true);
    let now = swapped(plate, a, b);
    setPlate(now);
    setFresh(new Map());
    await wait(quick);
    if (game.current !== mine) return;
    if (!runs(now).length) {
      play("oh");
      setPlate(plate);
      setSaid("that doesn’t make three");
      await wait(quick);
      if (game.current === mine) setBusy(false);
      return;
    }
    const turnsLeft = left - 1;
    setLeft(turnsLeft);
    let sum = points;
    for (let turn = 1; ; turn++) {
      const b1 = bite(now, turn, turn === 1 ? [a, b] : []);
      if (!b1) break;
      sum += b1.points;
      setEaten(b1.eaten);
      setPoints(sum);
      setSaid(turn > 2 ? `and again, and again! + ${b1.points}` : turn > 1 ? `and again! + ${b1.points}` : `+ ${b1.points}`);
      play(turn > 1 || b1.eaten.size > 3 ? "better" : "good", Math.min(6, turn + (b1.eaten.size > 3 ? 1 : 0)));
      await wait(quick);
      if (game.current !== mine) return;
      const before = new Set(now.map((s) => s.id));
      now = b1.plate;
      setEaten(new Set());
      setFresh(new Map(now.filter((s) => !before.has(s.id)).map((s) => [s.id, s.sparkling ? 0 : (b1.fell.get(s.id) ?? 0)])));
      setPlate(now);
      await wait(slow);
      if (game.current !== mine) return;
    }
    if (turnsLeft === 0) {
      setRecord(keepBest("sweets", sum));
      play(starsFor(sum) ? "win" : "oh");
    } else if (!hint(now)) {
      setSaid("nothing goes any more, so the plate is stirred");
      setFresh(new Map());
      setPlate(stirred(now));
      await wait(slow);
      if (game.current !== mine) return;
    }
    setBusy(false);
  };

  // Whoever thinks for long gets a little sign.
  useEffect(() => {
    if (!plate || busy || over) return;
    const t = setTimeout(() => setTip(hint(plate) ?? []), 9000);
    return () => clearTimeout(t);
  }, [plate, busy, over, held]);

  const tap = (place: number) => {
    if (busy || over) return;
    if (held !== null && areNeighbours(held, place)) void swap(held, place);
    else {
      setHeld(held === place ? null : place);
      if (held !== place) play("tap");
    }
  };
  const placeOf = (e: Element) => {
    const id = e.closest("[data-sweet]")?.getAttribute("data-sweet");
    return id && plate ? plate.findIndex((s) => s.id === Number(id)) : -1;
  };
  const swipes = useSwipes(
    (way, from) => {
      const place = placeOf(from);
      const to = place < 0 ? null : towards(place, way);
      setCursor(null);
      if (to !== null) void swap(place, to);
    },
    (on) => {
      const place = placeOf(on);
      setCursor(null);
      if (place >= 0) tap(place);
    },
    14
  );
  useKeys((key, e) => {
    const way = wayOf(key);
    if (over || !plate) return false;
    if (way) {
      toTheBoard();
      const at = cursor ?? Math.floor((COLUMNS * ROWS) / 2);
      const to = cursor === null ? at : towards(at, way);
      if (to === null) return true;
      if (held !== null && held === cursor) void swap(held, to);
      setCursor(to);
      return true;
    }
    if ((key === " " || key === "Enter") && cursor !== null && !(e.target as Element).closest?.("button, a")) {
      tap(cursor);
      return true;
    }
    return false;
  });

  const stars = starsFor(points);
  const goal = GOALS[Math.min(stars, GOALS.length - 1)];
  const best = bests.sweets;

  return (
    <Frame
      slug="sweets"
      numbers={
        <>
          <Count label="points">{points}</Count>
          <Count label="turns">{left}</Count>
          <Count label="best">{ready && best ? best : "–"}</Count>
        </>
      }
      buttons={
        <>
          <button type="button" className={QUIET} disabled={busy || over || !plate} onClick={() => plate && setTip(hint(plate) ?? [])}>
            hint
          </button>
          <button type="button" className={QUIET} onClick={start}>
            ↻ new game
          </button>
        </>
      }
      choices={
        <div>
          <div className="relative h-2.5 rounded-pill bg-pink-100" role="img" aria-label={`${stars} of 3 stars`}>
            <span className="absolute inset-y-0 left-0 rounded-pill bg-amber-400 transition-[width] duration-300" style={{ width: `${Math.min(100, (points / GOALS[2]) * 100)}%` }} />
            {GOALS.map((g, i) => (
              <span key={g} aria-hidden className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-lg leading-none ${i < stars ? "text-amber-600" : "text-pink-200"} ${i === 2 ? "-ml-2" : ""}`} style={{ left: `${(g / GOALS[2]) * 100}%` }}>
                {i < stars ? "★" : "☆"}
              </span>
            ))}
          </div>
          <p className="mt-2.5 min-h-5 text-xs font-semibold text-pink-800">{over ? null : said || (stars < 3 ? `the next star is at ${goal}` : "three stars ✿")}</p>
        </div>
      }
      help={<p>swap two neighbors so that three or more of the same are in a row. four in a row, or two rows that cross, leave a sparkling one: with it goes its whole row and column. {TURNS} turns, as many points as you like.</p>}
      keys="with a keyboard: arrow keys to walk, space to pick one up, then an arrow key to swap it."
    >
      <div {...swipes} data-board data-busy={busy || undefined} className="game-board relative aspect-square touch-none select-none rounded-lg border-2 border-pink-100 bg-white p-1.5 shadow-soft">
        <div className="relative h-full w-full overflow-hidden rounded-md">
          {Array.from({ length: COLUMNS * ROWS }, (_, i) =>
            (i + Math.floor(i / COLUMNS)) % 2 ? null : <span key={i} aria-hidden className="absolute h-[14.2857%] w-[14.2857%] rounded-md bg-pink-50" style={{ left: `${(i % COLUMNS) * (100 / COLUMNS)}%`, top: `${Math.floor(i / COLUMNS) * (100 / ROWS)}%` }} />
          )}
          {plate
            ?.map((s, place) => ({ ...s, place }))
            .toSorted((a, b) => a.id - b.id)
            .map((s) => {
              const isHeld = held === s.place;
              const from = fresh.get(s.id);
              return (
                <span
                  key={s.id}
                  data-sweet={s.id}
                  data-kind={s.kind}
                  data-place={s.place}
                  className={`absolute left-0 top-0 h-[14.2857%] w-[14.2857%] cursor-pointer transition-transform ease-[cubic-bezier(0.3,0.7,0.4,1.1)] motion-reduce:transition-none ${fresh.size ? "duration-300" : "duration-200"} ${isHeld ? "z-10" : ""}`}
                  style={{ transform: `translate(${(s.place % COLUMNS) * 100}%, ${Math.floor(s.place / COLUMNS) * 100}%)`, ["--fell" as string]: from ?? 0 }}
                >
                  {/* What came from above falls in; the others slide by themselves. */}
                  <span className={`block h-full w-full p-[7%] ${from === undefined ? "" : from ? "drop-in" : "pop-in"}`}>
                    <span
                      className={`block h-full w-full rounded-md transition-[scale,opacity,background-color] duration-150 ${eaten.has(s.id) ? "scale-0 opacity-0" : isHeld ? "scale-110 bg-lavender-100" : ""} ${tip.includes(s.place) ? "wiggle" : ""} ${cursor === s.place ? "outline-2 outline-offset-1 outline-lavender-400" : ""}`}
                    >
                      <SweetPicture kind={s.kind} sparkling={s.sparkling} />
                    </span>
                  </span>
                </span>
              );
            })}
        </div>
        {over ? (
          <Ending title={["nibbled a little", "a sweet start", "delicious", "the whole shop!"][stars]} onAgain={start}>
            <Stars got={stars} of={3} />
            {points} points{record ? ". your best so far" : best ? `. your best is ${best}` : ""}.
          </Ending>
        ) : null}
      </div>
      <Told>
        {cursor !== null && plate ? `${SWEETS[plate[cursor].kind]}${plate[cursor].sparkling ? ", sparkling" : ""}, row ${Math.floor(cursor / COLUMNS) + 1}, column ${(cursor % COLUMNS) + 1}${held === cursor ? ", picked up" : ""}` : said}
      </Told>
    </Frame>
  );
}
