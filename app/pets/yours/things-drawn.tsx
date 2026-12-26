// Everything the virtual pet can wear, eat and find, and what its room can
// have. What it wears is drawn for a head whose top is at 0, -118.

import type { Find, Food, ThingId } from "@/lib/pet/things";

const Star = ({ x, y, r, fill = "#FFD76A" }: { x: number; y: number; r: number; fill?: string }) => (
  <path d="M0-1C.09-1 .14-.94.18-.85L.35-.46.78-.4C.96-.37 1.02-.19.89-.06L.58.25.65.68C.68.86.53.97.37.88L0 .68-.37.88C-.53.97-.68.86-.65.68L-.58.25-.89-.06C-1.02-.19-.96-.37-.78-.4L-.35-.46-.18-.85C-.14-.94-.09-1 0-1Z" transform={`translate(${x} ${y}) scale(${r})`} fill={fill} />
);
const Blossom = ({ x, y, r, petals, middle = "#FFC94F" }: { x: number; y: number; r: number; petals: string; middle?: string }) => (
  <g transform={`translate(${x} ${y})`}>
    {[0, 72, 144, 216, 288].map((a) => (
      <circle key={a} cy={-r} r={r * 0.8} transform={`rotate(${a})`} fill={petals} stroke="#fff" strokeOpacity=".5" strokeWidth=".6" />
    ))}
    <circle r={r * 0.62} fill={middle} />
  </g>
);
const HEART = "M0 11C-15-1-10.5-11-4.5-11-1.5-11 0-8 0-6.5 0-8 1.5-11 4.5-11 10.5-11 15-1 0 11Z";

