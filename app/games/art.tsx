// What the games are played with: sweets, moons and small pictures. They keep
// their colours in every theme, so that nobody has to learn them again.

import { MOONS } from "@/lib/games/moons";

const svg = { "aria-hidden": true, className: "block h-full w-full", fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/* ---- sweets ---- */

export const SWEETS = ["strawberry", "milk tea", "donut", "star candy", "macaron", "blue candy"] as const;

const STAR = "M0-19c1.5 0 2.4 1 3.1 2.5l3.7 7.6 8.4 1.2c3.5.5 4.7 4 2.2 6.4l-6 5.9 1.4 8.3c.6 3.5-2.3 5.5-5.3 3.9L0 12.9l-7.5 3.9c-3 1.6-5.9-.4-5.3-3.9l1.4-8.3-6-5.9c-2.5-2.4-1.3-5.9 2.2-6.4l8.4-1.2 3.7-7.6C-2.4-18-1.5-19 0-19Z";

const SHAPES = [
  <>
    <path d="M0 19C-11 14-18 3-16-6c1.5-7 9-8.5 16-5.5C7-14.5 14.5-13 16-6 18 3 11 14 0 19Z" fill="#E9577F" stroke="#B93360" strokeWidth="1.5" />
    <path d="M-9-2.5v1.8M-4 4.5v1.8M4.5 4.5v1.8M9.5-2.5v1.8M0-3v1.8M0 11.5v1.8" stroke="#FFE3B8" strokeWidth="2" />
    <path d="M0-10c-3-1-7-.5-10-3 3.5-2.5 6.5-2 8-1L0-19l2 5c1.5-1 4.5-1.5 8 1-3 2.5-7 2-10 3Z" fill="#7DB765" stroke="#4F8A3B" strokeWidth="1.5" />
  </>,
  <>
    <path d="M5-10 9-20" stroke="#D4537E" strokeWidth="3.5" />
    <path d="M-12.5-8h25l-3 24a3.5 3.5 0 0 1-3.5 3H-6a3.5 3.5 0 0 1-3.5-3Z" fill="#E8B98A" stroke="#9C6536" strokeWidth="1.5" />
    <path d="M-12-4c4 3 8-2 12 0s8 2 12 0l.5-4h-25Z" fill="#FFF3E2" />
    <path d="M-14-8.5h28" stroke="#9C6536" strokeWidth="3" />
    <g fill="#5B3420">
      <circle cx="-5" cy="14" r="2.5" />
      <circle cx="1" cy="15" r="2.5" />
      <circle cx="6" cy="12.5" r="2.5" />
      <circle cx="-2" cy="9.5" r="2.5" />
      <circle cx="4" cy="7.5" r="2.5" />
    </g>
  </>,
  <>
    <circle r="17" fill="#F0C48D" stroke="#B9813F" strokeWidth="1.5" />
    <path d="M0-15.5c8 0 15 6 15.5 13.5.3 4-3 5-4.5 8.5S6 11 2.5 13s-6-.5-9-2.5-5-1.5-7-5-2.5-5.5-1.5-9C-13-10.5-7-15.5 0-15.5Z" fill="#A79BEA" stroke="#6E62C4" strokeWidth="1.2" />
    <circle r="5.5" fill="#FBEAF0" stroke="#B9813F" strokeWidth="1.5" />
    <path d="M-8.5-6.5l2.5-2M3-11.5l3 1M9.5-3l1 2.8M7.5 6.5 5 8.5M-4 9.5l-3-1M-11 1.5l-.5-3" stroke="#FFF" strokeWidth="2.2" />
  </>,
  <>
    <path d={STAR} fill="#FFC94F" stroke="#D08A12" strokeWidth="1.5" />
    <path d="M-5-1.5v1M5-1.5v1" stroke="#8A5608" strokeWidth="2.6" />
    <path d="M-2.5 3q2.5 2.5 5 0" stroke="#8A5608" strokeWidth="1.6" />
    <path d="M-3.5-9.5-5-6.5" stroke="#FFF3D0" strokeWidth="2.2" />
  </>,
  <>
    <path d="M-17-1c0-8 7-12.5 17-12.5S17-9 17-1Z" fill="#9CCB84" stroke="#5E9A45" strokeWidth="1.5" />
    <path d="M-16.5 4h33c.5 6-6 9.5-16.5 9.5S-17 10-16.5 4Z" fill="#9CCB84" stroke="#5E9A45" strokeWidth="1.5" />
    <path d="M-16 1.5h32" stroke="#FFF6E4" strokeWidth="5.5" />
    <path d="M-17-1c2.5 1.6 4-.8 6.5.6s4-1.2 6.5 0 5-1.3 7.5.1 4-1.1 6.5 0 4.5.6 7-.7" stroke="#5E9A45" strokeWidth="1.5" />
    <path d="M-9.5-7.5c2-1.7 4.5-2.5 7-2.8" stroke="#E4F4DA" strokeWidth="2.4" />
  </>,
  <>
    <path d="M-9-3.5-19-9.5c-1.5 3 0 5 .5 7-1.5 2.5-1 5.5-.5 9l10-4ZM9-3.5l10-6c1.5 3 0 5-.5 7 1.5 2.5 1 5.5.5 9l-10-4Z" fill="#BFE6F5" stroke="#3E8FB0" strokeWidth="1.5" />
    <circle r="11.5" fill="#6CC3E0" stroke="#3E8FB0" strokeWidth="1.5" />
    <path d="M-7.5-8.5C-1-6-1 6-7 9M1-11.5C7-6 7 6 1.5 11.4" stroke="#E9F8FD" strokeWidth="2.6" />
  </>,
];

export function SweetPicture({ kind, sparkling = false }: { kind: number; sparkling?: boolean }) {
  return (
    <svg viewBox="-24 -24 48 48" {...svg}>
      {sparkling ? <circle r="22.5" fill="#FFF7DC" stroke="#F2B63C" strokeWidth="1.6" strokeDasharray="1 5" /> : null}
      <g transform={sparkling ? "scale(.92)" : undefined}>{SHAPES[kind]}</g>
      {sparkling ? (
        <g fill="#FFF" stroke="#F2A91F" strokeWidth="1">
          <path className="twinkle origin-center [transform-box:fill-box]" d="M15-21q.8 5.2 6 6-5.2.8-6 6-.8-5.2-6-6 5.2-.8 6-6Z" />
          <path className="twinkle origin-center [transform-box:fill-box] [animation-delay:-2s]" d="M-15 9.5q.6 4 4.5 4.5-3.9.6-4.5 4.5-.6-3.9-4.5-4.5 3.9-.5 4.5-4.5Z" />
        </g>
      ) : null}
    </svg>
  );
}

/* ---- moons ---- */

/** The bright part of a growing moon with radius 17, `lit` between 0 and 1. */
function lune(lit: number) {
  const x = Math.round(17 * Math.abs(1 - 2 * lit) * 100) / 100;
  return `M0-17A17 17 0 0 1 0 17A${x} 17 0 0 ${lit < 0.5 ? 0 : 1} 0-17Z`;
}
const CRATERS = "M-6-6a3.5 3.5 0 1 0 .1 0ZM6.5-9.5a2.2 2.2 0 1 0 .1 0ZM5 2.5a4.2 4.2 0 1 0 .1 0ZM-7.5 6.5a2 2 0 1 0 .1 0Z";
const RABBIT = "M-7.5-13c2.5-.5 4 4 4.5 7.5 1 0 1.5 0 2.3.2C-.5-9-.5-13 2-13.2c2.5 0 2.2 5.5 1 9.5C5-2 5.2 1 3.8 3 8 4.5 9.5 8.5 8.5 12.5H-6.5C-8.5 9-7.5 5-5 3-7 1-7.2-2-5.5-4c-2-3-4-8.5-2-9Z";

function face(level: number) {
  const { lit } = MOONS[level - 1];
  if (level === 1) return <circle r="17" fill="#1B1748" stroke="#8F87E0" strokeWidth="1.5" strokeDasharray="2.5 4" />;
  if (level < 5)
    return (
      <>
        <circle r="17" fill="#1B1748" />
        <path d={lune(lit)} fill="#FFF1D2" />
        <circle r="17" stroke="#8F87E0" strokeOpacity=".5" strokeWidth="1" />
      </>
    );
  if (level === 11)
    return (
      <>
        {Array.from({ length: 16 }, (_, i) => (
          <path key={i} d={i % 2 ? "M0-17.5v-3.5" : "M0-17.5v-5.5"} transform={`rotate(${i * 22.5})`} stroke="#FFC861" strokeWidth="2" />
        ))}
        <circle r="17" fill="#0B0920" stroke="#FFE1A1" strokeWidth="2.5" />
      </>
    );
  if (level === 12)
    return (
      <>
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M0-17.5v-5" transform={`rotate(${i * 30})`} stroke="#F08A2E" strokeWidth="3" />
        ))}
        <circle r="15" fill="#FFC23D" stroke="#F08A2E" strokeWidth="1.5" />
        <path d="M-5-2.5v1.5M5-2.5v1.5" stroke="#8A4408" strokeWidth="2.6" />
        <path d="M-3.5 3.5q3.5 3.5 7 0" stroke="#8A4408" strokeWidth="1.8" />
        <path d="M-9 2.5h.1M9 2.5h.1" stroke="#F4806B" strokeWidth="4" />
      </>
    );
  const [fill, dark] = { 5: ["#FFF1D2", "#EBD3A2"], 6: ["#F7A53C", "#DB8420"], 7: ["#F48BAE", "#DC6A90"], 8: ["#8FB4F5", "#6D93DB"], 9: ["#FFF9EA", "#EBDDBD"], 10: ["#FFE9B8", "#F1CE84"] }[level] as [string, string];
  return (
    <>
      {level === 9 ? (
        <>
          <circle r="22" stroke="#F4A8C1" strokeWidth="1.8" />
          <circle r="19.8" stroke="#FFD98B" strokeWidth="1.8" />
          <circle r="17.6" stroke="#A9D7F2" strokeWidth="1.8" />
        </>
      ) : null}
      <circle r={level === 9 ? 15 : level === 6 ? 18.5 : 17} fill={fill} />
      {level === 10 ? <path d={RABBIT} fill="#C98F3D" /> : <path d={CRATERS} fill={dark} fillOpacity=".7" />}
      {level === 7 ? <path d="M0-14c-3-1-6-.5-9-3 3-2.5 6-2 7.5-1L0-22.5l1.5 4.5c1.5-1 4.5-1.5 7.5 1-3 2.5-6 2-9 3Z" fill="#8CC474" /> : null}
    </>
  );
}

