// A small picture of each game, for the cards on /games and the home page.
// Their colours come from the theme that's chosen.

import type { GameSlug } from "@/lib/games/list";
import { MoonFace, SweetPicture } from "./art";
import { BASKET, BODY, EYES, HEAD, STAR, TAIL } from "./starfall/cat";

const PINK = (n: number) => `var(--color-pink-${n})`;
const LAVENDER = (n: number) => `var(--color-lavender-${n})`;
const PAPER = "var(--mw-surface, #fff)";

const Svg = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden className="block h-full w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

const Card = ({ at, up }: { at: string; up?: boolean }) => (
  <g transform={at}>
    <rect x="-24" y="-31" width="48" height="62" rx="9" fill={up ? PAPER : PINK(200)} stroke={up ? PINK(200) : PAPER} strokeWidth="3" />
    {up ? (
      <>
        <path d="M-15-14l10 7c3-1 7-1 10 0l10-7c2 7 2.5 13 2 19C16 14 9 18 0 18S-16 14-17 5c-.5-6 0-12 2-19Z" fill="#FAC775" stroke="#D98F1E" strokeWidth="1.8" />
        <path d="M-10 3q3-4 6 0M4 3q3-4 6 0" stroke="#72243E" strokeWidth="2" />
        <path d="M-2 8h4L0 10.5Z" fill="#D4537E" />
      </>
    ) : (
      <g fill={PAPER} fillOpacity=".85">
        {[0, 72, 144, 216, 288].map((a) => (
          <circle key={a} cy="-8" r="6" transform={`rotate(${a})`} />
        ))}
        <circle r="4" fill={PINK(400)} />
      </g>
    )}
  </g>
);

const Pairs = (
  <Svg>
    <Card at="translate(52 80) rotate(-9)" />
    <Card at="translate(148 80) rotate(9)" up />
    <Card at="translate(100 72)" up />
  </Svg>
);

const PIECES = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i % 3, Math.floor(i / 3)]);
const Puzzle = (
  <Svg>
    <defs>
      {PIECES.map(([x, y], i) => (
        <clipPath key={i} id={`game-piece-${i}`}>
          <rect x={x * 38} y={y * 38} width="36" height="36" rx="5" />
        </clipPath>
      ))}
      <g id="game-scene">
        <path d="M0 0h114v114H0Z" fill={LAVENDER(200)} />
        <circle cx="80" cy="30" r="17" fill="#FFF1D2" />
        <path d="M0 74c22-18 40-12 58 0s38 8 56-6v46H0Z" fill={LAVENDER(400)} />
        <path d="M0 94c30-14 70-8 114-2v22H0Z" fill={PINK(400)} />
        <path d="M22 106V88l12-9 12 9v18Z" fill={PINK(100)} />
      </g>
    </defs>
    <rect x="37" y="12" width="126" height="126" rx="12" fill={PAPER} stroke={PINK(200)} strokeWidth="2" />
    <g transform="translate(44 19)">
      {PIECES.map(([x, y], i) => (
        // One piece is on its way.
        <g key={i} transform={i === 7 ? "translate(14 0)" : undefined}>
          <use href="#game-scene" clipPath={`url(#game-piece-${i})`} />
        </g>
      ))}
    </g>
  </Svg>
);

const TILES: [number, number, number][] = [[62, 40, 2], [100, 40, 2], [138, 40, 3], [62, 78, 4], [138, 78, 5], [62, 116, 7], [100, 116, 9], [138, 116, 10]];
const Moons = (
  <Svg>
    {[62, 100, 138].flatMap((x) => [40, 78, 116].map((y) => <rect key={`${x}${y}`} x={x - 17} y={y - 17} width="34" height="34" rx="8" fill="#FFFAF3" fillOpacity=".08" />))}
    {TILES.map(([x, y, level]) => (
      <svg key={`${x}${y}`} x={x - 15} y={y - 15} width="30" height="30">
        <MoonFace level={level} />
      </svg>
    ))}
  </Svg>
);

