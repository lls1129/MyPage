import { COLORS, type Color, type Shape } from "@/lib/wishes";

const INK = "#4B1528";
/** A small sleepy face, 0 0 between the eyes. */
const Face = ({ y = 0, x = 0 }: { y?: number; x?: number }) => (
  <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth="1.5" strokeLinecap="round" fill="none">
    <path d="M-8 0q2 2.2 4 0M4 0q2 2.2 4 0M-2 3.6q2 2.2 4 0" />
    <g stroke="none" fill="#E9577F" fillOpacity=".38">
      <circle cx="-9.5" cy="4" r="2.3" />
      <circle cx="9.5" cy="4" r="2.3" />
    </g>
  </g>
);

/** What a wish looks like in the sky: 64 wide, 80 high, 0 0 in the middle. */
export function Light({ shape, color, className = "", glow = true }: { shape: Shape; color: Color; className?: string; glow?: boolean }) {
  const [paper, line] = COLORS[color];
  return (
    <svg viewBox="-32 -40 64 80" aria-hidden className={className} style={glow ? { background: `radial-gradient(closest-side, ${paper}66, ${paper}22 62%, transparent)` } : undefined} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {shape === "lantern" ? (
        <>
          <path d="M0-34v8M0 22v9M-3 31l-1.5 6M0 31v7M3 31l1.5 6" stroke={line} strokeWidth="1.6" />
          <path d="M0-24C15-24 21-13 21-1S15 21 0 21-21 11-21-1-15-24 0-24Z" fill={paper} stroke={line} strokeWidth="1.8" />
          <path d="M-9-22.5C-14-11-14 9-9 19.5M9-22.5C14-11 14 9 9 19.5" stroke={line} strokeOpacity=".35" strokeWidth="1.3" />
          <rect x="-9" y="-27.5" width="18" height="5" rx="2" fill={line} />
          <rect x="-9" y="18.5" width="18" height="5" rx="2" fill={line} />
          <Face y={-2} />
        </>
      ) : null}
      {shape === "star" ? (
        <>
          <path d="M0-24c2.6 0 3.9 2.2 5 4.5l3.6 7.3 8.1 1.2c2.5.400 5 .9 5.8 3.3.800 2.5-.9 4.3-2.7 6.1l-5.9 5.7 1.4 8c.4 2.5.800 5-1.3 6.5-2.1 1.5-4.3.400-6.6-.8L0 14l-7.4 3.8c-2.3 1.2-4.5 2.3-6.6.800-2.1-1.5-1.7-4-1.3-6.5l1.4-8-5.9-5.7c-1.8-1.8-3.5-3.6-2.7-6.1.8-2.4 3.3-2.9 5.8-3.3l8.1-1.2 3.6-7.3c1.1-2.3 2.4-4.5 5-4.5Z" transform="translate(0 3)" fill={paper} stroke={line} strokeWidth="1.8" />
          <Face y={0} />
        </>
      ) : null}
      {shape === "moon" ? (
        <>
          <path d="M9-23A23.5 23.5 0 1 0 21 13.5 19.5 19.5 0 0 1 9-23Z" fill={paper} stroke={line} strokeWidth="1.8" />
          <path d="M-12.5 1q2.2 2.4 4.4 0M-5.5 7.5q-1.5 2.5-4 2" stroke={INK} strokeWidth="1.5" />
          <circle cx="-14.5" cy="6" r="2.3" fill="#E9577F" fillOpacity=".38" />
          <path d="M16-14l1.3 3.2L20.5-9.5 17.3-8.2 16-5 14.7-8.2 11.5-9.5 14.7-10.8Z" fill="#FFF1D2" />
        </>
      ) : null}
      {shape === "crane" ? (
        <g stroke={line} strokeWidth="1.6">
          <path d="M-4 10L-27-9-12 16Z" fill={paper} />
          <path d="M4 8L25-13 27-7 14 15Z" fill={paper} />
          <path d="M25-13L31-8.5 27-7Z" fill={line} />
          <path d="M-12 16L0 25 14 15 4 8-4 10Z" fill={paper} />
          <path d="M-4 10C-12-6-9-20-3-28 1-16 6-6 4 8Z" fill={paper} />
          <path d="M-3-28C-1-14 0-2-4 10" strokeOpacity=".45" />
          <path d="M0 25L0 14" strokeOpacity=".45" />
        </g>
      ) : null}
      {shape === "heart" ? (
        <>
          <path d="M0 18c-3 5 4 7 1 12s2 5 0 8" stroke={line} strokeWidth="1.4" />
          <path d="M0 18C-13 9-22 1-22-10.5-22-18-17-23-11-23c5 0 9 3 11 7.5C2-20 6-23 11-23c6 0 11 5 11 12.5C22 1 13 9 0 18Z" fill={paper} stroke={line} strokeWidth="1.8" />
          <path d="M-16-13q1-4.5 4.5-5.5" stroke="#fff" strokeOpacity=".8" strokeWidth="2.2" />
          <Face y={-6} />
        </>
      ) : null}
    </svg>
  );
}

/** Behind the wishes: stars far away, hills, and a small house with a light on. */
export const Night = ({ house = true }: { house?: boolean }) => (
  <div aria-hidden className="absolute inset-0 overflow-hidden rounded-[inherit] bg-[linear-gradient(#0F0D2E,#2B2468_62%,#6357B8)]">
    {[[6, 12], [13, 34], [18, 8], [24, 52], [31, 20], [37, 5], [44, 40], [52, 14], [58, 60], [63, 28], [69, 7], [76, 46], [82, 18], [88, 36], [94, 9], [97, 55], [3, 62], [48, 70], [71, 66], [29, 72]].map(([x, y], i) => (
      <span key={x} className="absolute rounded-full bg-[#FFF6E0]" style={{ left: `${x}%`, top: `${y}%`, width: 2 + (i % 3) * 0.7, height: 2 + (i % 3) * 0.7, opacity: 0.45 + (i % 4) * 0.12 }} />
    ))}
    <svg viewBox="0 0 1000 120" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[24%] w-full">
      <path d="M0 70C150 20 290 34 450 62s350 34 550-22v80H0Z" fill="#534AB7" fillOpacity=".65" />
      <path d="M0 98c200-30 400-22 575-8s300 4 425-12v42H0Z" fill="#3C3489" />
      {house ? (
        <g transform="translate(628 60)">
          <path d="M-13 26V9L0-3 13 9v17Z" fill="#2B2468" />
          <path d="M-17 11L0-5 17 11" stroke="#2B2468" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="-4.5" y="10" width="9" height="9" rx="1.5" fill="#FFD88A" />
        </g>
      ) : null}
    </svg>
  </div>
);
