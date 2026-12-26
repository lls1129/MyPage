"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { caught, feed, lamp, moodOf, NEEDS, present, stageOf, STAGES, stroke, wash, daysOld, type Mood, type Pet, type Present } from "@/lib/pet/pet";
import { act } from "@/lib/pet/keep";
import { play } from "@/lib/games/sound";
import type { Food } from "@/lib/pet/things";
import { Icon } from "../../components/Icon";
import { Count, QUIET, ROUND, SoundButtons, useCalm } from "../../games/Frame";
import { Creature, type Face } from "./Creature";
import { Ball, Blanket, FindPicture, findName, Foam, Hanging, lightAt, Room, Smudges, Tub } from "./room";
import { MEALS } from "./things-drawn";
import { Book } from "./Book";
import { Kitchen, Shop } from "./Shop";

type Mode = "food" | "bath" | "play" | "things" | "book";
type Spot = { key: number; x: number; y: number };

/** The room, in units of its drawing. */
const [WIDE, HIGH, FLOOR] = [400, 340, 300];
const STEP = 1.12;
const between = (a: number, b: number) => a + Math.random() * (b - a);
let counter = 0;

const MOODS: Record<Mood, string> = {
  asleep: "is fast asleep.",
  hungry: "has an empty tummy.",
  tired: "can hardly keep its eyes open.",
  grubby: "could do with a bath.",
  bored: "would like to play.",
  glad: "couldn’t be happier.",
  fine: "is doing well.",
};
const FACES: Record<Mood, Face> = { asleep: "asleep", hungry: "sad", tired: "sad", grubby: "sad", bored: "sad", glad: "happy", fine: "open" };

