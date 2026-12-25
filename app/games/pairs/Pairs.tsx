"use client";

import { useEffect, useRef, useState } from "react";
import { deal, isDone, isFound, turn, type Table } from "@/lib/games/pairs";
import type { GamePhoto } from "@/lib/games/photos";
import { shuffled } from "@/lib/games/random";
import { keepBest, useBests } from "@/lib/games/scores";
import { play } from "@/lib/games/sound";
import { Drawn, DRAWN } from "../art";
import { Choice, Count, Ending, Frame, QUIET, Told, useKeys, useReady, wayOf } from "../Frame";
import { differentPhotos } from "./different";

type Picture = { name: string; src?: string; drawn?: number };
const SIZES = [
  [6, "6 pairs"],
  [8, "8 pairs"],
  [12, "12 pairs"],
] as const;
type Size = (typeof SIZES)[number][0];
/** Columns and rows, upright and sideways. */
const GRID: Record<Size, [number, number, number, number]> = { 6: [3, 4, 4, 3], 8: [4, 4, 4, 4], 12: [4, 6, 6, 4] };
const WITH = [
  ["photos", "with photos"],
  ["drawings", "with drawings"],
] as const;
type With = (typeof WITH)[number][0];

const drawings = (count: number): Picture[] => shuffled(DRAWN.map((name, i) => ({ name, drawn: i }))).slice(0, count);

