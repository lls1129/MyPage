"use client";

import { useEffect, useRef, useState } from "react";
import { keepBest } from "@/lib/games/scores";
import { play } from "@/lib/games/sound";
import { deal, FLAVOURS, FULL, isDone, nameOf, pour, pourable, readTea, readyCups, solve, type Cups } from "@/lib/games/tea";
import { Act, Count, Ending, Frame, QUIET, Told, useCalm, useKeys, useSoon, wayOf } from "../Frame";
import { SIGNS } from "../signs";

const KEPT = "mw_game_tea"; // the shop stays open until one comes back
/** In the order of FLAVOURS: the tea, and its sign. */
const LOOKS: [fill: string, dark: string, sign: string][] = [
  ["#F58FB3", "#A82A5B", SIGNS.heart],
  ["#9CCB6B", "#416B1D", SIGNS.leaf],
  ["#B7A3EC", "#55409E", SIGNS.moon],
  ["#FFB83D", "#8F5200", SIGNS.star],
  ["#6CA9F0", "#174F94", SIGNS.flower],
  ["#8E5B3C", "#F6DFC8", SIGNS.square],
  ["#FFF0D6", "#A97E44", SIGNS.dot],
  ["#CF3553", "#FFD9E0", SIGNS.two],
  ["#80D9C4", "#17705D", SIGNS.drop],
];
const LAYER = 24;
const GLASS = "M7 27H57L54.5 118a10 10 0 0 1-10 9.7H19.5a10 10 0 0 1-10-9.7Z";

type Shop = { level: number; first: Cups; cups: Cups; past: Cups[] };
/** The last pour, to be shown. */
type Poured = { from: number; to: number; n: number; flavour: number; turn: number };
const open = (level: number): Shop => {
  const cups = deal(level);
  return { level, first: cups, cups, past: [] };
};

