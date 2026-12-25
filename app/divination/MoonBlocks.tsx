"use client";

import { useEffect, useRef, useState } from "react";
import { readJiaoBei, tossOneBlock, type Face, type JiaoBeiOutcome } from "@/lib/divination/jiaobei";
import { Quote, ToolCard } from "./ToolCard";

type Throw = { left: Face; right: Face };
const SHORT: Record<JiaoBeiOutcome["kind"], string> = { yes: "yes", no: "no", laughing: "laughing" };
const COLOURS: Record<JiaoBeiOutcome["kind"], string> = { yes: "bg-amber-100 text-amber-800", no: "bg-lavender-100 text-lavender-800", laughing: "bg-pink-100 text-pink-800" };

/** One block as seen from above: a crescent, round on one side, flat on the other. */
function Block({ face, mirrored = false, width }: { face: Face; mirrored?: boolean; width: number }) {
  const flat = face === "flat";
  const shape = "M66 9C22 4 5 34 5 66s17 62 61 57c7-1 8-7 3-11-15-11-21-27-21-46s6-35 21-46c5-4 4-10-3-11Z";
  return (
    <svg viewBox="0 0 80 132" width={width} height={width * 1.65} role="img" aria-label={flat ? "flat side up" : "round side up"} style={{ transform: mirrored ? "scaleX(-1)" : undefined }} className="overflow-visible">
      <defs>
        <radialGradient id="block-round" gradientUnits="userSpaceOnUse" cx="24" cy="48" r="74">
          <stop offset="0" stopColor="#F9C3D3" />
          <stop offset=".35" stopColor="#E0688F" />
          <stop offset="1" stopColor="#8F2B4E" />
        </radialGradient>
        <linearGradient id="block-flat" x2="1" y2="1">
          <stop offset="0" stopColor="#F9E3C3" />
          <stop offset="1" stopColor="#E8C391" />
        </linearGradient>
      </defs>
      <path d={shape} transform="translate(2 5)" fill="#72243E" fillOpacity=".22" />
      <path d={shape} fill={flat ? "url(#block-flat)" : "url(#block-round)"} stroke={flat ? "#C2577C" : "#8F2B4E"} strokeWidth={flat ? 3.5 : 1.2} strokeLinejoin="round" />
      {flat ? (
        // The grain of the wood.
        <path d="M50 17C22 30 14 48 14 66s8 36 36 49M42 30C28 42 24 54 24 66s4 24 18 36M35 46c-4 8-5 14-5 20s1 12 5 20" fill="none" stroke="#C99B63" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" />
      ) : (
        <path d="M44 18C24 28 15 44 14 62" fill="none" stroke="#FFF1F5" strokeOpacity=".75" strokeWidth="5" strokeLinecap="round" />
      )}
    </svg>
  );
}

const Pair = ({ blocks, width, gap }: { blocks: Throw; width: number; gap: string }) => (
  <span className={`flex ${gap}`}>
    <Block face={blocks.left} width={width} />
    <Block face={blocks.right} width={width} mirrored />
  </span>
);

export function MoonBlocks() {
  const [advanced, setAdvanced] = useState(false);
  const [throws, setThrows] = useState<Throw[]>([]);
  const [flying, setFlying] = useState(false);
  const landing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(landing.current), []);

  const toss = () => {
    if (flying) return;
    setFlying(true);
    landing.current = setTimeout(() => {
      const fresh = { left: tossOneBlock(), right: tossOneBlock() };
      setThrows((before) => (advanced && before.length < 3 ? [...before, fresh] : [fresh]));
      setFlying(false);
    }, 520);
  };

  const last = throws.at(-1);
  const answer = last ? readJiaoBei(last.left, last.right) : null;
  const yes = throws.filter((t) => readJiaoBei(t.left, t.right).kind === "yes").length;
  const over = advanced && throws.length === 3;
  const move = flying ? "blocks-fly" : answer?.kind === "laughing" ? "blocks-rock" : last ? "blocks-land" : "";

  return (
    <ToolCard
      tint="pink"
      label="moon blocks · 筊杯"
      title={advanced ? "ask three times" : answer && !flying ? answer.english : "yes or no?"}
      advanced={advanced}
      onAdvanced={(on) => {
        setAdvanced(on);
        setThrows([]);
      }}
      drawLabel={!last ? "✦ toss the blocks" : over ? "↻ ask something else" : advanced ? `toss ${throws.length + 1} of 3 →` : "↻ toss again"}
      onDraw={toss}
      picture={
        <div className="flex gap-7">
          {[last?.left ?? "flat", last?.right ?? "curved"].map((face, i) => (
            <span key={`${i}-${throws.length}-${flying}`} className={`block ${move}`} style={{ animationDelay: `${i * 70}ms`, ["--lean" as string]: `${(i ? 1 : -1) * (last ? 13 : 5)}deg` }}>
              <Block face={face as Face} width={84} mirrored={i === 1} />
            </span>
          ))}
        </div>
      }
    >
      <div className={`text-pink-800 transition-opacity duration-200 ${flying ? "opacity-30" : ""}`} aria-live="polite">
        {answer ? (
          <>
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink/80">
              <span className={`rounded-pill px-2.5 py-0.5 text-xs font-semibold ${COLOURS[answer.kind]}`}>
                {answer.chinese} · {SHORT[answer.kind]}
              </span>
              {answer.kind === "yes" ? "one flat, one round" : answer.kind === "no" ? "both round side up" : "both flat side up, rocking"}
            </p>
            {advanced ? null : <Quote>{answer.prompt}</Quote>}
            <p className="mt-3 text-sm leading-relaxed text-ink/80">{answer.meaning}</p>
          </>
        ) : (
          <>
            <p className="text-sm font-medium leading-relaxed text-ink/80">
              {advanced ? "hold one yes or no question in mind. only three yeses in a row are a firm yes." : "hold a yes or no question in mind, then let them fall."}
            </p>
            <ul className="mt-3 flex flex-col gap-2 text-[13px] text-ink/80">
              {(
                [
                  ["one flat, one round: yes", { left: "flat", right: "curved" }],
                  ["both flat: laughing, ask differently", { left: "flat", right: "flat" }],
                  ["both round: no, or not now", { left: "curved", right: "curved" }],
                ] as [string, Throw][]
              ).map(([text, blocks]) => (
                <li key={text} className="flex items-center gap-3">
                  <Pair blocks={blocks} width={15} gap="gap-1" /> {text}
                </li>
              ))}
            </ul>
          </>
        )}
        {advanced && throws.length ? (
          <div className="mt-4 border-t border-pink-100 pt-3">
            <ol className="flex gap-2" aria-label="the three tosses">
              {[0, 1, 2].map((i) => {
                const t = throws[i];
                const kind = t && readJiaoBei(t.left, t.right).kind;
                return (
                  <li key={i} className={`flex h-[86px] flex-1 flex-col items-center justify-center gap-1.5 rounded-sm text-xs font-semibold ${kind ? COLOURS[kind] : "border border-dashed border-pink-200 text-pink-400"}`}>
                    {t ? <Pair blocks={t} width={21} gap="gap-1.5" /> : null}
                    {kind ? SHORT[kind] : i + 1}
                  </li>
                );
              })}
            </ol>
            {over ? (
              <p className="mt-3 text-sm font-medium text-pink-800">
                {yes === 3 ? "three yeses: a firm agreement. go ahead." : yes === 0 ? "not one yes: this isn’t the way. let it go." : `${yes} of three said yes: only partly agreed. take what’s clear, leave the rest.`}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </ToolCard>
  );
}
