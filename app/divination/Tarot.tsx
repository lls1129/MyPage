"use client";

import { useEffect, useState } from "react";
import { SPREADS, TAROT_MAJOR, type Spread } from "@/lib/divination/tarot";
import { TarotPicture } from "./tarot-art";
import { another, Quote, ToolCard, useDrawn } from "./ToolCard";

type Draw = { card: number; reversed: boolean };
const reversed = () => Math.random() < 0.3;

/** Different cards, as many as are asked for. */
function deal(count: number): Draw[] {
  const cards = TAROT_MAJOR.map((_, i) => i);
  return Array.from({ length: count }, () => ({ card: cards.splice(Math.floor(Math.random() * cards.length), 1)[0], reversed: reversed() }));
}

export function Tarot() {
  const [advanced, setAdvanced] = useState(false);
  const [spread, setSpread] = useState<Spread>(SPREADS[0]);
  const [cards, setCards] = useState<Draw[]>([]);
  const [drawn, countDraw] = useDrawn();
  const draw = (count = advanced ? 3 : 1) => {
    countDraw();
    setCards((before) => (count === 1 ? [{ card: another(TAROT_MAJOR.length, before[0]?.card ?? null), reversed: reversed() }] : deal(count)));
  };
  useEffect(() => setCards(deal(1)), []);
  const one = cards[0] && { ...TAROT_MAJOR[cards[0].card], reversed: cards[0].reversed };

  return (
    <ToolCard
      tint="lavender"
      label="tarot"
      title={advanced ? "three cards" : one ? one.name.toLowerCase() : "major arcana"}
      advanced={advanced}
      onAdvanced={(on) => {
        setAdvanced(on);
        draw(on ? 3 : 1);
      }}
      drawLabel={advanced ? "↻ deal again" : "↻ draw again"}
      onDraw={() => draw()}
      picture={
        <div className="flex justify-center gap-2.5">
          {cards.map((c, i) => (
            <span key={`${drawn}-${i}`} className="turn-over block drop-shadow-[0_6px_14px_rgba(26,23,64,0.28)]" style={{ animationDelay: `${i * 140}ms` }}>
              <TarotPicture number={c.card} name={TAROT_MAJOR[c.card].name} reversed={c.reversed} className={advanced ? "w-[92px]" : "w-[124px]"} />
            </span>
          ))}
        </div>
      }
    >
      {advanced ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {SPREADS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSpread(s);
                  draw();
                }}
                aria-pressed={s.id === spread.id}
                className={"rounded-pill border border-lavender-200 px-3 py-1 text-[11px] font-semibold text-lavender-800 " + (s.id === spread.id ? "bg-lavender-200" : "bg-white hover:bg-lavender-50")}
              >
                {s.label}
              </button>
            ))}
          </div>
          <dl className="mt-3 flex flex-col gap-2.5 text-[13px] leading-relaxed">
            {cards.map((c, i) => {
              const card = TAROT_MAJOR[c.card];
              return (
                <div key={i}>
                  <dt className="font-semibold text-lavender-800">
                    <span className="text-lavender-600">{spread.positions[i]}:</span> {card.name.toLowerCase()}
                    {c.reversed ? <span className="font-medium text-pink-600">, reversed</span> : null}
                  </dt>
                  <dd className="text-ink/80">{c.reversed ? card.reversed : card.meaning}</dd>
                </div>
              );
            })}
          </dl>
        </>
      ) : one ? (
        <div className="text-lavender-800">
          <p className="text-sm font-medium leading-relaxed text-ink/80">
            {one.reversed ? <span className="font-semibold text-pink-600">reversed: </span> : null}
            {one.reversed ? one.reversed && TAROT_MAJOR[cards[0].card].reversed : one.meaning}
          </p>
          <Quote>{one.prompt}</Quote>
        </div>
      ) : null}
    </ToolCard>
  );
}
