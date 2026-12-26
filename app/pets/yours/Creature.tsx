// The virtual pet itself. It stands on 0, 0 and is about 130 high. All kinds
// share one body, so that everything it can wear fits each of them. The
// colours are its own, in every theme.

import { FURS, type Fur, type Kind, type Mark, type Slot, type ThingId } from "@/lib/pet/things";
import { Worn } from "./things-drawn";

export type Face = "open" | "happy" | "asleep" | "sad" | "eating" | "love";
export type Looks = { kind: Kind; fur: Fur; mark: Mark; has: Partial<Record<Slot, ThingId>> };

const INK = "#4B2433";
/** Smaller and rounder while it's young. */
const SIZES = [
  { all: 0.78, body: 0.74 },
  { all: 0.9, body: 0.88 },
  { all: 1, body: 1 },
];

export function Creature({ looks: { kind, fur, mark, has }, stage = 2, face = "open" }: { looks: Looks; stage?: number; face?: Face }) {
  const { fur: coat, edge, light } = FURS.find((f) => f.id === fur)!;
  const line = { stroke: edge, strokeWidth: 2.4 };
  const size = SIZES[stage];
  const inner = fur === "night" ? "#8D7FC2" : "#F49DB5";
  // The head sits lower on a small body.
  const down = 50 * (1 - size.body);
  return (
    <g transform={`scale(${size.all})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g className="pet-tail">{TAILS[kind](coat, edge, light)}</g>
      <g transform={`scale(${(1 + size.body) / 2} ${size.body})`}>
        <ellipse cx="-15" cy="-3" rx="12" ry="7" fill={coat} {...line} />
        <ellipse cx="15" cy="-3" rx="12" ry="7" fill={coat} {...line} />
        <path d="M-29-10C-35-34-24-58 0-58S35-34 29-10C27-1 14 0 0 0S-27-1-29-10Z" fill={coat} {...line} />
        <ellipse cy="-20" rx="17" ry="17" fill={light} />
        <path d="M-27-40c-9 4-12 12-8 18 5 3 10 0 12-6M27-40c9 4 12 12 8 18-5 3-10 0-12-6" fill={coat} {...line} />
      </g>
      <g transform={`translate(0 ${down})`}>
        <g className="pet-ears">{EARS[kind](coat, edge, light, inner)}</g>
        <path d="M-50-76C-50-104-30-118 0-118S50-104 50-76 32-42 0-42-50-48-50-76Z" fill={coat} {...line} />
        {kind === "fox" ? <path d="M-49-72C-36-76-20-72-12-62L0-54 12-62C20-72 36-76 49-72 47-50 28-43.2 0-43.2S-47-50-49-72Z" fill={light} /> : null}
        {kind === "pup" || kind === "bear" ? <ellipse cy="-60" rx="19" ry="13" fill={light} /> : null}
        {mark === "patch" ? <path d="M8-96c8-9 26-7 32 4 5 10 1 25-9 27-12 2-22-6-24-16-1-6-2-12 1-15Z" fill={fur === "milk" ? "#E9C7A4" : light} fillOpacity=".85" /> : null}
        {mark === "star" ? <path d="M0-111l3 6.2 6.8.9-5 4.7 1.3 6.8L0-94.7-6.1-91.4l1.3-6.8-5-4.7 6.8-.9Z" fill={fur === "milk" ? "#F5B83D" : light} /> : null}
        <ellipse cx="-34" cy="-62" rx="7.5" ry="4.6" fill="#F2809F" fillOpacity=".55" />
        <ellipse cx="34" cy="-62" rx="7.5" ry="4.6" fill="#F2809F" fillOpacity=".55" />
        <g className={face === "open" || face === "sad" ? "pet-eyes" : undefined}>{EYES[face]}</g>
        {MOUTHS[face] ?? <path d="M-6-60.5q3 4 6 0 3 4 6 0" stroke={INK} strokeWidth="2" />}
        <path d={kind === "pup" || kind === "bear" ? "M-5.5-69h11c1.5 3.5-2.5 7-5.5 7s-7-3.5-5.5-7Z" : "M-3.5-67h7L0-63Z"} fill={kind === "bunny" || kind === "cat" ? "#D4537E" : INK} stroke={kind === "bunny" || kind === "cat" ? "#D4537E" : INK} strokeWidth="1.5" />
        {kind === "cat" ? <path d="M-47-66l-10-2M-47-60l-10 2M47-66l10-2M47-60l10 2" stroke={edge} strokeWidth="1.7" /> : null}
        {kind === "bunny" ? <path d="M-2.5-57.5h5v4h-5ZM0-57.5v4" fill="#fff" stroke={INK} strokeWidth="1" /> : null}
        {has.face ? <Worn id={has.face} /> : null}
        {has.head ? <Worn id={has.head} /> : null}
      </g>
      {has.neck ? (
        <g transform={`translate(0 ${down})`}>
          <Worn id={has.neck} />
        </g>
      ) : null}
    </g>
  );
}

const dot = (x: number, big = 1) => (
  <g key={x} transform={`translate(${x} -78) scale(${big})`}>
    <ellipse rx="5.4" ry="7" fill={INK} />
    <circle cx="-1.7" cy="-2.7" r="2.1" fill="#fff" />
    <circle cx="1.9" cy="2.4" r="1.1" fill="#fff" fillOpacity=".8" />
  </g>
);
const lines = (d: string) => <path d={d} stroke={INK} strokeWidth="2.8" />;
const HEART = "M0 5.5C-8-.5-5.5-6-2.6-6-1-6 0-4.7 0-3.7 0-4.7 1-6 2.6-6 5.5-6 8-.5 0 5.5Z";
const EYES: Record<Face, React.ReactNode> = {
  open: [dot(-21), dot(21)],
  sad: (
    <>
      {[dot(-21), dot(21)]}
      <path d="M-29-89l10-3.5M29-89l-10-3.5" stroke={INK} strokeWidth="2.2" />
    </>
  ),
  happy: lines("M-27-75q6-8 12 0M15-75q6-8 12 0"),
  eating: lines("M-27-75q6-8 12 0M15-75q6-8 12 0"),
  asleep: lines("M-27-77q6 6.5 12 0M15-77q6 6.5 12 0"),
  love: [-21, 21].map((x) => <path key={x} d={HEART} transform={`translate(${x} -77) scale(1.25)`} fill="#E0446F" />),
};
const MOUTHS: Partial<Record<Face, React.ReactNode>> = {
  sad: <path d="M-4.5-57.5q4.5-4 9 0" stroke={INK} strokeWidth="2.2" />,
  eating: <ellipse className="pet-chews" cy="-57.5" rx="4.6" ry="4" fill="#8C1D40" stroke={INK} strokeWidth="1.5" />,
  happy: <path d="M-7-61.5q7 11 14 0Z" fill="#D4537E" stroke={INK} strokeWidth="1.8" />,
  love: <path d="M-7-61.5q7 11 14 0Z" fill="#D4537E" stroke={INK} strokeWidth="1.8" />,
};

type Part = (coat: string, edge: string, light: string, inner?: string) => React.ReactNode;
const both = (part: React.ReactNode) => (
  <>
    {part}
    <g transform="scale(-1 1)">{part}</g>
  </>
);
const EARS: Record<Kind, Part> = {
  cat: (coat, edge, _light, inner) =>
    both(
      <>
        <path d="M14-112C22-124 32-134 39-138c3-1.5 5 0 5.5 3C46-122 47-106 46-94Z" fill={coat} stroke={edge} strokeWidth="2.4" />
        <path d="M26-113c4-6 8-11 12-14 1.5 7 2 14 1.5 21Z" fill={inner} />
      </>
    ),
  bunny: (coat, edge, _light, inner) =>
    both(
      <g transform="translate(20 -110) rotate(9)">
        <path d="M-11 6C-17-20-14-52 0-54S17-20 11 6Z" fill={coat} stroke={edge} strokeWidth="2.4" />
        <path d="M-5-2C-8-20-7-42 0-43S8-20 5-2Z" fill={inner} />
      </g>
    ),
  pup: (coat, edge) => both(<path d="M28-113C40-120 54-112 58-94s4 36-5 38-14-12-15-24Z" fill={coat === "#FFF8EE" ? "#E9C7A4" : edge} fillOpacity=".92" stroke={edge} strokeWidth="2.4" />),
  bear: (coat, edge, light) =>
    both(
      <>
        <circle cx="35" cy="-110" r="15" fill={coat} stroke={edge} strokeWidth="2.4" />
        <circle cx="35" cy="-110" r="7.5" fill={light} />
      </>
    ),
  fox: (coat, edge, light) =>
    both(
      <>
        <path d="M12-112C22-130 36-146 42-148c3-1 5 1 5.5 4C50-126 51-108 49-92Z" fill={coat} stroke={edge} strokeWidth="2.4" />
        <path d="M27-114c4-8 9-15 12.5-18 2 8 2.5 17 2 26Z" fill={light} />
        <path d="M34.5-141.5C38-145.5 41-148 42.5-148c3-.5 4.5 1 5 4l1 8.5Z" fill={edge} />
      </>
    ),
};
const TAILS: Record<Kind, Part> = {
  cat: (coat, edge) => (
    <>
      <path d="M24-10C50-4 60-26 50-42 46-52 48-60 58-58" stroke={edge} strokeWidth="14" />
      <path d="M24-10C50-4 60-26 50-42 46-52 48-60 58-58" stroke={coat} strokeWidth="9.5" />
    </>
  ),
  bunny: (_coat, edge, light) => <circle cx="34" cy="-16" r="11" fill={light} stroke={edge} strokeWidth="2.4" />,
  pup: (coat, edge) => (
    <>
      <path d="M26-18C38-20 46-30 46-42" stroke={edge} strokeWidth="13" />
      <path d="M26-18C38-20 46-30 46-42" stroke={coat} strokeWidth="8.5" />
    </>
  ),
  bear: (coat, edge) => <circle cx="32" cy="-15" r="8" fill={coat} stroke={edge} strokeWidth="2.4" />,
  fox: (coat, edge, light) => (
    <>
      <path d="M22-6C44 4 72-8 74-34 74-48 68-56 62-60c-2 10-8 14-16 20C36-32 24-24 22-6Z" fill={coat} stroke={edge} strokeWidth="2.4" />
      <path d="M62-60c6 4 12 12 12 26-6-4-9-4-14 0-1-6-5-8-10-8 5-4 10-8 12-18Z" fill={light} stroke={edge} strokeWidth="2.4" />
    </>
  ),
};