export function Tea() {
  const calm = useCalm();
  const [shop, setShop] = useState<Shop | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const [last, setLast] = useState<Poured | null>(null);
  const [tip, setTip] = useState<{ to: number } | "none" | null>(null);
  const counter = useRef<HTMLDivElement>(null);
  /** What to do next in each state on a way that leads to the end. */
  const plan = useRef(new Map<string, [number, number]>());

  useEffect(() => {
    let kept: ReturnType<typeof readTea> = null;
    try {
      kept = readTea(JSON.parse(localStorage.getItem(KEPT) ?? "null"));
    } catch {
      // Then with the first one.
    }
    setShop(kept && !isDone(kept.cups) ? { ...kept, past: [] } : open(kept ? kept.level + 1 : 1));
  }, []);
  useEffect(() => {
    if (!shop) return;
    try {
      localStorage.setItem(KEPT, JSON.stringify({ level: shop.level, first: shop.first, cups: shop.cups }));
    } catch {
      // Then it starts anew next time.
    }
  }, [shop]);

  const cups = shop?.cups ?? [];
  const done = shop ? isDone(shop.cups) : false;
  const ended = useSoon(done, 1000);
  const stuck = !!shop && !done && !cups.some((_, a) => cups.some((_, b) => pourable(cups, a, b)));
  const extra = !!shop && shop.cups.length > shop.first.length;
  const clear = () => {
    setHeld(null);
    setTip(null);
    setLast(null);
  };
  const set = (next: Shop) => {
    clear();
    setShop(next);
  };

  const cupAt = (i: number) => counter.current?.querySelector<HTMLElement>(`[data-cup="${i}"]`);
  /** The cup goes over to the other one, and back. */
  function show(from: number, to: number) {
    const [a, b] = [cupAt(from), cupAt(to)];
    const cup = a?.firstElementChild as HTMLElement | null;
    if (!a || !b || !cup?.animate || calm) return;
    const [ra, rb] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
    const side = rb.left > ra.left ? -1 : rb.left < ra.left ? 1 : rb.left > innerWidth / 2 ? -1 : 1;
    const over = `translate(${rb.left - ra.left + side * ra.width * 0.72}px, ${rb.top - ra.top - ra.height * 0.3}px) rotate(${-side * 64}deg)`;
    // (On its way it isn't in the way of the next tap.)
    const flies = (now: boolean) => ([a.style.zIndex, cup.style.pointerEvents] = now ? ["20", "none"] : ["", ""]);
    flies(true);
    cup.animate([{ transform: "translateY(-10px)" }, { transform: over, offset: 0.36 }, { transform: over, offset: 0.72 }, { transform: "none" }], { duration: 560, easing: "ease-in-out" }).finished.then(
      () => flies(false),
      () => {}
    );
  }

  const tap = (i: number) => {
    if (!shop || done) return;
    setTip(null);
    if (held === null) {
      if (!cups[i].length) return;
      setHeld(i);
      play("tap");
      return;
    }
    if (held === i) return setHeld(null);
    const next = pour(cups, held, i);
    if (!next) {
      // Another cup is taken instead.
      play("oh");
      return setHeld(cups[i].length ? i : null);
    }
    show(held, i);
    setLast({ from: held, to: i, n: pourable(cups, held, i), flavour: cups[held].at(-1)!, turn: (last?.turn ?? 0) + 1 });
    setHeld(null);
    setShop({ ...shop, cups: next, past: [...shop.past, cups] });
    if (isDone(next)) {
      keepBest("tea", shop.level);
      play("win");
    } else if (readyCups(next) > readyCups(cups)) play("better", readyCups(next));
    else play("good", next[i].length - 1);
  };

  useKeys((key) => {
    const way = wayOf(key);
    if (key === "Escape" && held !== null) {
      setHeld(null);
      return true;
    }
    if (!way || done || !shop) return false;
    const all = [...counter.current!.querySelectorAll<HTMLElement>("[data-cup]")];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const row = Math.ceil(all.length / (all.length > 5 ? 2 : 1));
    all[at < 0 ? 0 : Math.min(all.length - 1, Math.max(0, at + { left: -1, right: 1, up: -row, down: row }[way]))].focus();
    return true;
  });

  const hint = () => {
    setLast(null);
    if (!plan.current.has(nameOf(cups))) {
      let now = cups;
      for (const step of solve(cups) ?? []) {
        plan.current.set(nameOf(now), step);
        now = pour(now, ...step)!;
      }
    }
    const next = plan.current.get(nameOf(cups));
    setHeld(next ? next[0] : null);
    setTip(next ? { to: next[1] } : "none");
  };

  const row = Math.ceil(cups.length / (cups.length > 5 ? 2 : 1));
  const rows = cups.length ? [cups.slice(0, row), ...(cups.length > row ? [cups.slice(row)] : [])] : [];
  return (
    <Frame
      slug="tea"
      numbers={
        <>
          <Count label="level">{shop?.level ?? "–"}</Count>
          <Count label="pours">{shop?.past.length ?? 0}</Count>
        </>
      }
      buttons={
        <>
          <Act sign="↶" label="undo" disabled={!shop?.past.length || done} onClick={() => shop && set({ ...shop, cups: shop.past.at(-1)!, past: shop.past.slice(0, -1) })} />
          <button type="button" className={QUIET} disabled={!shop || done} onClick={hint}>
            hint
          </button>
          <button type="button" className={QUIET} disabled={!shop || done || extra} onClick={() => shop && set({ ...shop, cups: [...shop.cups, []], past: [] })}>
            + cup
          </button>
          <Act sign="↻" label="start over" disabled={!shop || done} onClick={() => shop && set({ ...shop, cups: shop.first, past: [] })} />
        </>
      }
      help={
        <p>
          tap a cup, then the one it’s poured into. tea only goes onto the same flavour or into an empty cup. once every cup holds a single
          flavour, everybody is served. stuck? there’s one more cup in the cupboard.
        </p>
      }
      keys="with a keyboard: arrows to a cup, enter to take it and to pour."
    >
      <div ref={counter} data-board className="game-board relative select-none rounded-lg border border-pink-100 bg-white px-3 pb-4 pt-5 shadow-soft">
        {/* (As high as the cups will be.) */}
        {!shop ? <div className="h-64" /> : null}
        {rows.map((r, n) => (
          <div key={n} className={`flex justify-center ${n ? "mt-6" : ""}`}>
            {r.map((cup, c) => {
              const i = n * row + c;
              const full = cup.length === FULL && cup.every((l) => l === cup[0]);
              const lifted = held === i;
              const goes = held !== null && held !== i && pourable(cups, held, i) > 0;
              const [added, gone] = [last?.to === i ? last.n : 0, last?.from === i ? last.n : 0];
              return (
                <button
                  key={i}
                  type="button"
                  data-cup={i}
                  data-layers={cup.join("")}
                  aria-pressed={lifted}
                  aria-label={`cup ${i + 1}: ${cup.length ? cup.toReversed().map((l) => FLAVOURS[l]).join(", ") : "empty"}`}
                  onClick={() => tap(i)}
                  style={{ width: `${100 / Math.max(row, 4)}%` }}
                  className="group relative max-w-[108px] touch-manipulation rounded-md px-[1%] outline-none"
                >
                  <span className={`block transition-transform duration-150 motion-reduce:transition-none ${lifted ? "-translate-y-2.5" : ""}`}>
                    <svg viewBox="0 0 64 132" aria-hidden className="block w-full overflow-visible" fill="none" strokeLinecap="round" strokeLinejoin="round">
                      <clipPath id={`tea-${i}`}>
                        <path d={GLASS} />
                      </clipPath>
                      <path d={GLASS} fill="var(--color-lavender-50)" />
                      <g clipPath={`url(#tea-${i})`}>
                        {[...cup, ...Array<number>(gone).fill(last?.flavour ?? 0)].map((l, k) => {
                          const [fill, dark, sign] = LOOKS[l];
                          const moving = k >= cup.length ? "tea-out" : k >= cup.length - added ? "tea-in" : "";
                          return (
                            <g key={moving ? `${k}-${last!.turn}` : k} className={moving}>
                              <rect x="0" y={128 - LAYER * (k + 1)} width="64" height={k ? LAYER + 0.5 : LAYER + 8} fill={fill} />
                              <path d={sign} transform={`translate(32 ${128 - LAYER * (k + 0.5)}) scale(1.15)`} fill={dark} fillOpacity=".62" />
                            </g>
                          );
                        })}
                      </g>
                      <path d="M14.5 36 16 104" stroke="#fff" strokeOpacity=".55" strokeWidth="3" />
                      <path d={GLASS} stroke={goes ? "var(--color-pink-600)" : "var(--color-lavender-400)"} strokeWidth={goes || lifted ? 3 : 2} />
                      {full ? (
                        <g className={added ? "pop-in origin-center [transform-box:fill-box]" : undefined}>
                          <path d="M38 12 43-4" stroke="var(--color-pink-400)" strokeWidth="5" />
                          <path d="M9 27C9 13 19 8 32 8s23 5 23 19Z" fill="#fff" fillOpacity=".85" stroke="var(--color-pink-400)" strokeWidth="2" />
                          <path d="M4 27h56" stroke="var(--color-pink-400)" strokeWidth="4" />
                          <path d={SIGNS.heart} transform="translate(24 18)" fill="var(--color-pink-400)" />
                        </g>
                      ) : null}
                      {tip && tip !== "none" && tip.to === i ? <path d="M32-2v13M26 6l6 6 6-6" stroke="var(--color-pink-600)" strokeWidth="4" /> : null}
                    </svg>
                  </span>
                  <span aria-hidden className="absolute -bottom-3 left-[18%] right-[18%] h-1 rounded-pill group-focus-visible:bg-pink-400" />
                </button>
              );
            })}
          </div>
        ))}
        {ended && shop ? (
          <Ending title="everybody is served ✿" again={`level ${shop.level + 1} →`} onAgain={() => set(open(shop.level + 1))}>
            level {shop.level}, in {shop.past.length} pours.
          </Ending>
        ) : null}
      </div>
      <p role="status" className="mt-2 min-h-5 text-center text-xs font-semibold text-pink-800">
        {done ? null : stuck || tip === "none" ? `from here it can’t be sorted any more. undo a few pours${extra ? ", or start over" : ", or take one more cup"}.` : null}
      </p>
      <Told>{held !== null && cups[held]?.length ? `${FLAVOURS[cups[held].at(-1)!]} in hand` : shop ? `${readyCups(cups)} cups are ready` : null}</Told>
    </Frame>
  );
}