const WORN: Partial<Record<ThingId, React.ReactNode>> = {
  bow: (
    <g transform="translate(26 -112) rotate(18)">
      <path d="M-3 0C-14-12-22-10-23-2s8 14 20 5M3 0C14-12 22-10 23-2s-8 14-20 5" fill="#E9577F" stroke="#A92B54" strokeWidth="2" />
      <rect x="-5" y="-5.5" width="10" height="11" rx="4" fill="#F2789C" stroke="#A92B54" strokeWidth="2" />
    </g>
  ),
  sprout: (
    <g>
      <path d="M0-116c0-8 0-12 1-17" stroke="#5E9A45" strokeWidth="3.5" />
      <path d="M1-132c-4-10-14-13-22-10 2 9 12 14 22 10ZM1-132c3-11 13-16 23-13-1 10-12 17-23 13Z" fill="#9CCB6B" stroke="#5E9A45" strokeWidth="2" />
    </g>
  ),
  flowers: (
    <g>
      <path d="M-42-101C-24-116 24-116 42-101" stroke="#7DB765" strokeWidth="5" />
      <Blossom x={-36} y={-105} r={5.5} petals="#F7B3C8" />
      <Blossom x={-19} y={-112} r={6.5} petals="#FFF" />
      <Blossom x={0} y={-115} r={7.5} petals="#F2789C" />
      <Blossom x={19} y={-112} r={6.5} petals="#CDBCF4" />
      <Blossom x={36} y={-105} r={5.5} petals="#FFF" />
    </g>
  ),
  beret: (
    <g transform="translate(-6 -114) rotate(-9)">
      <path d="M-34 4C-42-14-18-26 4-25s40 10 33 27C24-3-18-4-34 4Z" fill="#C8365F" stroke="#8C1D40" strokeWidth="2.2" />
      <path d="M2-25c0-4 1-7 4-9" stroke="#8C1D40" strokeWidth="3.5" />
    </g>
  ),
  stars: (
    <g>
      <path d="M-33-108C-20-114 20-114 33-108L8-158c-2-4-7-4-9 0Z" fill="#4B4590" stroke="#2C2862" strokeWidth="2.2" />
      <path d="M-40-103C-26-114 26-114 40-103 28-98-28-98-40-103Z" fill="#6459B5" stroke="#2C2862" strokeWidth="2.2" />
      <Star x={-6} y={-123} r={7} />
      <Star x={12} y={-130} r={4.5} />
      <Star x={4} y={-160} r={8} />
    </g>
  ),
  crown: (
    <g>
      <path d="M-24-110-28-136l15 11L0-142l13 17 15-11-4 26C10-115-10-115-24-110Z" fill="#FFD04F" stroke="#B87A00" strokeWidth="2.2" />
      <circle cy="-121" r="3.8" fill="#E9577F" />
      <circle cx="-14" cy="-118" r="2.7" fill="#6CA9F0" />
      <circle cx="14" cy="-118" r="2.7" fill="#7FD8C4" />
    </g>
  ),
  bell: (
    <g>
      <path d="M-25-46C-12-39 12-39 25-46" stroke="#E9577F" strokeWidth="5.5" />
      <circle cy="-36" r="7" fill="#FFD04F" stroke="#B87A00" strokeWidth="2" />
      <path d="M-5-36h10M0-34v3.5" stroke="#8A5608" strokeWidth="1.8" />
    </g>
  ),
  scarf: (
    <g>
      <path d="M9-42 14-16c.5 3-1 4-4 4l-8 .5L0-40Z" fill="#6CA9F0" stroke="#2F6FB4" strokeWidth="2.2" />
      <path d="M1-20l12-1" stroke="#fff" strokeWidth="3" />
      <path d="M-31-49C-16-41 16-41 31-49c2 5 1 9-2 12-17 8-41 8-58 0-3-3-4-7-2-12Z" fill="#8CBDF5" stroke="#2F6FB4" strokeWidth="2.2" />
      <path d="M-17-43l-1 9M0-41v10M17-43l1 9" stroke="#fff" strokeWidth="3" />
    </g>
  ),
  tie: (
    <g transform="translate(0 -39)">
      <path d="M-3 0-19-8c-2 5-2 11 0 16ZM3 0 19-8c2 5 2 11 0 16Z" fill="#8F78E8" stroke="#55409E" strokeWidth="2" />
      <rect x="-4.5" y="-4.5" width="9" height="9" rx="3" fill="#B7A3EC" stroke="#55409E" strokeWidth="2" />
    </g>
  ),
  glasses: (
    <g stroke="#6B4A2F" strokeWidth="2.6">
      <circle cx="-21" cy="-78" r="12.5" fill="#fff" fillOpacity=".22" />
      <circle cx="21" cy="-78" r="12.5" fill="#fff" fillOpacity=".22" />
      <path d="M-8.5-79q8.5-5 17 0M-33.5-79l-13-3M33.5-79l13-3" />
    </g>
  ),
};
export const Worn = ({ id }: { id: ThingId }) => <>{WORN[id]}</>;

