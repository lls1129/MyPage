// Small drawings for the tops of pages and for pages with nothing on them
// yet. All of their colours come from the theme that's chosen.

const pink = (n: 50 | 100 | 200 | 400 | 600 | 800) => `var(--color-pink-${n})`;
const lavender = (n: 50 | 100 | 200 | 400) => `var(--color-lavender-${n})`;
const amber = (n: 100 | 400 | 600) => `var(--color-amber-${n})`;
const PAPER = "var(--mw-surface, #fff)";

function Art({ children, box = "0 0 200 150" }: { children: React.ReactNode; box?: string }) {
  return (
    <svg viewBox={box} aria-hidden className="block h-auto w-full" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

const Spark = ({ x, y, r, fill = amber(400) }: { x: number; y: number; r: number; fill?: string }) => (
  <path d={`M0-${r}Q${r * 0.18}-${r * 0.18} ${r} 0 ${r * 0.18} ${r * 0.18} 0 ${r}-${r * 0.18} ${r * 0.18}-${r} 0-${r * 0.18}-${r * 0.18} 0-${r}Z`} transform={`translate(${x} ${y})`} fill={fill} />
);
const HEART = "M0 11C-15-1-10.5-11-4.5-11-1.5-11 0-8 0-6.5 0-8 1.5-11 4.5-11 10.5-11 15-1 0 11Z";
const Flower = ({ x, y, r = 5, petals = pink(200), middle = amber(400) }: { x: number; y: number; r?: number; petals?: string; middle?: string }) => (
  <g transform={`translate(${x} ${y})`}>
    {[0, 72, 144, 216, 288].map((a) => (
      <circle key={a} cy={-r} r={r * 0.82} transform={`rotate(${a})`} fill={petals} />
    ))}
    <circle r={r * 0.62} fill={middle} />
  </g>
);

const Peg = ({ x }: { x: number }) => <rect x={x - 3.5} y="-9" width="7" height="15" rx="2" fill={amber(100)} stroke={amber(400)} strokeWidth="1.5" />;
const Print = ({ at, w, children }: { at: string; w: number; children: React.ReactNode }) => (
  <g transform={at}>
    <rect width={w} height={w * 1.22} rx="4" fill={PAPER} stroke={pink(200)} />
    {children}
    <Peg x={w / 2} />
  </g>
);

/** Prints on a line. */
export const Prints = () => (
  <Art>
    <path d="M2 24C48 46 152 48 198 17" stroke={lavender(200)} />
    <Print at="translate(13 37) rotate(-5)" w={50}>
      <rect x="5" y="5" width="40" height="40" rx="2" fill={lavender(100)} />
      <circle cx="33" cy="16" r="5.5" fill={amber(100)} />
      <path d="M5 41 18 23l9 11 6-6 12 13v2a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z" fill={lavender(400)} />
    </Print>
    <Print at="translate(73 44) rotate(2)" w={56}>
      <rect x="5" y="5" width="46" height="46" rx="2" fill={pink(100)} />
      <path d="M15 19l8 6c3-.8 7-.8 10 0l8-6c1.5 5 2 9 1.5 14-.8 7-6 11-14.5 11s-13.7-4-14.5-11c-.5-5 0-9 1.5-14Z" fill={PAPER} />
      <path d="M21 32q2.5-3 5 0M30 32q2.5-3 5 0" stroke={pink(600)} />
      <path d="M26.5 37h3l-1.5 2Z" fill={pink(400)} />
    </Print>
    <Print at="translate(139 35) rotate(7)" w={50}>
      <rect x="5" y="5" width="40" height="40" rx="2" fill={amber(100)} fillOpacity=".55" />
      <path d="M25 45V27" stroke={lavender(400)} />
      <Flower x={25} y={22} r={6.5} petals={pink(400)} />
    </Print>
    <Spark x={68} y={124} r={6} />
    <Spark x={135} y={128} r={4} fill={pink(200)} />
  </Art>
);

/** An open notebook. */
export const Notebook = () => (
  <Art>
    <path d="M100 52C80 40 44 40 18 48v80c26-8 62-8 82 4 20-12 56-12 82-4V48c-26-8-62-8-82 4Z" fill={pink(100)} stroke={pink(400)} />
    <path d="M100 48C82 36 48 35 27 41v78c21-5 55-4 73 8 18-12 52-13 73-8V41c-21-6-55-5-73 7Z" fill={PAPER} stroke={pink(200)} />
    <path d="M100 48v79" stroke={pink(200)} />
    <path d="M39 58c16-3 34-2 48 3M39 72c16-3 34-2 48 3M39 86c16-3 34-2 48 3M39 100c11-2 21-2 31 0M113 90c14-5 30-6 45-4M113 104c10-3.5 21-5 31-5" stroke={lavender(200)} strokeWidth="2.5" />
    <Flower x={134} y={65} r={6.5} />
    <path d="M88 33v26l5-4.5L98 60V36" fill={pink(400)} />
    <g transform="translate(149 99) rotate(33)">
      <path d="M0 0-6-14V-66H6V-14Z" fill={amber(100)} stroke={amber(400)} />
      <path d="M0 0-2.5-6h5Z" fill={pink(800)} />
      <path d="M0-14v-52" stroke={amber(400)} strokeWidth="1.5" />
      <path d="M-6-66v-6a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v6Z" fill={pink(200)} stroke={pink(400)} />
    </g>
    <Spark x={38} y={22} r={6} />
    <Spark x={60} y={14} r={3.5} fill={pink(200)} />
  </Art>
);

/** Something warm to eat. */
export const Bowl = () => (
  <Art>
    <ellipse cx="100" cy="139" rx="58" ry="5" fill={pink(100)} fillOpacity=".7" />
    <path d="M68 42c-6-7 6-12 0-20M98 36c-6-7 6-12 0-20M126 42c-5-6 5-11 0-18" stroke={lavender(200)} strokeWidth="3" />
    <path d="M132 72 178 26M141 75l47-41" stroke={amber(600)} strokeWidth="5" />
    <ellipse cx="100" cy="74" rx="66" ry="16" fill={amber(100)} stroke={pink(400)} />
    <path d="M44 76c7-7 13 5 20-1M50 82c9-6 16 5 25 0s15 5 23 1M86 86c8-4 15 3 22-1M140 80c5-4 9 1 13-2" stroke={amber(400)} />
    <ellipse cx="124" cy="73" rx="16" ry="9" fill={PAPER} stroke={amber(400)} />
    <ellipse cx="124" cy="73" rx="7.5" ry="4.5" fill={amber(400)} />
    <ellipse cx="80" cy="68" rx="13" ry="7.5" fill={PAPER} stroke={pink(400)} />
    <path d="M74 69c0-4 9-5 10-1 0 3-6 3-6 .5" stroke={pink(400)} />
    <circle cx="100" cy="66" r="2.5" fill={lavender(400)} />
    <circle cx="106" cy="81" r="2.5" fill={lavender(400)} />
    <circle cx="62" cy="67" r="2" fill={lavender(400)} />
    <path d="M34 74c2 35 26 57 66 57s64-22 66-57c-6 9-32 16-66 16s-60-7-66-16Z" fill={pink(200)} stroke={pink(400)} />
    <path d="M45 101c14 8 32 12 55 12s41-4 55-12" stroke={PAPER} strokeWidth="4.5" strokeDasharray=".1 10" />
    <path d="M78 130v6h44v-6" fill={pink(200)} stroke={pink(400)} />
  </Art>
);

const CAT_HEAD = "M-24-35-7-22C-3-23 3-23 7-22L24-35c2 11 4 23 3 35C26 16 14 24 0 24S-26 16-27 0c-1-12 1-24 3-35Z";
const Ears = () => <path d="M-20-26l7 6-8 7ZM20-26l-7 6 8 7Z" fill={pink(200)} />;
const Muzzle = () => (
  <>
    <path d="M-3 7h6L0 10.5Z" fill={pink(400)} />
    <path d="M0 10.5c0 4-6 4-7 1M0 10.5c0 4 6 4 7 1" stroke={pink(600)} strokeWidth="1.6" />
  </>
);

/** A cat and its ball of wool. */
export const Cat = () => (
  <Art>
    <ellipse cx="100" cy="137" rx="86" ry="6" fill={pink(100)} fillOpacity=".7" />
    <path d="M112 126c20 6 36-8 29-26-3-8-12-7-13 0" stroke={amber(400)} strokeWidth="12" />
    <path d="M112 126c20 6 36-8 29-26-3-8-12-7-13 0" stroke={amber(100)} strokeWidth="8.5" />
    <path d="M66 74c-12 14-16 40-12 60h60c4-20 0-46-12-60Z" fill={amber(100)} stroke={amber(400)} />
    <path d="M73 79c2 15 20 15 22 0Z" fill={PAPER} />
    <path d="M76 134v-22M92 134v-22" stroke={amber(400)} />
    <g transform="translate(84 52)">
      <path d={CAT_HEAD} fill={amber(100)} stroke={amber(400)} />
      <Ears />
      <path d="M-6-18v6M0-19v8M6-18v6" stroke={amber(400)} />
      <path d="M-14 0q4-5 8 0M6 0q4-5 8 0" stroke={pink(800)} />
      <Muzzle />
      <path d="M-27 4l-10-2M-27 9l-10 2M27 4l10-2M27 9l10 2" stroke={amber(400)} strokeWidth="1.5" />
    </g>
    <path d="M66 76c10 7 26 7 36 0" stroke={pink(400)} strokeWidth="4.5" />
    <circle cx="84" cy="84" r="4.5" fill={amber(400)} />
    <path d="M150 126c-10 9-22 4-30 8" stroke={lavender(400)} />
    <circle cx="166" cy="115" r="19" fill={lavender(100)} stroke={lavender(400)} />
    <path d="M150 106c10-5 22-5 31 2M147 116c12-5 25-4 37 3M158 98c-4 10-3 23 4 35M172 97c3 10 3 23-2 36" stroke={lavender(400)} strokeWidth="1.5" />
    {[
      [26, 104, -16],
      [18, 78, 10],
      [34, 54, -6],
    ].map(([x, y, a]) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(${a})`} fill={pink(200)}>
        <ellipse cy="3" rx="5" ry="4" />
        <circle cx="-6" cy="-3" r="2" />
        <circle cx="-2.2" cy="-6" r="2" />
        <circle cx="2.2" cy="-6" r="2" />
        <circle cx="6" cy="-3" r="2" />
      </g>
    ))}
  </Art>
);

/** For pages with nothing on them yet: whoever lives here is asleep. */
export const SleepingCat = () => (
  <Art box="0 0 220 140">
    <path d="M28 98c-10 4-10 22 0 26 24 9 140 9 164 0 10-4 10-22 0-26-24-7-140-7-164 0Z" fill={lavender(100)} stroke={lavender(400)} />
    <path d="M30 112c30 7 130 7 160 0" stroke={lavender(200)} strokeDasharray="1 7" strokeWidth="2.5" />
    <path d="M56 104c-8-38 22-62 62-60 38 2 62 28 56 60-30 7-88 7-118 0Z" fill={amber(100)} stroke={amber(400)} />
    <path d="M112 45v11M125 46l-2 11M138 51l-4 10" stroke={amber(400)} />
    <path d="M172 100c-10 12-46 13-74 5" stroke={amber(400)} strokeWidth="13" />
    <path d="M172 100c-10 12-46 13-74 5" stroke={amber(100)} strokeWidth="9.5" />
    <g transform="translate(66 84) rotate(-7)">
      <path d={CAT_HEAD} fill={amber(100)} stroke={amber(400)} />
      <Ears />
      <path d="M-6-18v6M0-19v8M6-18v6" stroke={amber(400)} />
      <path d="M-14-1q4 4 8 0M6-1q4 4 8 0" stroke={pink(800)} />
      <Muzzle />
    </g>
    <g className="font-script" fill={lavender(400)}>
      <text x="92" y="42" fontSize="15">z</text>
      <text x="102" y="29" fontSize="20">z</text>
      <text x="115" y="16" fontSize="25">z</text>
    </g>
  </Art>
);

/** For addresses that lead nowhere. */
export const MoonCat = () => (
  <Art box="0 0 220 190">
    <defs>
      <radialGradient id="moon-cat-sky" cx=".5" cy=".35" r=".75">
        <stop offset="0" stopColor="#3A327F" />
        <stop offset="1" stopColor="#120F33" />
      </radialGradient>
    </defs>
    <circle cx="110" cy="95" r="88" fill="url(#moon-cat-sky)" />
    <path d="M36 142a88 88 0 0 0 148 0c-10-8-22-6-28 1-8-11-24-10-30-1-9-12-28-11-35 1-8-9-20-8-26 0-8-8-20-8-29-1Z" fill="#CECBF6" fillOpacity=".28" />
    <path d="M118 34A56 56 0 1 0 152 118 45 45 0 1 1 118 34Z" fill="#FFE9BF" stroke="#FAC775" />
    <circle cx="66" cy="92" r="6" fill="#FAC775" fillOpacity=".45" />
    <circle cx="82" cy="122" r="4" fill="#FAC775" fillOpacity=".45" />
    <circle cx="79" cy="66" r="3.5" fill="#FAC775" fillOpacity=".45" />
    {/* The cat, from behind, fishing for stars. */}
    <path d="M112 128c-9 15-1 26-11 32" stroke="#F4C0D1" strokeWidth="6" />
    <path d="M107 130c-3-16 2-28 13-28s17 12 14 27c-8 4-19 5-27 1Z" fill="#F4C0D1" />
    <path d="M108 82l6 5c4-1.5 8-1.5 12 0l6-5c1.5 6 2 10 1 15-1 7-6 10-13 10s-12-3-13-10c-.8-5-.5-9 1-15Z" fill="#F4C0D1" />
    <path d="M131 112 168 72" stroke="#ED93B1" strokeWidth="2.5" />
    <path d="M168 72c3 14 1 24 2 34" stroke="#CECBF6" strokeWidth="1.2" />
    <Spark x={170} y={114} r={9} fill="#FAC775" />
    <Spark x={56} y={42} r={5} fill="#FFFAF3" />
    <Spark x={150} y={38} r={6} fill="#FFFAF3" />
    <Spark x={128} y={62} r={3.5} fill="#F4C0D1" />
    {[
      [92, 24],
      [178, 96],
      [40, 74],
      [36, 110],
      [140, 80],
      [172, 56],
      [120, 18],
    ].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="1.3" fill="#FFFAF3" fillOpacity=".8" />
    ))}
  </Art>
);

/** A telescope, looking at a star. */
export const Telescope = () => (
  <Art>
    <ellipse cx="92" cy="140" rx="46" ry="5" fill={lavender(100)} fillOpacity=".7" />
    <path d="M92 92 66 138M92 92l26 46M92 92v42" stroke={lavender(400)} strokeWidth="4" />
    <g transform="translate(92 84) rotate(-31)">
      <rect x="-70" y="-7" width="18" height="14" rx="3" fill={lavender(200)} stroke={lavender(400)} />
      <rect x="-54" y="-13" width="92" height="26" rx="5" fill={lavender(100)} stroke={lavender(400)} />
      <path d="M-46-6H28" stroke={PAPER} strokeWidth="4" />
      <rect x="-22" y="-13" width="9" height="26" fill={pink(200)} stroke={pink(400)} />
      <rect x="34" y="-17" width="24" height="34" rx="5" fill={lavender(200)} stroke={lavender(400)} />
      <path d="M58-13c4 7 4 19 0 26" stroke={amber(400)} strokeWidth="3" />
      <path d="M-36-13v-7M-6-13v-7" stroke={lavender(400)} />
      <rect x="-44" y="-28" width="46" height="9" rx="4.5" fill={pink(100)} stroke={pink(400)} />
    </g>
    <circle cx="92" cy="90" r="8" fill={amber(100)} stroke={amber(400)} />
    <Spark x={172} y={26} r={14} />
    <Spark x={190} y={52} r={5} fill={pink(200)} />
    <Spark x={146} y={14} r={5} fill={lavender(400)} />
    <path d="M40 18a16 16 0 1 0 12 27 13 13 0 1 1-12-27Z" fill={amber(100)} stroke={amber(400)} />
  </Art>
);

/** A folded map with a way on it. */
export const FoldedMap = () => (
  <Art>
    <path d="M22 50 72 36l54 14 52-14v82l-52 14-54-14-50 14Z" fill={PAPER} stroke={lavender(400)} />
    <path d="M72 36l54 14v82l-54-14Z" fill={lavender(50)} />
    <path d="M34 60c10-6 22 0 20 10s-14 6-20 14c-2-8-4-18 0-24ZM84 92c12-6 30 2 28 12s-22 6-28-2c-3-4-3-8 0-10ZM138 62c8-8 26-10 30-2s-8 14-18 14-18-4-12-12Z" fill={pink(100)} />
    <path d="M72 36v82M126 50v82" stroke={lavender(200)} />
    <path d="M22 50 72 36l54 14 52-14v82l-52 14-54-14-50 14Z" stroke={lavender(400)} />
    <path d="M42 112c12-22 30-6 46-22s18-26 34-14 18 8 28-10" stroke={pink(400)} strokeWidth="3" strokeDasharray=".1 7.5" />
    <path d="M152 64c-10-13-15-20-15-28a15 15 0 1 1 30 0c0 8-5 15-15 28Z" fill={pink(200)} stroke={pink(400)} />
    <circle cx="152" cy="36" r="5.5" fill={PAPER} />
    <circle cx="42" cy="112" r="4" fill={PAPER} stroke={pink(400)} strokeWidth="2.5" />
    <path d="M60 24 102 8 88 32l-9-5-4 9-3-11Z" fill={lavender(100)} stroke={lavender(400)} />
    <path d="M102 8 79 27" stroke={lavender(400)} strokeWidth="1.5" />
    <path d="M52 32c-8 2-14 1-19-4" stroke={lavender(200)} strokeDasharray="3 5" />
  </Art>
);

/** A crystal ball. */
export const CrystalBall = () => (
  <Art>
    <defs>
      <radialGradient id="crystal-ball" cx=".36" cy=".3" r=".8">
        <stop offset="0" stopColor="var(--mw-surface, #fff)" />
        <stop offset=".45" stopColor="var(--color-lavender-100)" />
        <stop offset="1" stopColor="var(--color-pink-200)" />
      </radialGradient>
    </defs>
    <ellipse cx="100" cy="140" rx="54" ry="5" fill={lavender(100)} fillOpacity=".7" />
    <path d="M66 116c8-7 60-7 68 0l8 20H58Z" fill={amber(100)} stroke={amber(400)} />
    <path d="M64 126h72" stroke={amber(400)} strokeWidth="1.5" />
    <circle cx="100" cy="70" r="46" fill="url(#crystal-ball)" stroke={lavender(400)} />
    <path d="M62 86c12-9 22 4 34-3s16-13 27-6 15 2 21-2a46 46 0 0 1-82 11Z" fill={pink(400)} fillOpacity=".28" />
    <path d="M110 42a18 18 0 1 0 10 31 15 15 0 1 1-10-31Z" fill={amber(100)} stroke={amber(400)} />
    <Spark x={122} y={55} r={6} />
    <Spark x={82} y={58} r={4} fill={pink(400)} />
    <Spark x={90} y={88} r={3} fill={lavender(400)} />
    <path d="M68 52c3-7 8-12 14-15" stroke={PAPER} strokeWidth="5" />
    <Spark x={32} y={40} r={9} />
    <Spark x={170} y={34} r={7} fill={pink(400)} />
    <Spark x={176} y={84} r={5} />
    <Spark x={24} y={88} r={5} fill={lavender(400)} />
  </Art>
);

/** Looking for something. */
export const Magnifier = () => (
  <Art>
    <g transform="translate(24 42) rotate(-9)">
      <rect width="66" height="80" rx="4" fill={PAPER} stroke={pink(200)} />
      <rect x="6" y="6" width="54" height="54" rx="2" fill={lavender(100)} />
      <circle cx="45" cy="20" r="6.5" fill={amber(100)} />
      <path d="M6 54 22 32l12 14 8-8 18 18v2a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Z" fill={lavender(400)} />
    </g>
    <path d="M144 92l28 30" stroke={amber(600)} strokeWidth="11" />
    <path d="M144 92l6 6" stroke={pink(400)} strokeWidth="11" />
    <circle cx="118" cy="62" r="36" fill={PAPER} fillOpacity=".82" stroke={pink(400)} strokeWidth="6" />
    <path d={HEART} transform="translate(118 65) scale(1.5)" fill={pink(200)} />
    <path d="M94 52c3-8 9-13 16-15" stroke={lavender(200)} strokeWidth="4" />
    <Spark x={172} y={34} r={8} />
    <Spark x={24} y={30} r={5} fill={pink(200)} />
  </Art>
);

/** Milk tea with pearls. It says hi. */
export const MilkTea = () => (
  <Art>
    <ellipse cx="108" cy="140" rx="46" ry="5" fill={pink(100)} fillOpacity=".7" />
    <path d="M121 62 133 9" stroke={pink(400)} strokeWidth="11" />
    <path d="M121 62 133 9" stroke={pink(100)} strokeWidth="7" />
    <path d="M76 54h64l-8.500 77a8 8 0 0 1-8 7h-31a8 8 0 0 1-8-7Z" fill={PAPER} stroke={pink(400)} />
    <path d="M79.500 71c7-5 11 4 19 0s12 4 19 0 12 3 19 0l-6.500 58a6 6 0 0 1-6 5.500h-32a6 6 0 0 1-6-5.500Z" fill={amber(100)} fillOpacity=".85" />
    {[[94, 126], [105, 128.5], [116, 127.5], [125, 122], [100, 117.5], [111, 118]].map(([x, y]) => (
      <circle key={x} cx={x} cy={y} r="4.800" fill={pink(800)} />
    ))}
    <path d="M94 92q3.500-4 7 0M115 92q3.500-4 7 0M104.500 97.500q3.500 3.500 7 0" stroke={pink(800)} />
    <circle cx="91" cy="99" r="4" fill={pink(200)} fillOpacity=".8" />
    <circle cx="125" cy="99" r="4" fill={pink(200)} fillOpacity=".8" />
    <rect x="70" y="45" width="76" height="12" rx="6" fill={pink(100)} stroke={pink(400)} />
    <path d="M14 38c0-13 12-22 28-22s28 9 28 22c0 6-2.500 11-7 15l6 13-15-6.500c-3.500 1-7.500 1.500-12 1.500-16 0-28-10-28-23Z" fill={PAPER} stroke={lavender(200)} />
    <text x="42" y="47" textAnchor="middle" className="font-script" fontSize="29" fontWeight="600" fill={pink(600)}>
      hi
    </text>
    <Flower x={164} y={127} r={7.5} />
    <Spark x={166} y={40} r={8} />
    <Spark x={176} y={78} r={4.5} fill={pink(200)} />
    <Spark x={48} y={96} r={5} fill={lavender(400)} />
  </Art>
);

/** Something new is growing. */
export const Sprout = () => (
  <Art>
    <ellipse cx="100" cy="140" rx="46" ry="5" fill={pink(100)} fillOpacity=".7" />
    <path d="M100 86C99 68 101 56 100 44" stroke={lavender(400)} strokeWidth="3" />
    <path d="M100 76C80 78 66 66 64 48c22 0 36 10 36 28ZM100 66c2-18 16-26 36-26-2 18-16 28-36 26Z" fill={lavender(100)} stroke={lavender(400)} />
    <path d="M100 76C92 66 82 58 72 54M100 66c8-10 18-16 28-20" stroke={lavender(400)} strokeWidth="1.5" />
    <Flower x={100} y={32} r={9.5} />
    <path d="M70 96h60l-8 40H78Z" fill={pink(200)} stroke={pink(400)} />
    <rect x="62" y="84" width="76" height="15" rx="5" fill={pink(100)} stroke={pink(400)} />
    <path d={HEART} transform="translate(100 117) scale(.75)" fill={PAPER} />
    <Spark x={42} y={34} r={7} />
    <Spark x={158} y={28} r={9} />
    <Spark x={166} y={78} r={4.5} fill={pink(200)} />
    <Spark x={34} y={78} r={4.5} fill={lavender(200)} />
  </Art>
);

/** Hearts, kept in a jar. */
export const HeartJar = () => (
  <Art>
    <ellipse cx="100" cy="140" rx="52" ry="5" fill={lavender(100)} fillOpacity=".7" />
    <path d="M70 34h60c2 8 14 10 14 24v62a16 16 0 0 1-16 16H72a16 16 0 0 1-16-16V58c0-14 12-16 14-24Z" fill={PAPER} fillOpacity=".75" stroke={lavender(400)} />
    {(
      [
        [76, 118, -14, 1.2, pink(200)],
        [102, 121, 8, 1.15, pink(400)],
        [126, 116, 20, 1.15, pink(100)],
        [88, 95, 12, 1.1, lavender(200)],
        [114, 94, -10, 1.25, pink(200)],
        [78, 75, -8, 0.9, pink(100)],
        [100, 70, 6, 1, pink(400)],
        [122, 70, 14, 0.8, lavender(200)],
      ] as [number, number, number, number, string][]
    ).map(([x, y, a, k, fill]) => (
      <path key={`${x},${y}`} d={HEART} transform={`translate(${x} ${y}) rotate(${a}) scale(${k})`} fill={fill} />
    ))}
    <path d="M65 60v50" stroke={PAPER} strokeWidth="5" />
    <rect x="64" y="18" width="72" height="17" rx="5" fill={amber(100)} stroke={amber(400)} />
    <path d="M76 18v17M88 18v17M100 18v17M112 18v17M124 18v17" stroke={amber(400)} strokeWidth="1.5" />
    <path d={HEART} transform="translate(160 40) rotate(14) scale(.8)" fill={pink(200)} />
    <Spark x={38} y={48} r={7} />
    <Spark x={172} y={76} r={4.5} fill={lavender(400)} />
  </Art>
);

/** The way in. */
export const HeartKey = () => (
  <Art box="0 0 200 110">
    <path d="M86 55h84M144 55v17M158 55v13" stroke={amber(600)} strokeWidth="14" />
    <path d="M86 55h84M144 55v17M158 55v13" stroke={amber(100)} strokeWidth="9.5" />
    <path d={HEART} transform="translate(58 57) scale(3.1)" fill={amber(100)} stroke={amber(600)} strokeWidth=".8" />
    <path d={HEART} transform="translate(58 54) scale(1.5)" fill={pink(50)} stroke={amber(600)} strokeWidth="1.5" />
    <path d="M92 48c-6-14-22-12-18-2 2 6 12 6 18 2Zm0 0c8-12 22-7 17 2-3 6-12 3-17-2Zm0 0c-2 12-7 20-14 26M92 48c4 12 10 18 18 22" fill={pink(200)} stroke={pink(400)} />
    <Spark x={158} y={24} r={8} />
    <Spark x={180} y={88} r={5} fill={pink(200)} />
    <Spark x={22} y={16} r={5} fill={lavender(400)} />
  </Art>
);

/** A cassette, humming to itself. */
export const Cassette = () => (
  <Art>
    <ellipse cx="100" cy="137" rx="72" ry="5" fill={pink(100)} />
    <g transform="rotate(-4 100 84)">
      <rect x="30" y="40" width="140" height="90" rx="12" fill={pink(200)} stroke={pink(400)} />
      <rect x="42" y="50" width="116" height="54" rx="7" fill={PAPER} stroke={pink(400)} />
      <path d="M52 61h70" stroke={lavender(200)} />
      <path d={HEART} transform="translate(140 61) scale(.6)" fill={pink(400)} />
      <rect x="62" y="70" width="76" height="26" rx="13" fill={lavender(100)} stroke={lavender(400)} />
      {[76, 124].map((x) => (
        <g key={x} transform={`translate(${x} 83)`}>
          <circle r="8.5" fill={PAPER} stroke={lavender(400)} />
          <path d="M0-4.5v2.5M0 2v2.5M-4.5 0h2.5M2 0h2.5" stroke={lavender(400)} />
        </g>
      ))}
      <path d="M62 130l7-15h62l7 15" fill={pink(100)} stroke={pink(400)} />
      <path d="M84 123h.1M116 123h.1" stroke={pink(400)} strokeWidth="4" />
    </g>
    <path d="M152 34V14l16-4v19" stroke={lavender(400)} />
    <circle cx="148" cy="34" r="4.5" fill={lavender(400)} />
    <circle cx="164" cy="29" r="4.5" fill={lavender(400)} />
    <Spark x={36} y={24} r={7} />
  </Art>
);

/** Two letters, one of them open, with a heart. */
export const Letters = () => (
  <Art>
    <ellipse cx="100" cy="136" rx="70" ry="5" fill={pink(100)} />
    <g transform="rotate(-8 74 84)">
      <rect x="26" y="52" width="96" height="66" rx="8" fill={lavender(100)} stroke={lavender(400)} />
      <path d="M29 56l41 32a7 7 0 0 0 8 0l41-32" stroke={lavender(400)} />
    </g>
    <g transform="rotate(7 130 88)">
      <path d="M82 66l48-32 48 32v58a7 7 0 0 1-7 7H89a7 7 0 0 1-7-7Z" fill={pink(100)} stroke={pink(400)} />
      <path d="M93 42h74v56l-37 20-37-20Z" fill={PAPER} stroke={pink(200)} />
      <path d={HEART} transform="translate(130 64)" fill={pink(400)} />
      <path d="M106 86h48" stroke={pink(200)} />
      <path d="M82 68l44 34a7 7 0 0 0 8 0l44-34v56a7 7 0 0 1-7 7H89a7 7 0 0 1-7-7Z" fill={pink(50)} stroke={pink(400)} />
    </g>
    <Spark x={48} y={32} r={8} />
    <Spark x={184} y={28} r={5} fill={lavender(400)} />
  </Art>
);

/** Something to play with: a little console with a cat in it. */
export const Playroom = () => (
  <Art>
    <ellipse cx="100" cy="139" rx="66" ry="5" fill={pink(100)} fillOpacity=".7" />
    <g transform="rotate(-5 100 78)">
      <rect x="52" y="18" width="96" height="118" rx="20" fill={pink(200)} stroke={pink(400)} />
      <rect x="62" y="28" width="76" height="58" rx="10" fill={lavender(400)} stroke={pink(400)} />
      <path d="M62 74c18-10 34-6 48-2s20 2 28-2v6a10 10 0 0 1-10 10H72a10 10 0 0 1-10-10Z" fill={lavender(200)} />
      <circle cx="122" cy="42" r="6.5" fill={amber(100)} />
      <g transform="translate(94 63) scale(.62)">
        <path d={CAT_HEAD} fill={amber(100)} stroke={amber(400)} strokeWidth="3" />
        <Ears />
        <path d="M-14 0q4-5 8 0M6 0q4-5 8 0" stroke={pink(800)} strokeWidth="2.6" />
        <Muzzle />
      </g>
      <path d="M71 101h7v-7h8v7h7v8h-7v7h-8v-7h-7Z" fill={PAPER} stroke={pink(400)} />
      <path d={HEART} transform="translate(112 112) scale(.62)" fill={amber(400)} />
      <path d={HEART} transform="translate(128 101) scale(.62)" fill={amber(400)} />
      <path d="M88 126h9M103 126h9" stroke={pink(400)} strokeWidth="3" />
    </g>
    <Spark x={30} y={46} r={7} />
    <Spark x={174} y={62} r={8} fill={pink(200)} />
    <Spark x={164} y={26} r={4.5} />
    <Spark x={38} y={104} r={4.5} fill={lavender(200)} />
  </Art>
);

/** Somebody's about to take a picture: a camera with a cat's ears. */
export const PhotoBooth = () => (
  <Art>
    <ellipse cx="100" cy="139" rx="62" ry="5" fill={pink(100)} fillOpacity=".7" />
    <path d="M52 52 46 24c0-3 3-4 5-2l24 22M148 52l6-28c0-3-3-4-5-2l-24 22" fill={pink(200)} stroke={pink(400)} />
    <rect x="36" y="44" width="128" height="90" rx="20" fill={pink(100)} stroke={pink(400)} />
    <path d="M36 74h128" stroke={pink(400)} strokeOpacity=".5" />
    <circle cx="100" cy="93" r="32" fill={PAPER} stroke={pink(400)} />
    <circle cx="100" cy="93" r="23" fill={lavender(200)} stroke={lavender(400)} />
    <circle cx="100" cy="93" r="12" fill={lavender(400)} />
    <circle cx="92" cy="85" r="5" fill="#fff" fillOpacity=".85" />
    <rect x="48" y="54" width="20" height="11" rx="5.500" fill={amber(100)} stroke={amber(400)} />
    <circle cx="150" cy="59" r="4.500" fill={pink(400)} />
    <Heart x={62} y={112} />
    <Heart x={138} y={112} />
    <Spark x={24} y={36} r={7} />
    <Spark x={178} y={30} r={8} fill={lavender(200)} />
    <Spark x={182} y={92} r={4.500} />
    <Spark x={20} y={94} r={4.500} fill={pink(200)} />
  </Art>
);
const Heart = ({ x, y }: { x: number; y: number }) => <path d={HEART} transform={`translate(${x} ${y}) scale(.5)`} fill={pink(400)} />;
