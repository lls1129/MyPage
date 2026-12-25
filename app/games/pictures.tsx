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

const NIGHT = "theme-keep bg-[radial-gradient(circle_at_50%_30%,#2B2468,#12102F)]";
export const PICTURES: Record<GameSlug, { picture: React.ReactNode; behind: string }> = {
  pairs: { picture: Pairs, behind: "bg-[radial-gradient(circle_at_50%_35%,var(--color-lavender-50),var(--color-lavender-100))]" },
  puzzle: { picture: Puzzle, behind: "bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--color-amber-100)_16%,var(--mw-surface,#fff)),color-mix(in_oklab,var(--color-amber-100)_60%,var(--mw-surface,#fff)))]" },
  moons: { picture: Moons, behind: NIGHT },
  stars: { picture: Stars, behind: NIGHT },
  sweets: { picture: Sweets, behind: "bg-[radial-gradient(circle_at_50%_35%,var(--color-pink-50),var(--color-pink-100))]" },
  starfall: { picture: Starfall, behind: NIGHT },
};