const DIPPER = [[30, 52], [66, 44], [90, 58], [116, 68], [122, 100], [166, 104], [170, 70]];
const Stars = (
  <Svg>
    {[[20, 100], [52, 118], [80, 22], [140, 30], [182, 40], [96, 122], [146, 126], [60, 84], [186, 128], [16, 24]].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r={i % 3 ? 1.1 : 1.7} fill="#CFCBF7" />
    ))}
    <path d={`M${DIPPER.map((p) => p.join(" ")).join("L")}L116 68`} stroke="#AFA9EC" strokeWidth="2" />
    {DIPPER.map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r={i === 3 ? 3.2 : 4.5} fill="#FFF6E0" />
    ))}
  </Svg>
);

const ROW: [number, number, number][] = [[42, 38, 2], [80, 38, 5], [118, 38, 0], [156, 38, 3], [42, 76, 0], [80, 76, 0], [118, 76, 4], [156, 76, 1], [42, 114, 3], [80, 114, 1], [118, 114, 2], [156, 114, 5]];
const Sweets = (
  <Svg>
    {ROW.map(([x, y, kind], i) => {
      // Each kind is drawn once, and then used again.
      const first = ROW.find((r) => r[2] === kind)!;
      return first === ROW[i] ? (
        <svg key={i} id={`game-sweet-${kind}`} x={x - 18} y={y - 18} width="36" height="36">
          <SweetPicture kind={kind} />
        </svg>
      ) : (
        <use key={i} href={`#game-sweet-${kind}`} x={x - first[0]} y={y - first[1]} />
      );
    })}
  </Svg>
);

const Starfall = (
  <Svg>
    <path d="M0 128c50-14 130-12 200-4v26H0Z" fill="#3C3489" />
    <g transform="translate(100 140) scale(.95)">
      {[...TAIL, ...BODY, ...HEAD, ...EYES.happy, ...BASKET].map(([d, fill, line, width], i) => (
        <path key={i} d={d} fill={fill ?? "none"} stroke={line ?? "none"} strokeWidth={width} />
      ))}
    </g>
    {[[98, 22, 13, 8], [42, 58, 11, -14], [160, 40, 12, 18], [30, 18, 7, 0], [172, 92, 8, -10]].map(([x, y, r, a]) => (
      <path key={x} d={STAR} transform={`translate(${x} ${y}) rotate(${a}) scale(${r})`} fill="#FFD36B" stroke="#E39A1E" strokeWidth=".12" />
    ))}
  </Svg>
);

/** A cat's head with a radius of about 16. */
const HEAD_LINE = "M-13.5-15.5-4-9c2.5-.6 5.5-.6 8 0l9.5-6.5C15-9 16-3 15.5 3 15 11.5 8 16 0 16S-15 11.5-15.5 3C-16-3-15-9-13.5-15.5Z";
const Head = ({ at, fur = "#FAC775", edge = "#D98F1E", eyes = "M-9 2q2.5 2.5 5 0M4 2q2.5 2.5 5 0", children }: { at: string; fur?: string; edge?: string; eyes?: string; children?: React.ReactNode }) => (
  <g transform={at}>
    <path d={HEAD_LINE} fill={fur} stroke={edge} strokeWidth="1.8" />
    <path d={eyes} stroke="#4B1528" strokeWidth="1.9" />
    {children ?? <path d="M-2 6h4L0 8.5Z" fill="#D4537E" />}
  </g>
);

const Yarn = (
  <Svg>
    {[["#E9577F", "M36 36H100V75"], ["#3C8FD6", "M36 114V75H68V114H164"], ["#EFA42A", "M132 36V75H164"]].map(([colour, d]) => (
      <g key={d}>
        <path d={d} stroke={colour} strokeWidth="11" />
        <path d={d} stroke="#fff" strokeOpacity=".5" strokeWidth="1.8" strokeDasharray="3 5" />
      </g>
    ))}
    {[["#E9577F", 36, 36], ["#3C8FD6", 36, 114], ["#EFA42A", 132, 36]].map(([colour, x, y]) => (
      <g key={y + "" + x} transform={`translate(${x} ${y})`}>
        <circle r="15" fill={colour as string} />
        <path d="M-13-7C-6-14 6-14 13-7M-13 7C-6 14 6 14 13 7M-14.5 0C-5-5 5 5 14.5 0" stroke="#fff" strokeOpacity=".7" strokeWidth="2" />
      </g>
    ))}
    <Head at="translate(100 78)" fur="#F48BAE" edge="#B93360" />
    <Head at="translate(164 114)" fur="#7DB8EE" edge="#2F78B4" />
    <Head at="translate(164 75)" fur="#FFC95E" edge="#BF7F0A" />
  </Svg>
);