/** Food, in a square of 40 around 0, 0. */
export const MEALS: Record<Food, React.ReactNode> = {
  rice: (
    <>
      <path d="M0-16c5 0 16 18 17 24 .5 5-3 7-7 7h-20c-4 0-7.5-2-7-7C-16 2-5-16 0-16Z" fill="#fff" stroke="#B9A79A" strokeWidth="1.8" />
      <path d="M-7 3H7v12H-7Z" fill="#35543F" />
      <path d="M-5-4v1.5M5-4v1.5" stroke="#4B2433" strokeWidth="2.2" />
    </>
  ),
  carrot: (
    <>
      <path d="M3-9C10-8 12-3 9 1L-11 16c-3 2-5 0-3-3L-3-7c1-2 3-2.5 6-2Z" fill="#F6923C" stroke="#B85C10" strokeWidth="1.8" />
      <path d="M0 1l3 2.5M-6 7l3 2.5" stroke="#B85C10" strokeWidth="1.5" />
      <path d="M6-8c-2-5 0-9 3-10 1 3 1 5 0 8 2-3 5-4 8-3-1 4-5 7-10 7Z" fill="#7DB765" stroke="#4F8A3B" strokeWidth="1.5" />
    </>
  ),
  strawberry: (
    <>
      <path d="M0 17C-10 12-16 2-14-6c1.5-6 8-7.5 14-5 6-2.5 12.5-1 14 5C16 2 10 12 0 17Z" fill="#E9577F" stroke="#A92B54" strokeWidth="1.8" />
      <path d="M-8-2v1.5M-3.5 5v1.5M4 5v1.5M8.5-2v1.5M0-2v1.5" stroke="#FFE3B8" strokeWidth="2" />
      <path d="M0-9c-3-1-7-.5-9-3 3-2.5 6-2 7.5-1L0-18l1.5 5C3-14 6-14.5 9-12c-2 2.5-6 2-9 3Z" fill="#7DB765" stroke="#4F8A3B" strokeWidth="1.5" />
    </>
  ),
  fish: (
    <>
      <path d="M15 0C9-10-6-11-11-1L-18-8c-2 5-2 11 0 16l7-7C-6 11 9 10 15 0Z" fill="#7DB8EE" stroke="#2F6FB4" strokeWidth="1.8" />
      <circle cx="7.5" cy="-2.5" r="1.7" fill="#22303C" />
      <path d="M-2-4q3 4 0 8" stroke="#2F6FB4" strokeWidth="1.5" />
    </>
  ),
  pancake: (
    <>
      <ellipse cy="12" rx="18" ry="4.5" fill="#DDE4F5" stroke="#8E9AC0" strokeWidth="1.5" />
      {[8, 3, -2].map((y) => (
        <rect key={y} x="-14" y={y - 3} width="28" height="6.5" rx="3.2" fill="#F2BE77" stroke="#B9782C" strokeWidth="1.5" />
      ))}
      <path d="M-11-6C-6-9 6-9 11-6c1 3-2 2-3 5-1 2-3 1-3-1 0-3-3-1-5-1s-3 5-5 3 0-4-3-3-4-1-3-3Z" fill="#B5651D" />
      <rect x="-4" y="-12" width="8" height="6" rx="1.5" fill="#FFE68A" stroke="#D0A21E" strokeWidth="1.2" />
    </>
  ),
  tea: (
    <>
      <path d="M3-9 7-19" stroke="#D4537E" strokeWidth="3.5" />
      <path d="M-11-8h22L8.5 14a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3Z" fill="#E8B98A" stroke="#9C6536" strokeWidth="1.8" />
      <path d="M-13-8.5h26" stroke="#9C6536" strokeWidth="3.2" />
      <path d="M-4 12h.1M1 13h.1M5 11h.1M-1 8h.1M3 6.5h.1" stroke="#5B3420" strokeWidth="4.2" />
    </>
  ),
  cake: (
    <>
      <path d="M-16 0 8-10c5 1 8 5 8 10v12h-32Z" fill="#FFF3DC" stroke="#C79A5E" strokeWidth="1.8" />
      <path d="M-16 0 8-10c5 1 8 5 8 10Z" fill="#F7B3C8" stroke="#C75C80" strokeWidth="1.8" />
      <path d="M-16 6.5h32" stroke="#F2789C" strokeWidth="2.8" />
      <circle cx="4" cy="-10" r="4" fill="#E9577F" stroke="#A92B54" strokeWidth="1.5" />
    </>
  ),
};

