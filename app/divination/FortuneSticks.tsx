"use client";

import localFont from "next/font/local";
import { useEffect, useState } from "react";
import { LINGQIAN, toChineseNumeral, type Tier } from "@/lib/divination/lingqian";
import { another, Quote, ToolCard, useDrawn } from "./ToolCard";

// Only the numerals toChineseNumeral can return: 3 KB. The whole typeface
// would add 75 KB of rules alone (see fortune-stick.LICENSE.txt).
const stickFont = localFont({
  src: "./fortune-stick.woff2",
  weight: "700",
  preload: false,
  adjustFontFallback: false,
});

const TIERS: Record<Tier, { word: string; colour: string }> = {
  auspicious: { word: "上 · a good one", colour: "bg-amber-100 text-amber-800" },
  neutral: { word: "中 · in between", colour: "bg-lavender-100 text-lavender-800" },
  cautious: { word: "下 · take care", colour: "bg-pink-100 text-pink-800" },
};

/** A tube full of sticks, and the one that came out. */
function Tube({ number, drawn }: { number: number; drawn: number }) {
  const name = toChineseNumeral(number);
  return (
    <div className="relative h-full w-[190px]" role="img" aria-label={`fortune stick number ${number}`}>
      <svg viewBox="0 0 190 248" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="tube" x2="1" y2="0">
            <stop offset="0" stopColor="#8F86DB" />
            <stop offset=".3" stopColor="#C6C1F4" />
            <stop offset="1" stopColor="#6A60C6" />
          </linearGradient>
        </defs>
        <ellipse cx="95" cy="150" rx="50" ry="11" fill="#4A4199" />
        {[[-26, 58], [-17, 78], [-8, 66], [10, 70], [19, 60], [28, 80]].map(([a, top], i) => (
          <rect key={a} x="90" y={top} width="10" height="110" rx="5" fill={i % 2 ? "#F6E7CF" : "#EFD9B4"} stroke="#D9BC8C" transform={`rotate(${a * 0.75} 95 215)`} />
        ))}
      </svg>
      <div key={drawn} className="stick-out absolute left-1/2 top-3 -ml-[21px] flex h-[170px] w-[42px] flex-col items-center rounded-full border border-[#D9BC8C] bg-[linear-gradient(90deg,#F3DDB8,#FFF6E4_45%,#F0D8AE)] pt-4 shadow-[0_4px_12px_rgba(60,52,137,0.25)]" title={`第 ${name} 籤`}>
        <span className="mb-2 h-1.5 w-1.5 rounded-full bg-[#D4537E]" />
        <span className="flex flex-col items-center gap-1 text-[22px] font-bold leading-none text-[#72243E]" style={{ fontFamily: `${stickFont.style.fontFamily}, "Songti TC", "STSongti-TC-Regular", "STKaiti", serif` }}>
          {[...name].map((c, i) => (
            <span key={i}>{c}</span>
          ))}
        </span>
      </div>
      <svg viewBox="0 0 190 248" className="absolute inset-0 h-full w-full" aria-hidden>
        <path d="M45 150a50 11 0 0 0 100 0L139 262H51Z" fill="url(#tube)" />
        <path d="M46.5 170a49 11 0 0 0 97 0l-.6 12a48.5 11 0 0 1-95.8 0Z" fill="#FAC775" fillOpacity=".9" />
        <path d="M95 200l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z" fill="#FFFAF3" fillOpacity=".85" />
      </svg>
    </div>
  );
}

export function FortuneSticks() {
  const [advanced, setAdvanced] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const [drawn, countDraw] = useDrawn();
  useEffect(() => setChosen(another(LINGQIAN.length, null)), []);
  const stick = chosen === null ? null : LINGQIAN[chosen];
  return (
    <ToolCard
      tint="lavender"
      label="fortune sticks · 灵签"
      title={stick ? stick.title : "shake the tube"}
      advanced={advanced}
      onAdvanced={setAdvanced}
      drawLabel="↻ shake again"
      onDraw={() => {
        countDraw();
        setChosen((c) => another(LINGQIAN.length, c));
      }}
      picture={stick ? <Tube number={stick.n} drawn={drawn} /> : null}
    >
      {stick ? (
        <div className="text-lavender-800">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink/80">
            <span className={`rounded-pill px-2.5 py-0.5 text-xs font-semibold ${TIERS[stick.tier].colour}`}>{TIERS[stick.tier].word}</span> stick no. {stick.n}
          </p>
          <Quote>{stick.verse}</Quote>
          <p className="mt-3 text-sm leading-relaxed text-ink/80">{stick.meaning}</p>
          {advanced ? (
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-medium text-ink/70">the {LINGQIAN.length} sticks in the tube</p>
              <div className="flex gap-1 text-center text-[11px] font-semibold">
                {(["auspicious", "neutral", "cautious"] as const).map((tier) => {
                  const count = LINGQIAN.filter((l) => l.tier === tier).length;
                  return (
                    <span key={tier} className={`rounded-sm py-1.5 ${TIERS[tier].colour} ${tier === stick.tier ? "outline-2 -outline-offset-2 outline-current/40" : "opacity-70"}`} style={{ flexGrow: count, flexBasis: 0 }} title={TIERS[tier].word}>
                      {count}
                    </span>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </ToolCard>
  );
}