export function Home({ pet }: { pet: Pet }) {
  const calm = useCalm();
  const [mode, setMode] = useState<Mode>("food");
  const [x, setX] = useState(200);
  const [hops, setHops] = useState(false);
  const [says, setSays] = useState<{ text: string; face?: Face } | null>(null);
  const [gift, setGift] = useState<Present | null>(null);
  const [meal, setMeal] = useState<{ key: number; id: Food } | null>(null);
  const [hearts, setHearts] = useState<Spot[]>([]);
  const [foam, setFoam] = useState<(Spot & { r: number })[]>([]);
  const [ball, setBall] = useState<{ x: number; y: number } | null>(null);
  const [hour, setHour] = useState(() => new Date().getHours());
  const board = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const quiet = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Somebody's finger or mouse is in the room: then it stays where it is. */
  const near = useRef(false);
  const rubbed = useRef<{ x: number; y: number; way: number } | null>(null);

  const mood = moodOf(pet);
  const stage = stageOf(pet);
  const asleep = pet.asleep;
  const bathing = mode === "bath" && !asleep;
  const at = bathing ? 200 : x;

  const later = (what: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      what();
    }, ms);
    timers.current.add(t);
  };
  useEffect(() => {
    const all = timers.current;
    return () => {
      all.forEach(clearTimeout);
      clearTimeout(quiet.current);
    };
  }, []);
  const say = (text: string, face?: Face, ms = 2200) => {
    clearTimeout(quiet.current);
    setSays({ text, face });
    quiet.current = setTimeout(() => setSays(null), ms);
  };
  /** Does it, and tells when it has grown by that. */
  const care = <T extends { pet: Pet }>(what: (pet: Pet, now: number) => T): T | null => {
    const done = act(what);
    if (done && stageOf(done.pet) > stage)
      later(() => {
        say("look, i’ve grown!", "love", 4000);
        play("win");
      }, 1300);
    return done;
  };

  // Its life goes on: now, every now and then, and when one comes back.
  useEffect(() => {
    const live = () => {
      if (document.hidden) return;
      setHour(new Date().getHours());
      const got = act(present)?.present;
      if (got) setGift(got);
    };
    live();
    const t = setInterval(live, 20_000);
    document.addEventListener("visibilitychange", live);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", live);
    };
  }, []);

  const go = (to: number) => {
    setX(to);
    setHops(true);
    later(() => setHops(false), 700);
  };
  // It walks about a little when nobody wants anything from it.
  const free = !asleep && !calm && (mode === "food" || mode === "things" || mode === "book");
  useEffect(() => {
    if (!free) return;
    const all = timers.current;
    const t = setInterval(() => {
      if (near.current || document.hidden || Math.random() < 0.5) return;
      setX(between(130, 270));
      setHops(true);
      const stop = setTimeout(() => setHops(false), 700);
      all.add(stop);
    }, 4500);
    return () => clearInterval(t);
  }, [free]);

  const heartsAt = (px: number, py: number, n = 1) => setHearts((all) => [...all.slice(-7), ...Array.from({ length: n }, () => ({ key: counter++, x: px + between(-14, 14), y: py + between(-10, 10) }))]);
  const hush = () => say("z z z …");

  const eat = (id: Food) => {
    const done = care((p, now) => feed(p, id, now));
    if (!done) return;
    if (done.why === "asleep") return hush();
    if (done.why === "full") return say("not one more bite!");
    if (done.why === "petals") return say("we can’t afford that yet.");
    setMeal({ key: counter++, id });
    say("nom nom", "eating", 1500);
    play("good", 1);
    later(() => {
      if (done.favourite) {
        say("my very favorite!", "love", 2600);
        heartsAt(at, FLOOR - 150, 4);
        play("better", 3);
      } else say("yum!", "happy", 1500);
    }, 1450);
  };

  const pat = (px = at, py = FLOOR - 140) => {
    if (asleep) return hush();
    care((p, now) => ({ pet: stroke(p, now) }));
    heartsAt(px, py);
    say("♥", "love", 1300);
    play("tap");
  };

  const scrub = (much: number, px: number, py: number) => {
    const before = pet.fresh;
    const done = care((p, now) => wash(p, much, now));
    if (!done || done.why === "asleep") return;
    // (Whoever goes on rubbing should still see that it has just become clean.)
    if (done.why === "clean") return says ? undefined : say("i’m clean already!", "happy");
    setFoam((all) => [...all.slice(-25), { key: counter++, x: px, y: py, r: between(6, 13) }]);
    if (done.all) {
      say(done.petals ? "squeaky clean! 3 ✿ for you." : "squeaky clean!", "love", 3000);
      play("win");
      later(() => setFoam([]), 1200);
    } else if (Math.floor(before / 20) !== Math.floor(done.pet.fresh / 20)) play("tap");
  };

  const throwIt = (px: number, py: number) => {
    if (asleep) return hush();
    if (ball) return;
    if (pet.energy <= 14) return say("i’m too tired to play.", "sad");
    setBall({ x: px, y: py });
    later(() => go(Math.min(290, Math.max(110, px))), 180);
    later(() => {
      const done = care(caught);
      setBall(null);
      if (!done || done.why) return;
      play(done.all ? "win" : "good", Math.floor(done.pet.fun / 20));
      say(done.petals ? "that was fun! 3 ✿ for you." : done.all ? "that was fun!" : ["got it!", "again!", "wheee!"][counter++ % 3], done.all ? "love" : "happy", done.all ? 3000 : 1200);
    }, 950);
  };

  /** Where on the drawing something was touched. */
  const spot = (e: { clientX: number; clientY: number }) => {
    const r = board.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * WIDE, y: ((e.clientY - r.top) / r.height) * HIGH };
  };
  /** A finger or a mouse that rubs: `each` time it went a bit further. */
  const rubs = (each: (x: number, y: number) => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      // (Two fingers are far apart: that would count as a lot of rubbing.)
      if (e.button || !e.isPrimary) return;
      rubbed.current = { ...spot(e), way: 0 };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const r = rubbed.current;
      if (!r || !e.isPrimary) return;
      const now = spot(e);
      const way = r.way + Math.hypot(now.x - r.x, now.y - r.y);
      rubbed.current = { ...now, way: way % 26 };
      if (way >= 26) each(now.x, now.y);
    },
    onPointerUp: (e: React.PointerEvent) => void (e.isPrimary && (rubbed.current = null)),
    onPointerCancel: (e: React.PointerEvent) => void (e.isPrimary && (rubbed.current = null)),
  });

  const turn = () => {
    const done = care((p) => ({ pet: lamp(p) }));
    if (!done) return;
    setSays(null);
    if (!done.pet.asleep) say(done.pet.energy < 40 ? "already? *yawn*" : "good morning!", done.pet.energy < 40 ? "sad" : "happy");
    play("tap");
  };
  const choose = (next: Mode) => {
    setMode(next);
    setFoam([]);
    setBall(null);
    if (asleep && (next === "bath" || next === "play")) hush();
    else if (next === "bath") say("splash!", "happy", 1500);
    else if (next === "play") say("throw it, throw it!", "happy", 1800);
  };

  const face = asleep ? "asleep" : (says?.face ?? (bathing || mode === "play" ? "happy" : FACES[mood]));
  const percent = (v: number, of: number) => `${(v / of) * 100}%`;
  const over = "absolute cursor-pointer touch-none select-none rounded-lg outline-none focus-visible:outline-3 focus-visible:outline-lavender-400";

  return (
    <section data-game="pet" className="grid grid-cols-1 gap-x-10 gap-y-3 wide:grid-cols-[minmax(0,1fr)_minmax(260px,350px)] wide:grid-rows-[auto_auto_1fr] wide:gap-y-4">
      <header className="flex items-center gap-2.5 wide:col-start-2">
        <Link href="/pets" aria-label="all pets" className={ROUND}>
          ←
        </Link>
        <h1 className="min-w-0 flex-1 truncate font-script text-[32px] leading-tight text-pink-600 wide:text-[38px]">{pet.name}</h1>
        <SoundButtons />
      </header>
      <div className="wide:col-start-2">
        <div className="flex items-end justify-between gap-3">
          <p data-mood={mood} className="text-sm font-medium text-ink/80">
            {pet.name} {MOODS[mood]}
          </p>
          <Count label="petals">✿ {pet.petals}</Count>
        </div>
        <dl className="mt-2.5 grid grid-cols-4 gap-2.5">
          {NEEDS.map((n) => {
            const v = Math.round(pet[n.id]);
            return (
              <div key={n.id}>
                <dt className="label text-[10px] text-lavender-600">{n.name}</dt>
                <dd data-need={n.id} role="meter" aria-label={n.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} className="mt-1 h-2.5 overflow-hidden rounded-pill border border-pink-100 bg-white">
                  <span className={`block h-full rounded-pill transition-[width] duration-500 ${v < 34 ? "bg-pink-400" : "bg-lavender-400"}`} style={{ width: `${v}%` }} />
                </dd>
              </div>
            );
          })}
        </dl>
      </div>

      <div className="flex flex-col items-center wide:col-start-1 wide:row-span-3 wide:row-start-1">
        <div
          ref={board}
          data-board
          onPointerEnter={() => (near.current = true)}
          onPointerLeave={() => (near.current = false)}
          className="game-board relative overflow-hidden rounded-lg border-2 border-pink-100 shadow-soft"
          style={{ "--shape": WIDE / HIGH, "--above": "404px", "--above-wide": "176px" } as React.CSSProperties}
        >
          <svg viewBox={`0 0 ${WIDE} ${HIGH}`} role="img" aria-label={`${pet.name}, ${asleep ? "asleep" : "awake"}`} className="block h-auto w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <Room light={lightAt(hour)} has={pet.has} found={pet.found} />
            <g className="pet-walks" style={{ transform: `translate(${at}px, ${bathing ? FLOOR - 14 : FLOOR}px) scale(${STEP})` }}>
              <ellipse rx={38 * (0.7 + stage * 0.15)} ry="7" fill="#7A4A33" fillOpacity=".18" />
              <g className={hops ? "pet-hops" : "pet-breathes"}>
                <Creature looks={pet} stage={stage} face={face} />
                {pet.fresh < 34 && !bathing ? (
                  <g transform={`scale(${[0.78, 0.9, 1][stage]}) translate(0 ${[13, 6, 0][stage]})`}>
                    <Smudges />
                  </g>
                ) : null}
              </g>
              {asleep ? <Blanket /> : null}
              {bathing ? (
                <g transform="translate(0 13)">
                  <Tub />
                </g>
              ) : null}
            </g>
            {foam.map((f) => (
              <g key={f.key} transform={`translate(${f.x} ${f.y})`}>
                <g className="pop-in">
                  <Foam r={f.r} />
                </g>
              </g>
            ))}
            {meal ? (
              <g key={meal.key} transform={`translate(${at} ${FLOOR - [44, 55, 64][stage]})`}>
                <g className="pet-meal">{MEALS[meal.id]}</g>
              </g>
            ) : null}
            {mode === "play" && !asleep ? (
              <g className="pet-ball" style={{ transform: ball ? `translate(${ball.x}px, ${ball.y}px) rotate(360deg)` : "translate(44px, 312px)" }}>
                <Ball />
              </g>
            ) : null}
            {asleep ? <rect width={WIDE} height={HIGH} fill="#1B1840" fillOpacity=".52" /> : null}
            <Hanging id={pet.has.hang} />
            {hearts.map((h) => (
              <g key={h.key} transform={`translate(${h.x} ${h.y})`}>
                <path d="M0 11C-15-1-10.5-11-4.5-11-1.5-11 0-8 0-6.5 0-8 1.5-11 4.5-11 10.5-11 15-1 0 11Z" className="floats" fill="#E9577F" stroke="#fff" strokeWidth="1.6" />
              </g>
            ))}
          </svg>
          {mode === "play" ? (
            <button
              type="button"
              aria-label="throw the ball"
              className={`${over} inset-1`}
              onClick={(e) => {
                const p = e.detail ? spot(e) : { x: between(60, 340), y: between(130, 290) };
                throwIt(p.x, p.y);
              }}
            />
          ) : bathing ? (
            <button
              type="button"
              aria-label={`wash ${pet.name}`}
              className={over}
              style={{ left: percent(116, WIDE), width: percent(168, WIDE), top: percent(110, HIGH), height: percent(200, HIGH) }}
              {...rubs((px, py) => scrub(4, px, py))}
              onClick={(e) => {
                const p = e.detail ? spot(e) : { x: between(150, 250), y: between(150, 260) };
                scrub(e.detail ? 4 : 15, p.x, p.y);
              }}
            />
          ) : (
            <button
              type="button"
              aria-label={`stroke ${pet.name}`}
              className={`${over} pet-walks`}
              style={{ left: percent(at - 58, WIDE), width: percent(116, WIDE), top: percent(FLOOR - 40 - 40 * (stage + 1), HIGH), height: percent(46 + 40 * (stage + 1), HIGH) }}
              {...rubs(pat)}
              onClick={(e) => (e.detail ? pat(spot(e).x, spot(e).y) : pat())}
            />
          )}
          <p role="status" className="pointer-events-none absolute -translate-x-1/2 text-center" style={{ left: percent(at, WIDE), bottom: percent(HIGH - FLOOR + 14 + [122, 142, 158][stage], HIGH) }}>
            {says ? <span className="pop-in inline-block whitespace-nowrap rounded-pill border border-[#F4C0D1] bg-white px-3 py-1 text-[13px] font-semibold text-[#72243E] shadow-soft">{says.text}</span> : null}
          </p>
          {gift ? (
            <div data-gift className="pop-in absolute inset-x-3 top-3 z-10 flex items-center gap-3 rounded-lg border border-pink-100 bg-white p-3 shadow-soft">
              {gift.find ? <FindPicture id={gift.find} /> : <span className="text-2xl text-pink-400">✿</span>}
              <p className="min-w-0 flex-1 text-[13px] font-medium leading-snug text-ink">
                {gift.find ? `${pet.name} went for a walk and found ${findName(gift.find)}. ` : `${pet.name} is glad to see you. `}
                <span className="whitespace-nowrap">and here are {gift.petals} ✿ for today.</span>
              </p>
              <button type="button" className={QUIET} onClick={() => setGift(null)}>
                aww
              </button>
            </div>
          ) : null}
        </div>
        <div role="group" aria-label={`what to do with ${pet.name}`} className="mt-3 grid w-full max-w-[560px] grid-cols-6 gap-1.5 sm:gap-2">
          <Do sign="bowl" name="food" on={mode === "food"} onClick={() => choose("food")} />
          <Do sign="drop" name="bath" on={mode === "bath"} onClick={() => choose("bath")} />
          <Do sign="ball" name="play" on={mode === "play"} onClick={() => choose("play")} />
          <Do sign={asleep ? "sun" : "moon"} name={asleep ? "wake" : "sleep"} onClick={turn} />
          <Do sign="bow" name="things" on={mode === "things"} onClick={() => choose("things")} />
          <Do sign="book" name="diary" on={mode === "book"} onClick={() => choose("book")} />
        </div>
      </div>

      <div className="flex flex-col gap-4 wide:col-start-2">
        {mode === "food" ? (
          <Kitchen pet={pet} onFeed={eat} />
        ) : mode === "bath" ? (
          <Tip>rub {pet.name} with a finger or the mouse until it’s clean all over. with the keyboard: tab to the tub, then press enter.</Tip>
        ) : mode === "play" ? (
          <Tip>touch any spot in the room: that’s where the ball flies. playing makes {pet.name} happy, and a little tired.</Tip>
        ) : mode === "things" ? (
          <Shop pet={pet} onSay={say} />
        ) : (
          <Book pet={pet} />
        )}
        <p className="max-w-prose text-[13px] leading-relaxed text-ink/75">
          {pet.name} is {stage === 2 ? "all grown up" : `still ${STAGES[stage].name}`}, and has been here for {daysOld(pet, pet.at) === 1 ? "one day" : `${daysOld(pet, pet.at)} days`}. there’s a present for every day you visit, and 3 ✿ for each round of{" "}
          <Link href="/games" className="font-semibold text-pink-600 underline decoration-pink-200 underline-offset-2 hover:text-pink-800">
            a game
          </Link>
          , ten times a day.
        </p>
      </div>
    </section>
  );
}

