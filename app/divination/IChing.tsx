"use client";

import { useEffect, useState } from "react";
import { castSixLines, changed, hexagramOf, isMoving, isYang, partsOf, type LineValue } from "@/lib/divination/iching";
import { Quote, ToolCard, useDrawn } from "./ToolCard";

/** Six lines, the first one at the bottom. */
function Lines({ solid, moving = [], size = 1 }: { solid: boolean[]; moving?: boolean[]; size?: number }) {
  return (
    <svg viewBox="0 0 120 128" width={120 * size} height={128 * size} aria-hidden>
      {solid.map((whole, i) => {
        const y = 110 - i * 21;
        return (
          <g key={i} fill={moving[i] ? "var(--color-pink-400)" : "var(--color-amber-600)"} className="line-in" style={{ animationDelay: `${i * 90}ms` }}>
            {whole ? (
              <rect x="10" y={y} width="86" height="11" rx="4" />
            ) : (
              <>
                <rect x="10" y={y} width="38" height="11" rx="4" />
                <rect x="58" y={y} width="38" height="11" rx="4" />
              </>
            )}
            {moving[i] ? <path d="M0-6 1.7-1.7 6 0 1.7 1.7 0 6-1.7 1.7-6 0-1.7-1.7Z" transform={`translate(108 ${y + 5.5})`} /> : null}
          </g>
        );
      })}
    </svg>
  );
}

export function IChing() {
  const [advanced, setAdvanced] = useState(false);
  const [lines, setLines] = useState<LineValue[] | null>(null);
  const [drawn, countDraw] = useDrawn();
  const cast = () => {
    countDraw();
    setLines(castSixLines());
  };
  useEffect(() => setLines(castSixLines()), []);

  const solid = lines?.map(isYang) ?? [];
  const moving = lines?.map(isMoving) ?? [];
  const now = lines && hexagramOf(solid);
  const then = lines && moving.some(Boolean) ? hexagramOf(changed(lines)) : null;
  const numbers = moving.flatMap((m, i) => (m ? [i + 1] : []));

  return (
    <ToolCard
      tint="amber"
      label="i ching"
      title={now ? now.name.toLowerCase() : "cast a hexagram"}
      advanced={advanced}
      onAdvanced={setAdvanced}
      drawLabel="↻ cast again"
      onDraw={cast}
      picture={
        lines ? (
          <div key={drawn} className="flex items-center gap-4">
            <Lines solid={solid} moving={advanced ? moving : []} size={advanced && then ? 1 : 1.25} />
            {advanced && then ? (
              <>
                <span className="text-xl font-semibold text-amber-600">→</span>
                <Lines solid={changed(lines)} size={0.8} />
              </>
            ) : null}
          </div>
        ) : null
      }
    >
      {now ? (
        <div className="text-amber-800">
          <p className="text-sm font-medium text-ink/80">
            no. {now.number}, {now.pinyin}: {partsOf(solid).join(" over ")}
          </p>
          <Quote>{now.meaning}</Quote>
          {advanced ? (
            then ? (
              <div className="mt-4 text-[13px] leading-relaxed text-ink/80">
                <p>
                  <strong className="font-semibold text-pink-600">
                    line{numbers.length > 1 ? "s" : ""} {numbers.join(", ")} {numbers.length > 1 ? "are" : "is"} moving
                  </strong>
                  , counted from the bottom. that&apos;s where things are changing, into:
                </p>
                <p className="mt-2 font-semibold text-amber-800">
                  no. {then.number}, {then.name.toLowerCase()}
                </p>
                <p>{then.meaning}</p>
              </div>
            ) : (
              <p className="mt-4 text-[13px] text-ink/80">no moving lines: it stays as it is.</p>
            )
          ) : null}
        </div>
      ) : null}
    </ToolCard>
  );
}