const TEAS: [x: number, layers: string[]][] = [[45, ["#F58FB3", "#9CCB6B", "#B7A3EC"]], [100, ["#FFB83D", "#FFB83D", "#FFB83D", "#FFB83D"]], [155, ["#B7A3EC", "#F58FB3"]]];
const Tea = (
  <Svg>
    <path d="M0 131h200" stroke={PINK(200)} strokeWidth="5" />
    {TEAS.map(([x, layers], i) => (
      <g key={x} transform={`translate(${x} 30)`}>
        <clipPath id={`game-cup-${i}`}>
          <path d="M-21 4H21L18.5 91a7 7 0 0 1-7 7h-23a7 7 0 0 1-7-7Z" />
        </clipPath>
        <g clipPath={`url(#game-cup-${i})`}>
          <path d="M-22 0h44v100h-44Z" fill={PAPER} />
          {layers.map((l, k) => (
            <path key={k} d={`M-22 ${98 - 21 * k}h44v-21.500h-44Z`} fill={l} />
          ))}
        </g>
        <path d="M-21 4H21L18.5 91a7 7 0 0 1-7 7h-23a7 7 0 0 1-7-7Z" stroke={LAVENDER(400)} strokeWidth="2.5" />
        {i === 1 ? (
          <>
            <path d="M5-9 10-22" stroke={PINK(400)} strokeWidth="5" />
            <path d="M-20 4c0-11 8-15 20-15S20-7 20 4Z" fill={PAPER} stroke={PINK(400)} strokeWidth="2" />
            <path d="M-24 4h48" stroke={PINK(400)} strokeWidth="4" />
            <path d="M-9 48v4M9 48v4" stroke="#8F5200" strokeWidth="4" />
            <path d="M-4 57q4 4 8 0" stroke="#8F5200" strokeWidth="2.5" />
          </>
        ) : null}
      </g>
    ))}
  </Svg>
);

const LONG = "M14 116H70Q84 116 84 102V62Q84 48 98 48H146Q160 48 160 62V84";
const LongCat = (
  <Svg>
    <path d={LONG} stroke="#D98F1E" strokeWidth="26" />
    <path d={LONG} stroke="#FAC775" strokeWidth="22" />
    <path d={LONG} stroke="#EFA844" strokeWidth="15" strokeLinecap="butt" strokeDasharray="5 18" strokeDashoffset="-8" />
    <Head at="translate(160 92) scale(1.25)" eyes="M-6-1.500v2M6-1.500v2" />
    <path d="M136 124c-4-7-14-7-19-.5l-5-5c-1.5 3.5-1.5 7.5 0 11l5-5c5 6.5 15 6.5 19-.5Z" fill="#5FA9DE" stroke="#2B6FA3" strokeWidth="1.6" />
    <path d="M34 60c-3-5-10-5-13.5-.4l-3.6-3.600c-1 2.5-1 5.5 0 8l3.6-3.600C24 65 31 65 34 60Z" fill="#FFC63D" stroke="#B87A00" strokeWidth="1.4" />
  </Svg>
);

const CLOTH = ["#EE7D9F", "#7DB5EA", "#FFCB57", "#8CCBA0", "#AF9BEB", "#F6A173"];
const Quilt = (
  <Svg>
    <rect x="37" y="12" width="126" height="126" rx="10" fill={PAPER} stroke={LAVENDER(200)} strokeWidth="2" />
    {["0.112", "00.12", "3.4..", "33455", "2.4.5"].flatMap((row, y) =>
      [...row].map((c, x) =>
        c === "." ? null : (
          <g key={`${x}${y}`}>
            <rect x={42 + x * 23.5} y={17 + y * 23.5} width="22" height="22" rx="4" fill={CLOTH[+c]} />
            <rect x={44.5 + x * 23.5} y={19.5 + y * 23.5} width="17" height="17" rx="2.5" stroke="#fff" strokeWidth="1.3" strokeDasharray="2.5 2.5" />
          </g>
        )
      )
    )}
  </Svg>
);

