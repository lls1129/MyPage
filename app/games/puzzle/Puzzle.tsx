"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { optimizedSrc } from "@/lib/image-url";
import type { GamePhoto } from "@/lib/games/photos";
import { beside, isWhole, mixed, slide, whole, type Pieces } from "@/lib/games/puzzle";
import { keepBest, useBests } from "@/lib/games/scores";
import { play } from "@/lib/games/sound";
import type { Way } from "@/lib/games/moons";
import { Choice, Count, Frame, LOUD, Petals, QUIET, Told, useKeys, useReady, useSwipes, wayOf } from "../Frame";

const SIZES = [
  [3, "3 × 3"],
  [4, "4 × 4"],
] as const;
type Size = (typeof SIZES)[number][0];

/** For a site without photos: a moon over the hills. */
const SCENE: GamePhoto = {
  src:
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 320 320"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#26215C"/><stop offset=".6" stop-color="#7F77DD"/><stop offset="1" stop-color="#F4C0D1"/></linearGradient></defs><path fill="url(#a)" d="M0 0h320v320H0Z"/><circle cx="222" cy="92" r="46" fill="#FFF1D2"/><g fill="#EBD3A2"><circle cx="206" cy="80" r="9"/><circle cx="238" cy="104" r="12"/><circle cx="232" cy="68" r="5"/></g><g fill="#FFF3D9"><circle cx="40" cy="48" r="3"/><circle cx="96" cy="86" r="2"/><circle cx="128" cy="34" r="3"/><circle cx="62" cy="128" r="2"/><circle cx="292" cy="40" r="2"/><circle cx="150" cy="120" r="2"/></g><path fill="#7F77DD" d="M0 206c60-50 110-34 160 0s110 30 160-14v128H0Z"/><path fill="#534AB7" d="M0 254c50-34 120-40 190-6s90 14 130-4v76H0Z"/><path fill="#D4537E" d="M52 300v-46l34-26 34 26v46Z"/><path fill="#FAC775" d="M74 300v-28h22v28Z"/></svg>`
    ),
  name: "a moon over the hills",
  href: "",
};

export function Puzzle(given: { photos: GamePhoto[] }) {
  const [photos] = useState(given.photos); // (others would come when the page is refreshed)
  const ready = useReady();
  const bests = useBests();
  const [size, setSize] = useState<Size>(3);
  const [which, setWhich] = useState(0);
  const [failed, setFailed] = useState(0);
  const photo = photos.length && failed < photos.length ? photos[which % photos.length] : SCENE;
  const src = optimizedSrc(photo.src, 1080);
  const [loaded, setLoaded] = useState<{ src: string; ratio: number } | null>(null);
  const [pieces, setPieces] = useState<Pieces | null>(null);
  const [moves, setMoves] = useState(0);
  const [record, setRecord] = useState(false);
  const [peek, setPeek] = useState(false);
  const [numbers, setNumbers] = useState(false);

  useEffect(() => {
    setPieces(mixed(size));
    setMoves(0);
    setPeek(false);
  }, [size, which]);
  useEffect(() => {
    const img = new Image();
    let wanted = true;
    img.onload = () => wanted && setLoaded({ src, ratio: img.naturalWidth / img.naturalHeight || 1 });
    // A photo that doesn't come: the next one.
    img.onerror = () => {
      if (!wanted) return;
      setFailed((n) => n + 1);
      setWhich((n) => n + 1);
    };
    img.src = src;
    return () => {
      wanted = false;
    };
  }, [src]);

  const here = loaded?.src === src;
  const ratio = loaded?.ratio ?? 1;
  const done = !!pieces && moves > 0 && isWhole(pieces);
  const last = size * size - 1;

  const move = (place: number | null) => {
    if (!pieces || place === null || done || !here) return;
    const next = slide(pieces, size, place);
    if (!next) return;
    setPieces(next);
    setMoves(moves + 1);
    setPeek(false);
    if (isWhole(next)) {
      play("win");
      setRecord(keepBest(`puzzle:${size}`, moves + 1, "is better"));
    } else play("tap");
  };
  const go = (way: Way) => move(pieces && beside(pieces, size, way));
  useKeys((key) => {
    const way = wayOf(key);
    if (way && !done) go(way);
    return !!way;
  });
  const placeOf = (e: Element) => {
    const piece = e.closest("[data-piece]")?.getAttribute("data-piece");
    return piece && pieces ? pieces.indexOf(Number(piece)) : null;
  };
  // A finger on a piece pushes that one; elsewhere the one that can go that way.
  const swipes = useSwipes(
    (way, from) => {
      const place = placeOf(from);
      const next = place !== null && pieces ? slide(pieces, size, place) : null;
      if (next && pieces && place !== null) {
        const gap = pieces.indexOf(last);
        const towards: Way = Math.floor(place / size) === Math.floor(gap / size) ? (gap < place ? "left" : "right") : gap < place ? "up" : "down";
        if (towards === way) return move(place);
      }
      go(way);
    },
    (on) => move(placeOf(on))
  );

  const another = () => {
    setWhich((n) => n + 1);
    setFailed(0); // (perhaps there's a connection again)
    setMoves(0);
  };
  const best = bests[`puzzle:${size}`];
  const step = 100 / size;

  return (
    <Frame
      slug="puzzle"
      numbers={
        <>
          <Count label="moves">{moves}</Count>
          <Count label="best">{ready && best ? best : "–"}</Count>
        </>
      }
      buttons={
        <>
          <button type="button" className={QUIET} aria-pressed={peek} disabled={done} onClick={() => setPeek(!peek)}>
            {peek ? "✓ peek" : "peek"}
          </button>
          <button type="button" className={QUIET} onClick={another}>
            ↻ {photos.length > 1 ? "another photo" : "mix again"}
          </button>
        </>
      }
      choices={
        <div className="flex flex-wrap items-center gap-1.5">
          <Choice label="how many pieces" options={SIZES} value={size} onChoose={setSize} />
          <button
            type="button"
            aria-pressed={numbers}
            onClick={() => setNumbers(!numbers)}
            className={`rounded-pill border px-3 py-1 text-xs font-semibold transition-colors ${numbers ? "border-lavender-400 bg-lavender-100 text-lavender-800" : "border-lavender-100 bg-white text-lavender-800 hover:border-lavender-200"}`}
          >
            {numbers ? "✓ numbers" : "numbers"}
          </button>
        </div>
      }
      help={<p>tap a piece beside the gap and it slides over, or push a whole row at once. “peek” shows how it should look, and numbers help if the photo is a tricky one.</p>}
      keys="with a keyboard: the arrow keys push a piece into the gap."
    >
      <div {...swipes} data-board data-photo={photo.href} aria-busy={!here} className="game-board relative aspect-square touch-none select-none overflow-hidden rounded-lg border-[5px] border-white bg-pink-100 shadow-soft">
        {(pieces ?? whole(size)).map((_, piece) => {
          const at = (pieces ?? whole(size)).indexOf(piece);
          const gap = piece === last;
          return (
            <span
              key={`${size}-${which}-${piece}`}
              data-piece={gap ? undefined : piece}
              className={`absolute left-0 top-0 transition-[transform,opacity] duration-150 ease-out motion-reduce:transition-none ${gap ? (done ? "opacity-100 duration-700" : "opacity-0") : "cursor-pointer"}`}
              style={{ width: `${step}%`, height: `${step}%`, transform: `translate(${(at % size) * 100}%, ${Math.floor(at / size) * 100}%)` }}
            >
              <span
                className={`absolute transition-[inset,border-radius] duration-500 motion-reduce:transition-none ${done ? "inset-0 rounded-none" : "inset-px rounded-[7px] shadow-[0_1px_3px_rgba(75,21,40,0.35)]"} ${here ? "" : "animate-pulse bg-pink-200 motion-reduce:animate-none"}`}
                style={
                  here
                    ? {
                        // The middle square of the photo, a piece of it.
                        backgroundImage: `url("${src}")`,
                        backgroundSize: square(ratio, size),
                        backgroundPosition: piecePlace(ratio, size, piece),
                      }
                    : undefined
                }
              >
                {numbers && !done && !gap ? <span className="absolute left-1.5 top-1.5 flex h-6 min-w-6 items-center justify-center rounded-pill bg-white/85 px-1.5 text-xs font-semibold text-pink-800">{piece + 1}</span> : null}
              </span>
            </span>
          );
        })}
        {peek && here && !done ? (
          <button type="button" aria-label="back to the pieces" onClick={() => setPeek(false)} className="absolute inset-0 z-10 bg-cover bg-center" style={{ backgroundImage: `url("${src}")` }} />
        ) : null}
      </div>
      {/* The photo is the prize, so nothing lies on top of it. */}
      {done ? (
        <div data-ending className="pop-in mt-3 flex w-full max-w-[640px] flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div>
            <p role="status" className="font-script text-[28px] leading-tight text-pink-600">
              whole again ✿
            </p>
            <p className="text-sm text-ink/80">
              {moves} moves{record ? ", your best so far" : ""}
              {photo.name ? ` · ${photo.name}` : ""}
            </p>
            <Petals className="text-pink-600" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {photo.href ? (
              <Link href={photo.href} className={QUIET}>
                see the photo →
              </Link>
            ) : null}
            <button type="button" className={LOUD} onClick={another}>
              ↻ another one
            </button>
          </div>
        </div>
      ) : null}
      <Told>{done ? "" : moves ? `piece moved, ${pieces?.filter((p, i) => p === i && p !== last).length} of ${last} in place` : null}</Told>
    </Frame>
  );
}

/** How big the photo has to be so that its middle square covers the board. */
function square(ratio: number, size: number) {
  return ratio >= 1 ? `${size * 100 * ratio}% ${size * 100}%` : `${size * 100}% ${(size * 100) / ratio}%`;
}
/** Which part of it a piece shows. (In CSS, 100 % is where the far edges meet.) */
function piecePlace(ratio: number, size: number, piece: number) {
  const part = (n: number, long: number) => {
    const all = size * Math.max(1, long);
    const from = (all - size) / 2 + n;
    return `${(from / (all - 1)) * 100}%`;
  };
  return `${part(piece % size, ratio)} ${part(Math.floor(piece / size), 1 / ratio)}`;
}
