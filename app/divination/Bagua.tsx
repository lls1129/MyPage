"use client";

import { useEffect, useState } from "react";
import { elementCycle, TRIGRAMS, type Element, type Trigram } from "@/lib/divination/bagua";
import { another, Quote, ToolCard } from "./ToolCard";

// Clockwise around the compass, with fire (the south) at the top.
const RING = ["Fire", "Earth", "Lake", "Heaven", "Water", "Mountain", "Thunder", "Wind"];
/** From the bottom line up: solid or broken. */
const LINES: Record<string, string> = { Heaven: "111", Lake: "110", Fire: "101", Thunder: "100", Wind: "011", Water: "010", Mountain: "001", Earth: "000" };

/** The wheel turns until the one that was drawn is at the top. */
function Wheel({ chosen }: { chosen: Trigram | null }) {
  const place = chosen ? RING.indexOf(chosen.english) : 0;
  return (
    <svg viewBox="0 0 220 220" className="h-[222px]" role="img" aria-label={chosen ? `the trigram ${chosen.english.toLowerCase()} on a wheel of eight` : "a wheel of eight trigrams"}>
      <path d="M88-34 110-58 132-34Z" transform="translate(0 62)" fill="none" />
      <g className="transition-transform duration-[900ms] ease-[cubic-bezier(.3,1.3,.5,1)] motion-reduce:transition-none" style={{ transform: `rotate(${place * -45}deg)`, transformOrigin: "110px 110px" }}>
        <polygon points={RING.map((_, i) => [22.5 + i * 45].map((a) => `${(110 + 104 * Math.sin((a * Math.PI) / 180)).toFixed(1)},${(110 - 104 * Math.cos((a * Math.PI) / 180)).toFixed(1)}`)[0]).join(" ")} fill="var(--mw-surface, #fff)" fillOpacity=".75" stroke="var(--color-pink-200)" strokeWidth="2" />
        {RING.map((name, i) => {
          const here = chosen?.english === name;
          return (
            <g key={name} transform={`rotate(${i * 45} 110 110)`} fill={here ? "var(--color-pink-600)" : "var(--color-pink-200)"}>
              {here ? <rect x="82" y="17" width="56" height="42" rx="10" fill="var(--color-pink-100)" /> : null}
              {/* The first line is the one nearest the middle. */}
              {[...LINES[name]].map((solid, line) => {
                const y = 45 - line * 11;
                return solid === "1" ? (
                  <rect key={line} x="90" y={y} width="40" height="7" rx="2.5" />
                ) : (
                  <g key={line}>
                    <rect x="90" y={y} width="17" height="7" rx="2.5" />
                    <rect x="113" y={y} width="17" height="7" rx="2.5" />
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>
      <circle cx="110" cy="110" r="33" fill="var(--color-pink-50)" stroke="var(--color-pink-400)" strokeWidth="1.5" />
      <path d="M110 77a33 33 0 0 1 0 66 16.5 16.5 0 0 1 0-33 16.5 16.5 0 0 0 0-33Z" fill="var(--color-pink-400)" />
      <circle cx="110" cy="93.5" r="4.5" fill="var(--color-pink-400)" />
      <circle cx="110" cy="126.5" r="4.5" fill="var(--color-pink-50)" />
    </svg>
  );
}

const ELEMENTS: Element[] = ["wood", "fire", "earth", "metal", "water"];
const spot = (i: number, r: number) => [100 + r * Math.sin((i * 2 * Math.PI) / 5), 92 - r * Math.cos((i * 2 * Math.PI) / 5)].map((n) => Math.round(n * 10) / 10);

/** Around the outside each feeds the next; across the star each keeps another in check. */
function Cycle({ yours }: { yours: Element }) {
  const me = ELEMENTS.indexOf(yours);
  const arrow = (from: number, to: number, r: number, key: string, mine: boolean, dashed: boolean) => {
    const [[x0, y0], [x1, y1]] = [spot(from, r), spot(to, r)];
    const length = Math.hypot(x1 - x0, y1 - y0);
    const [dx, dy] = [(x1 - x0) / length, (y1 - y0) / length];
    return <path key={key} d={`M${x0 + dx * 24} ${y0 + dy * 24}L${x1 - dx * 27} ${y1 - dy * 27}`} stroke={mine ? "var(--color-pink-400)" : "var(--color-pink-100)"} strokeWidth={mine ? 2.5 : 1.5} strokeDasharray={dashed ? "4 4" : undefined} markerEnd={`url(#cycle-${mine ? "mine" : "other"})`} />;
  };
  return (
    <svg viewBox="0 0 200 178" className="mx-auto mt-4 w-full max-w-[250px]" role="img" aria-label={`the five elements, with ${yours}`}>
      <defs>
        {["mine", "other"].map((k) => (
          <marker key={k} id={`cycle-${k}`} viewBox="0 0 6 6" refX="4" refY="3" markerWidth="6" markerHeight="6" markerUnits="userSpaceOnUse" orient="auto">
            <path d="M0 0 6 3 0 6Z" fill={k === "mine" ? "var(--color-pink-400)" : "var(--color-pink-100)"} />
          </marker>
        ))}
      </defs>
      <g fill="none">
        {ELEMENTS.map((_, i) => arrow(i, (i + 1) % 5, 72, `feeds${i}`, i === me || (i + 1) % 5 === me, false))}
        {ELEMENTS.map((_, i) => arrow(i, (i + 2) % 5, 72, `checks${i}`, i === me || (i + 2) % 5 === me, true))}
      </g>
      {ELEMENTS.map((e, i) => {
        const [x, y] = spot(i, 72);
        return (
          <g key={e}>
            <circle cx={x} cy={y} r="19" fill={i === me ? "var(--color-pink-200)" : "var(--mw-surface, #fff)"} stroke="var(--color-pink-200)" strokeWidth="1.5" />
            <text x={x} y={y + 3.5} textAnchor="middle" fontSize="10.5" fontWeight="700" fill={i === me ? "#fff" : "var(--color-pink-800)"}>
              {e}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function Bagua() {
  const [advanced, setAdvanced] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => setChosen(another(TRIGRAMS.length, null)), []);
  const trigram = chosen === null ? null : TRIGRAMS[chosen];
  const cycle = trigram && elementCycle(trigram.pureElement);
  return (
    <ToolCard
      tint="pink"
      label="bagua"
      title={trigram ? trigram.english.toLowerCase() : "eight trigrams"}
      advanced={advanced}
      onAdvanced={setAdvanced}
      drawLabel="↻ spin again"
      onDraw={() => setChosen((c) => another(TRIGRAMS.length, c))}
      picture={<Wheel chosen={trigram} />}
    >
      {trigram ? (
        <div className="text-pink-800">
          <p className="text-sm font-medium text-ink/80">
            {trigram.pinyin}, the {trigram.family} · {trigram.element.replace(" · ", ", ")}
          </p>
          <Quote>{trigram.meaning}</Quote>
          {advanced && cycle ? (
            <>
              <Cycle yours={cycle.yours} />
              <p className="mt-3 text-[13px] leading-relaxed text-ink/80">
                {cycle.fedBy.element} {cycle.fedBy.verb} {cycle.yours}, and {cycle.yours} {cycle.feeds.verb} {cycle.feeds.element}. {cycle.controlledBy.element} {cycle.controlledBy.verb} {cycle.yours}, and {cycle.yours} {cycle.controls.verb} {cycle.controls.element}.
              </p>
            </>
          ) : null}
        </div>
      ) : null}
    </ToolCard>
  );
}