export function Pairs(given: { photos: GamePhoto[] }) {
  const [photos] = useState(given.photos); // (others would come when the page is refreshed)
  const ready = useReady();
  const bests = useBests();
  const [size, setSize] = useState<Size>(8);
  const [what, setWhat] = useState<With>(photos.length ? "photos" : "drawings");
  const [round, setRound] = useState(0);
  const [table, setTable] = useState<Table | null>(null);
  const [pictures, setPictures] = useState<Picture[] | null>(null);
  const [record, setRecord] = useState(false);
  const board = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTable(deal(size));
    setPictures(null);
    setRecord(false);
    if (what === "drawings") {
      setPictures(drawings(size));
      return;
    }
    let wanted = true;
    differentPhotos(shuffled(photos), size, innerWidth < 640 ? 256 : 384).then((found) => {
      // Too few photos that differ: drawings for the rest.
      if (wanted) setPictures([...found.map((p, i) => ({ src: p.src, name: p.name || `photo ${i + 1}` })), ...drawings(size - found.length)]);
    });
    return () => {
      wanted = false;
    };
  }, [size, what, round, photos]);

  const done = table ? isDone(table) : false;
  const choose = (place: number) => {
    if (!table || !pictures) return;
    const next = turn(table, place);
    if (next === table) return;
    setTable(next);
    if (next.found.length > table.found.length) {
      play(isDone(next) ? "win" : "better", next.found.length % 6);
      if (isDone(next)) setRecord(keepBest(`pairs:${size}`, next.tries, "is better"));
    } else play("tap");
  };

  // Two that don't match turn back by themselves, or with the next card.
  useEffect(() => {
    if (table?.open.length !== 2) return;
    const t = setTimeout(() => setTable((now) => (now === table ? { ...now, open: [] } : now)), 1500);
    return () => clearTimeout(t);
  }, [table]);

  // The arrow keys walk from card to card.
  useKeys((key) => {
    const way = key.startsWith("Arrow") && wayOf(key);
    const cards = [...(board.current?.querySelectorAll("button") ?? [])];
    if (!way || !cards.length) return false;
    const at = cards.indexOf(document.activeElement as HTMLButtonElement);
    const columns = getComputedStyle(cards[0].parentElement!).gridTemplateColumns.split(" ").length;
    const to = at < 0 ? 0 : at + { left: -1, right: 1, up: -columns, down: columns }[way];
    if (cards[to] && !(at >= 0 && (way === "left" || way === "right") && Math.floor(to / columns) !== Math.floor(at / columns))) cards[to].focus();
    return true;
  });

  const [c, r, wideC, wideR] = GRID[size];
  const best = bests[`pairs:${size}`];
  const open = table?.open.map((i) => pictures?.[table.cards[i]]?.name) ?? [];

  return (
    <Frame
      slug="pairs"
      numbers={
        <>
          <Count label="turns">{table?.tries ?? 0}</Count>
          <Count label="found">
            {table?.found.length ?? 0} of {size}
          </Count>
          <Count label="best">{ready && best ? best : "–"}</Count>
        </>
      }
      buttons={
        <button type="button" className={QUIET} onClick={() => setRound((n) => n + 1)}>
          ↻ new game
        </button>
      }
      choices={
        <div className="flex flex-col gap-2">
          <Choice label="how many" options={SIZES} value={size} onChoose={setSize} />
          {photos.length ? <Choice label="which pictures" options={WITH} value={what} onChoose={setWhat} /> : null}
        </div>
      }
      help={<p>turn over two cards at a time. if they are the same, they stay. the photos come from this site’s album, different ones in every game.</p>}
      keys="with a keyboard: the arrow keys, and space to turn a card."
    >
      <div
        ref={board}
        data-board
        aria-busy={!pictures}
        className="game-board relative grid grid-cols-[repeat(var(--c),minmax(0,1fr))] gap-1.5 rounded-lg [--shape:calc(var(--c)/var(--r))] [--c:var(--c1)] [--r:var(--r1)] wide:[--c:var(--c2)] wide:[--r:var(--r2)] sm:gap-2.5"
        style={{ "--c1": c, "--r1": r, "--c2": wideC, "--r2": wideR } as React.CSSProperties}
      >
        {Array.from({ length: size * 2 }, (_, i) => {
          const picture = table && pictures?.[table.cards[i]];
          const found = !!table && isFound(table, i);
          const up = found || !!table?.open.includes(i);
          return (
            <button
              key={`${size}-${round}-${i}`}
              type="button"
              data-card={up ? "up" : "down"}
              onClick={() => choose(i)}
              aria-label={up && picture ? `card ${i + 1}: ${picture.name}${found ? ", found" : ""}` : `card ${i + 1}, face down`}
              className="group relative aspect-square touch-manipulation rounded-md [perspective:600px]"
            >
              <span className={`absolute inset-0 transition-transform duration-300 [transform-style:preserve-3d] motion-reduce:transition-none ${up ? "[transform:rotateY(180deg)]" : "group-hover:-translate-y-0.5"}`}>
                <span className={`absolute inset-0 flex items-center justify-center rounded-md border-[3px] border-white bg-[radial-gradient(circle_at_50%_40%,var(--color-pink-100),var(--color-pink-200))] text-[clamp(18px,5vw,32px)] text-white shadow-[0_2px_8px_rgba(153,53,86,0.18)] [backface-visibility:hidden] ${pictures ? "" : "animate-pulse motion-reduce:animate-none"}`}>
                  ✿
                </span>
                <span className={`absolute inset-0 overflow-hidden rounded-md border-[3px] bg-white shadow-[0_2px_8px_rgba(153,53,86,0.18)] [backface-visibility:hidden] [transform:rotateY(180deg)] ${found ? "border-amber-100" : "border-white"}`}>
                  {/* Only what is face up is in the page: peeking isn't fair. */}
                  {up && picture ? (
                    picture.src ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={picture.src} alt="" draggable={false} className="pointer-events-none h-full w-full object-cover" />
                    ) : (
                      <Drawn which={picture.drawn!} />
                    )
                  ) : null}
                </span>
              </span>
            </button>
          );
        })}
        {done && table ? (
          <Ending title="all together again ✿" onAgain={() => setRound((n) => n + 1)}>
            {table.tries} turns for {size} pairs{record ? ". your best so far" : best ? `. your best is ${best}` : ""}.
          </Ending>
        ) : null}
      </div>
      <Told>{open.length === 2 ? "not the same" : null}</Told>
    </Frame>
  );
}
