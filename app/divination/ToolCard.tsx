"use client";

import { useState } from "react";

const TINTS = {
  lavender: {
    border: "border-lavender-100",
    stage: "bg-[radial-gradient(circle_at_50%_35%,var(--color-lavender-50),var(--color-lavender-100))]",
    label: "text-lavender-600",
    title: "text-lavender-800",
    button: "bg-lavender-200 text-lavender-800 border-lavender-200 hover:border-lavender-400",
    chip: "text-lavender-800 border-lavender-200",
    on: "bg-lavender-200",
  },
  amber: {
    border: "border-amber-100",
    stage: "bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--color-amber-100)_16%,var(--mw-surface,#fff)),color-mix(in_oklab,var(--color-amber-100)_60%,var(--mw-surface,#fff)))]",
    label: "text-amber-800",
    title: "text-amber-800",
    button: "bg-amber-100 text-amber-800 border-amber-100 hover:border-amber-400",
    chip: "text-amber-800 border-amber-100",
    on: "bg-amber-100",
  },
  pink: {
    border: "border-pink-100",
    stage: "bg-[radial-gradient(circle_at_50%_35%,var(--color-pink-50),var(--color-pink-100))]",
    label: "text-pink-600",
    title: "text-pink-800",
    button: "bg-pink-200 text-white border-pink-200 hover:border-pink-400",
    chip: "text-pink-800 border-pink-200",
    on: "bg-pink-100",
  },
  night: {
    border: "border-lavender-100",
    stage: "bg-[radial-gradient(circle_at_50%_35%,#2B2468,#12102F)] theme-keep",
    label: "text-lavender-600",
    title: "text-lavender-800",
    button: "bg-lavender-200 text-lavender-800 border-lavender-200 hover:border-lavender-400",
    chip: "text-cream border-cream/30",
    on: "bg-cream/20",
  },
};
export type Tint = keyof typeof TINTS;

/** One way to ask: a picture on top, what it means below, a button to draw again. */
export function ToolCard({
  tint,
  label,
  title,
  picture,
  tall = false,
  advanced,
  onAdvanced,
  drawLabel,
  onDraw,
  children,
}: {
  tint: Tint;
  label: string;
  title: string;
  picture: React.ReactNode;
  /** The picture needs more room than usual. */
  tall?: boolean;
  advanced: boolean;
  onAdvanced: (on: boolean) => void;
  drawLabel: string;
  onDraw: () => void;
  children: React.ReactNode;
}) {
  const t = TINTS[tint];
  return (
    <section className={`flex flex-col overflow-hidden rounded-lg border-2 bg-white shadow-soft ${t.border}`} data-tool={label}>
      <div className={`relative flex items-center justify-center overflow-hidden px-4 ${tall ? "min-h-[248px] pt-14 pb-5" : "h-[248px]"} ${t.stage}`}>
        {picture}
        <button
          type="button"
          onClick={() => onAdvanced(!advanced)}
          aria-pressed={advanced}
          className={`absolute right-3.5 top-3.5 rounded-pill border px-3 py-1 text-[11px] font-semibold transition-colors ${t.chip} ${advanced ? t.on : "bg-white/70 " + (tint === "night" ? "bg-white/10!" : "")}`}
        >
          {advanced ? "✓ advanced" : "advanced"}
        </button>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className={`label ${t.label}`}>{label}</p>
        <h2 className={`font-script text-[26px] leading-tight ${t.title}`}>{title}</h2>
        <div className="mt-3 flex-1">{children}</div>
        <button type="button" onClick={onDraw} className={`lift mt-5 self-start rounded-pill border px-4 py-2 text-sm font-semibold shadow-soft ${t.button}`}>
          {drawLabel}
        </button>
      </div>
    </section>
  );
}

/** Counts how often something has been drawn: as a `key` it starts the little
 *  animation again. */
export function useDrawn(): [number, () => void] {
  const [count, setCount] = useState(0);
  return [count, () => setCount((n) => n + 1)];
}

/** Any of `length`, but not the same as before. */
export function another(length: number, before: number | null): number {
  const next = Math.floor(Math.random() * (before === null ? length : length - 1));
  return before !== null && next >= before ? next + 1 : next;
}

export const Quote = ({ children }: { children: React.ReactNode }) => <p className="mt-3 border-l-2 border-current/25 pl-3 font-serif text-[15px] italic leading-relaxed">{children}</p>;