const Tip = ({ children }: { children: React.ReactNode }) => <p className="rounded-lg border border-pink-100 bg-white p-4 text-sm text-ink/85">{children}</p>;

const LINES = {
  drop: "M12 3.5c3.5 4.3 5.5 7.2 5.5 10a5.5 5.5 0 0 1-11 0c0-2.8 2-5.7 5.5-10ZM9.5 14.5a2.7 2.7 0 0 0 2.2 2.3",
  ball: "M12 4a8 8 0 1 0 .01 0ZM4.5 10.5c5 3 10 3 15 0M6 17.5c4-2.5 8-2.5 12 0",
  bow: "M10.3 10.5C7 6.5 3.5 6.5 3.5 9.5s2.5 6.5 6.8 4M13.7 10.5c3.3-4 6.8-4 6.8-1s-2.5 6.5-6.8 4M10.3 10h3.4v4h-3.4ZM11 14l-2 5M13 14l2 5",
  book: "M6 4.5h10.5a1.5 1.5 0 0 1 1.5 1.5v13.5H7.5A1.5 1.5 0 0 1 6 18ZM6 17.5a1.5 1.5 0 0 1 1.5-1.3H18M9.5 8.5h5M9.5 11.5h3",
} as const;
function Do({ sign, name, on, onClick }: { sign: keyof typeof LINES | "bowl" | "moon" | "sun"; name: string; on?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex flex-col items-center gap-0.5 rounded-md border px-1 py-1.5 text-[11px] font-semibold transition-colors sm:text-xs ${on ? "border-lavender-400 bg-lavender-100 text-lavender-800" : "border-pink-100 bg-white text-pink-800 hover:border-pink-200"}`}
    >
      <span className="text-[21px] leading-none">
        {sign in LINES ? (
          <svg viewBox="0 0 24 24" aria-hidden className="h-[1em] w-[1em]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d={LINES[sign as keyof typeof LINES]} />
          </svg>
        ) : (
          <Icon name={sign as "bowl" | "moon" | "sun"} />
        )}
      </span>
      {name}
    </button>
  );
}