/** What it found, in a square of 40 around 0, 0. */
export const FOUND: Record<Find, React.ReactNode> = {
  button: (
    <>
      <circle r="13" fill="#E9577F" stroke="#A92B54" strokeWidth="2" />
      <circle r="9" stroke="#fff" strokeOpacity=".5" strokeWidth="1.5" />
      <path d="M-3-3h.1M3-3h.1M-3 3h.1M3 3h.1" stroke="#7A1739" strokeWidth="3.6" />
    </>
  ),
  shell: (
    <>
      <path d="M0 13C-14 8-18-4-11-11S8-17 13-9 14 8 0 13Z" fill="#FFD9C2" stroke="#C98663" strokeWidth="2" />
      <path d="M0 12-8-11M0 12-1-13M0 12 7-12M0 12 13-4M0 12-14-3" stroke="#C98663" strokeWidth="1.4" />
    </>
  ),
  feather: (
    <>
      <path d="M-9 9C-14-4 0-16 14-15 15-2 4 12-9 9Z" fill="#8CBDF5" stroke="#2F6FB4" strokeWidth="2" />
      <path d="M-15 15 8-9M-5 5l1-8M1-1l1-7M-3 3l8 0" stroke="#2F6FB4" strokeWidth="1.5" />
    </>
  ),
  acorn: (
    <>
      <path d="M-9-2h18c1 9-4 14-9 17-5-3-10-8-9-17Z" fill="#D9A066" stroke="#8A5A2B" strokeWidth="2" />
      <path d="M-12-2c-1-8 5-11 12-11S13-10 12-2Z" fill="#9C6536" stroke="#6B411E" strokeWidth="2" />
      <path d="M0-13v-4" stroke="#6B411E" strokeWidth="3" />
    </>
  ),
  marble: (
    <>
      <circle r="12.5" fill="#BFE6F5" stroke="#3E8FB0" strokeWidth="2" />
      <path d="M-8 5C-2-8 3 9 9-4" stroke="#F2789C" strokeWidth="4" />
      <path d="M-6-6q2-3 5-3" stroke="#fff" strokeWidth="2.5" />
    </>
  ),
  key: (
    <>
      <circle cx="-7" r="6.5" stroke="#C9921A" strokeWidth="4" />
      <path d="M0 0h15M10 0v6M15 0v5" stroke="#C9921A" strokeWidth="4" />
    </>
  ),
  clover: (
    <>
      <path d="M1 2q1 8 6 13" stroke="#4F8A3B" strokeWidth="2.5" />
      {[0, 90, 180, 270].map((a) => (
        <path key={a} d="M0 0C-9-3-9-12-4-12-1.5-12 0-10 0-9 0-10 1.5-12 4-12 9-12 9-3 0 0Z" transform={`rotate(${a + 45})`} fill="#8CC474" stroke="#4F8A3B" strokeWidth="1.4" />
      ))}
    </>
  ),
  ribbon: <path d="M-14-6C-4-16 2-4 8-9S16 2 6 4-8 2-4 9s14 4 18 2" stroke="#E9577F" strokeWidth="5" />,
  pebble: <path d={HEART} transform="scale(1.15)" fill="#B9C0CF" stroke="#7E88A3" strokeWidth="1.8" />,
  ticket: (
    <g transform="rotate(-14)">
      <path d="M-15-8h30v4.5a3.5 3.5 0 0 0 0 7V8h-30V3.5a3.5 3.5 0 0 0 0-7Z" fill="#FFE1A8" stroke="#C08A2B" strokeWidth="1.8" />
      <path d="M-6-7V7" stroke="#C08A2B" strokeWidth="1.5" strokeDasharray="2 2.5" />
      <path d="M-1-2h10M-1 2.5h7" stroke="#C08A2B" strokeWidth="1.8" />
    </g>
  ),
  bottle: (
    <g transform="rotate(24)">
      <path d="M-4-13h8v6c5 2 6 5 6 9v9c0 3-2 4-4 4H-6c-2 0-4-1-4-4V2c0-4 1-7 6-9Z" fill="#CDEDE6" stroke="#3D8A77" strokeWidth="2" />
      <rect x="-3.5" y="-17" width="7" height="5" rx="1.5" fill="#C98F5B" />
      <rect x="-5" y="1" width="10" height="9" rx="2" fill="#FFF6E4" stroke="#C9A78A" strokeWidth="1.2" />
    </g>
  ),
  star: <Star x={0} y={0} r={15} />,
};