export const MoonFace = ({ level }: { level: number }) => (
  <svg viewBox="-24 -24 48 48" {...svg}>
    {face(level)}
  </svg>
);

/* ---- small pictures for cards, where there aren't enough photos ---- */

const CAT = "M-13.5-17.5-4-11c2.5-.6 5.5-.6 8 0l9.5-6.5C15-11 16-5 15.5 1 15 9.5 8 14 0 14S-15 9.5-15.5 1C-16-5-15-11-13.5-17.5Z";
const PICTURES: [name: string, drawing: React.ReactNode][] = [
  [
    "cat",
    <>
      <path d={CAT} fill="#FAC775" stroke="#D98F1E" strokeWidth="1.5" />
      <path d="M-11.5-12.5l4 3.5-4.5 4ZM11.5-12.5l-4 3.5 4.5 4Z" fill="#ED93B1" />
      <path d="M-8.5 0q2.5-3 5 0M3.5 0q2.5-3 5 0" stroke="#72243E" strokeWidth="1.7" />
      <path d="M-1.8 4h3.6L0 6Z" fill="#D4537E" />
      <path d="M0 6c0 2.5-3.5 2.5-4 .6M0 6c0 2.5 3.5 2.5 4 .6" stroke="#993556" strokeWidth="1.3" />
    </>,
  ],
  ["moon", <path key="m" d="M7-17A17.5 17.5 0 1 0 17 8 14.5 14.5 0 0 1 7-17Z" fill="#FFD98B" stroke="#E0A33A" strokeWidth="1.5" />],
  [
    "flower",
    <>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cy="-10.5" rx="7" ry="8.5" transform={`rotate(${a})`} fill="#F4A8C1" stroke="#D4537E" strokeWidth="1.3" />
      ))}
      <circle r="5.5" fill="#FFC94F" stroke="#D98F1E" strokeWidth="1.3" />
    </>,
  ],
  ["heart", <path key="h" d="M0 16C-22 1-16-15-7-15-2.5-15 0-11.5 0-9.5 0-11.5 2.5-15 7-15 16-15 22 1 0 16Z" fill="#E9577F" stroke="#B93360" strokeWidth="1.5" />],
  [
    "cloud",
    <>
      <path d="M-12 4a7.5 7.5 0 0 1 1.5-14.8A10.5 10.5 0 0 1 9-10a7 7 0 0 1 3.5 14Z" fill="#DDEFFA" stroke="#6FA9CC" strokeWidth="1.5" />
      <path d="M-8 9.5l-1.5 4M0 9.5l-1.5 4M8 9.5l-1.5 4" stroke="#6FA9CC" strokeWidth="2.2" />
    </>,
  ],
  [
    "leaf",
    <>
      <path d="M-13 13C-16-6-3-16 15-16 17 4 6 16-13 13Z" fill="#9CCB84" stroke="#5E9A45" strokeWidth="1.5" />
      <path d="M-17 17C-9 5-2-2 8-9" stroke="#5E9A45" strokeWidth="1.6" />
    </>,
  ],
];
export const DRAWN = [...SWEETS, ...PICTURES.map(([name]) => name)];

/** One of the twelve in `DRAWN`. */
export const Drawn = ({ which }: { which: number }) => (
  <svg viewBox="-27 -27 54 54" {...svg}>
    {which < SHAPES.length ? SHAPES[which] : PICTURES[which - SHAPES.length][1]}
  </svg>
);