const Naps = (
  <Svg>
    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
      const [x, y] = [34 + (i % 4) * 44, 31 + Math.floor(i / 4) * 44];
      const near = { 1: 1, 4: 1, 6: 2, 9: 1, 10: 1 }[i];
      return (
        <g key={i} transform={`translate(${x} ${y})`}>
          <rect x="-20" y="-20" width="40" height="40" rx="10" fill={near ? PAPER : i === 5 ? LAVENDER(100) : PINK(100)} stroke={near ? LAVENDER(100) : PINK(200)} strokeWidth="1.5" />
          {near ? <path d={near === 1 ? "M-4-5 1-9V9" : "M-5-5c1-6 11-6 10 1C4 1-3 4-6 9H6"} stroke={near === 1 ? "#2F7FBF" : "#3E8A3A"} strokeWidth="3.6" /> : i === 5 ? null : <circle r="3" fill={PINK(400)} />}
          {i === 5 ? <Head at="translate(0 0) scale(.98)" /> : null}
        </g>
      );
    })}
    <path d="M94 47h7l-7 8h7M106 34h9l-9 10h9" stroke={LAVENDER(600)} strokeWidth="2.2" />
  </Svg>
);

const Melody = (
  <Svg>
    {[["#A893E8", "#6B55B8", 34, 92], ["#7DB8EE", "#2F78B4", 67, 104], ["#8FD1A6", "#3D8A59", 133, 104], ["#FFC95E", "#BF7F0A", 166, 92]].map(([fur, edge, x, y]) => (
      <Head key={x} at={`translate(${x} ${y})`} fur={fur as string} edge={edge as string} eyes="M-6-1.500v2M6-1.500v2" />
    ))}
    <Head at="translate(100 90) scale(1.5)" fur="#F48BAE" edge="#B93360" eyes="M-9 0q2.5-3 5 0M4 0q2.5-3 5 0">
      <ellipse cy="7.5" rx="3.2" ry="4" fill="#8C1D40" />
    </Head>
    <g stroke={LAVENDER(600)} strokeWidth="3.5">
      <path d="M61 52V30l16-4v22" />
      <path d="M135 44V22M135 22q9 2 9 10" />
    </g>
    <g fill={LAVENDER(600)}>
      <ellipse cx="57" cy="53" rx="5" ry="4" />
      <ellipse cx="73" cy="49" rx="5" ry="4" />
      <ellipse cx="131" cy="45" rx="5" ry="4" />
    </g>
  </Svg>
);

const NIGHT = "theme-keep bg-[radial-gradient(circle_at_50%_30%,#2B2468,#12102F)]";
export const PICTURES: Record<GameSlug, { picture: React.ReactNode; behind: string }> = {
  pairs: { picture: Pairs, behind: "bg-[radial-gradient(circle_at_50%_35%,var(--color-lavender-50),var(--color-lavender-100))]" },
  puzzle: { picture: Puzzle, behind: "bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--color-amber-100)_16%,var(--mw-surface,#fff)),color-mix(in_oklab,var(--color-amber-100)_60%,var(--mw-surface,#fff)))]" },
  moons: { picture: Moons, behind: NIGHT },
  yarn: { picture: Yarn, behind: "bg-[radial-gradient(circle_at_50%_35%,var(--color-lavender-50),var(--color-lavender-100))]" },
  tea: { picture: Tea, behind: "bg-[radial-gradient(circle_at_50%_35%,var(--color-pink-50),var(--color-pink-100))]" },
  longcat: { picture: LongCat, behind: "theme-keep bg-[radial-gradient(circle_at_50%_35%,#EEF6E8,#D3E6C6)]" },
  quilt: { picture: Quilt, behind: "bg-[radial-gradient(circle_at_50%_35%,var(--color-lavender-50),var(--color-lavender-100))]" },
  naps: { picture: Naps, behind: "bg-[radial-gradient(circle_at_50%_35%,var(--color-pink-50),var(--color-pink-100))]" },
  melody: { picture: Melody, behind: "bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--color-amber-100)_16%,var(--mw-surface,#fff)),color-mix(in_oklab,var(--color-amber-100)_60%,var(--mw-surface,#fff)))]" },
  stars: { picture: Stars, behind: NIGHT },
  sweets: { picture: Sweets, behind: "bg-[radial-gradient(circle_at_50%_35%,var(--color-pink-50),var(--color-pink-100))]" },
  starfall: { picture: Starfall, behind: NIGHT },
};
