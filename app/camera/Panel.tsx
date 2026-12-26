"use client";

// Everything there is to choose from, in five parts.

import { useEffect, useRef } from "react";
import type { Engine } from "@/lib/camera/engine";
import { BEHINDS, FRAMES, LOOKS, NOTHING, TOUCHES, WEARS, type Choices } from "@/lib/camera/looks";
import { sampleBehind, sampleFrame, sampleTouch, sampleWear } from "./samples";

const PARTS = [
  ["wear", "effects"],
  ["touch", "touch-up"],
  ["look", "themes"],
  ["behind", "behind"],
  ["frame", "frames"],
] as const;
export type Part = (typeof PARTS)[number][0];

const LISTS = { wear: WEARS, touch: TOUCHES, look: LOOKS, behind: BEHINDS, frame: FRAMES };

function Sample({ draw }: { draw: (canvas: HTMLCanvasElement) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);
  useEffect(() => {
    const now = () => canvas.current && latest.current(canvas.current);
    now();
    // (Words in the little frames need the script font.)
    document.fonts?.ready.then(now).catch(() => {});
  }, []);
  return <canvas ref={canvas} aria-hidden className="h-full w-full object-contain" />;
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-3 text-xs font-semibold text-pink-800">
      {label}
      <input type="range" min="0" max="100" value={Math.round(value * 100)} onChange={(e) => onChange(Number(e.target.value) / 100)} className="min-w-0 flex-1 accent-pink-400" />
    </label>
  );
}

export function Panel({ part, onPart, choices, onChange, engine, fresh }: { part: Part; onPart: (p: Part) => void; choices: Choices; onChange: (some: Partial<Choices>) => void; engine: React.RefObject<Engine | null>; fresh: number }) {
  const looks = useRef(new Map<string, HTMLCanvasElement>());

  // The themes are shown on the very picture one is looking at.
  useEffect(() => {
    if (part !== "look") return;
    try {
      engine.current?.samples((id) => looks.current.get(id) ?? null);
    } catch (e) {
      console.warn("camera:", e);
    }
  }, [part, fresh, engine]);

  const chosen = choices[part];
  const none = LISTS[part][0].id;
  const busy = PARTS.some(([p]) => choices[p] !== NOTHING[p]);

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="what to change" className="flex flex-wrap gap-1 min-[400px]:gap-1.5">
        {PARTS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`camera-tab-${id}`}
            aria-selected={part === id}
            aria-controls="camera-choices"
            onClick={() => onPart(id)}
            className={`relative shrink-0 rounded-pill border px-2 py-1.5 text-[13px] min-[400px]:px-2.5 sm:px-3 font-semibold transition-colors ${part === id ? "border-pink-200 bg-pink-200 text-white" : "border-pink-100 bg-white text-pink-800 hover:border-pink-200"}`}
          >
            {label}
            {choices[id] !== NOTHING[id] ? <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-400" /> : null}
          </button>
        ))}
      </div>

      <div id="camera-choices" role="tabpanel" aria-labelledby={`camera-tab-${part}`} className="flex flex-col gap-3">
        <div key={part} role="group" aria-label={PARTS.find(([p]) => p === part)![1]} className="camera-row flex gap-2 wide:grid wide:grid-cols-4">
          {LISTS[part].map((item) => (
            <button key={item.id} type="button" data-choice={item.id} aria-pressed={chosen === item.id} onClick={() => onChange({ [part]: item.id })} className="group flex w-[68px] shrink-0 flex-col items-center gap-1 wide:w-auto">
              <span className={`theme-keep flex aspect-square w-full items-center justify-center overflow-hidden rounded-md border-2 bg-white transition-colors ${chosen === item.id ? "border-pink-400 shadow-soft" : "border-pink-100 group-hover:border-pink-200"}`}>
                {part === "look" ? (
                  <canvas
                    ref={(el) => {
                      if (el) looks.current.set(item.id, el);
                      else looks.current.delete(item.id);
                    }}
                    aria-hidden
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Sample
                    draw={(canvas) => {
                      if (part === "wear") sampleWear(canvas, item.id as Choices["wear"]);
                      if (part === "touch") sampleTouch(canvas, item as (typeof TOUCHES)[number]);
                      if (part === "behind") sampleBehind(canvas, item.id as Choices["behind"]);
                      if (part === "frame") sampleFrame(canvas, item.id as Choices["frame"]);
                    }}
                  />
                )}
              </span>
              <span className={`text-center text-[11px] font-semibold leading-tight ${chosen === item.id ? "text-pink-600" : "text-ink/80"}`}>{item.name}</span>
            </button>
          ))}
        </div>

        {part === "touch" && chosen !== none ? <Slider label="how much" value={choices.touchMuch} onChange={(touchMuch) => onChange({ touchMuch })} /> : null}
        {part === "look" && chosen !== none ? <Slider label="how much" value={choices.much} onChange={(much) => onChange({ much })} /> : null}
        {part === "frame" && chosen !== none ? (
          <label className="flex flex-col gap-1 text-xs font-semibold text-pink-800">
            {chosen === "postcard" ? "greetings from" : "a few words"}
            <input
              value={choices.words}
              maxLength={40}
              onChange={(e) => onChange({ words: e.target.value })}
              placeholder={chosen === "postcard" ? "a lovely place" : chosen === "ribbon" ? "hello" : "today’s date"}
              className="rounded-md border border-pink-100 bg-white px-3 py-2 text-base font-normal text-ink outline-none focus:border-pink-400 sm:text-sm"
            />
          </label>
        ) : null}
        {part === "touch" ? <p className="text-[11px] leading-snug text-ink/65">it softens and adds a little color. your face keeps its own shape and tone.</p> : null}
        {busy ? (
          <button type="button" onClick={() => onChange(NOTHING)} className="self-start text-xs font-semibold text-pink-600 underline underline-offset-2 hover:text-pink-800">
            take everything off
          </button>
        ) : null}
      </div>
    </div>
  );
}
