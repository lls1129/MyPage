// A small drawing for each of the 22 cards, in a square of 100 by 100. Lines
// take the colour of the card; these are for what's filled.

const CREAM = "#FFFAF3";
const PINK = "#F4C0D1";
const LAVENDER = "#AFA9EC";
const GOLD = "#FAC775";
const NIGHT = "#1A1740";

const turn = (n: number, of: number) => `rotate(${(360 / of) * n} 50 50)`;
const each = (n: number) => Array.from({ length: n }, (_, i) => i);
const Star = ({ x, y, r, fill = GOLD }: { x: number; y: number; r: number; fill?: string }) => (
  <path d={`M0-${r}L${r * 0.27}-${r * 0.27} ${r} 0 ${r * 0.27} ${r * 0.27} 0 ${r}-${r * 0.27} ${r * 0.27}-${r} 0-${r * 0.27}-${r * 0.27}Z`} transform={`translate(${x} ${y})`} fill={fill} stroke="none" />
);
const Endless = ({ y }: { y: number }) => <path d="M50 0C45-8 32-8 32 0S45 8 50 0 68-8 68 0 55 8 50 0Z" transform={`translate(0 ${y})`} />;
const HEART = "M0 14C-20 0-14-14-6-14-2-14 0-10 0-8 0-10 2-14 6-14 14-14 20 0 0 14Z";

const ART: React.ReactNode[] = [
  // the fool: a bundle on a stick, and the edge of a cliff
  <><path d="M24 74 68 32" /><path d="M68 32c8-10 20-2 14 8-5 8-16 6-18 0Z" fill={PINK} /><path d="M10 84H56l8 6 4 8" /><Star x={28} y={28} r={9} /><circle cx="20" cy="66" r="4" fill={CREAM} /></>,
  // the magician
  <><Endless y={20} /><path d="M50 46V88" /><Star x={50} y={42} r={12} fill={CREAM} /><path d="M22 86V72m-6 0h12M72 78h12l-2-10h-8Z" /><Star x={24} y={48} r={5} /><Star x={76} y={48} r={5} /></>,
  // the high priestess: the moon between two pillars
  <><path d="M20 24V84M80 24V84M13 24H27M73 24H87M13 84H27M73 84H87" strokeWidth="4" /><path d="M58 34A19 19 0 1 0 58 70 15 15 0 1 1 58 34Z" fill={CREAM} stroke="none" /><Star x={60} y={52} r={5} /><path d="M34 88q8-6 16 0t16 0" /></>,
  // the empress: a crown of stars
  <>{each(7).map((i) => <Star key={i} x={50 + 34 * Math.cos(Math.PI * (1 + i / 6))} y={46 + 30 * Math.sin(Math.PI * (1 + i / 6))} r={i === 3 ? 7 : 5} />)}<circle cx="50" cy="52" r="13" fill={PINK} /><path d="M50 65V90M40 78H60" /></>,
  // the emperor
  <><path d="M24 40l13 13 13-23 13 23 13-13-6 34H30Z" fill={GOLD} stroke="none" /><path d="M30 82H70" strokeWidth="4" /><circle cx="50" cy="62" r="4" fill={PINK} stroke="none" /><circle cx="38" cy="65" r="2.5" fill={CREAM} stroke="none" /><circle cx="62" cy="65" r="2.5" fill={CREAM} stroke="none" /><circle cx="50" cy="26" r="4" fill={CREAM} stroke="none" /></>,
  // the hierophant: two keys
  <>{[1, -1].map((s) => <g key={s} transform={s < 0 ? "translate(100 0) scale(-1 1)" : undefined}><circle cx="30" cy="30" r="10" /><path d="M37 37 76 80M70 73l6-6M63 66l5-5" /></g>)}<Star x={50} y={20} r={7} fill={CREAM} /></>,
  // the lovers
  <>{each(7).map((i) => <path key={i} d="M50 8V16" transform={`rotate(${(i - 3) * 22} 50 52)`} />)}<path d={HEART} transform="translate(39 60) rotate(-10) scale(1.5)" fill={PINK} /><path d={HEART} transform="translate(63 56) rotate(12) scale(1.3)" fill={LAVENDER} fillOpacity=".85" /></>,
  // the chariot: a wheel with wings
  <><circle cx="50" cy="60" r="21" /><circle cx="50" cy="60" r="5" fill={GOLD} />{each(8).map((i) => <path key={i} d="M50 55V39" transform={`rotate(${i * 45} 50 60)`} />)}<path d="M28 50C16 50 8 42 6 32c12 0 22 4 26 12M72 50c12 0 20-8 22-18-12 0-22 4-26 12" fill={LAVENDER} fillOpacity=".5" /><Star x={50} y={20} r={10} fill={CREAM} /></>,
  // strength: a gentle lion
  <><Endless y={14} />{each(12).map((i) => <circle key={i} cx="50" cy="36" r="8" transform={`rotate(${i * 30} 50 60)`} fill={GOLD} stroke="none" />)}<circle cx="50" cy="60" r="20" fill={CREAM} stroke="none" /><path d="M42 57v2M58 57v2" stroke={NIGHT} strokeWidth="3" /><path d="M46 65h8l-4 4Z" fill={PINK} stroke={NIGHT} strokeWidth="1" /><path d="M50 69c0 5-7 5-8 1M50 69c0 5 7 5 8 1" stroke={NIGHT} /></>,
  // the hermit: a lantern
  <><path d="M43 18a7 7 0 0 1 14 0M50 22V28M36 38 50 28 64 38ZM36 78H64M33 84H67" /><path d="M37 38H63V78H37Z" fill={LAVENDER} fillOpacity=".25" /><Star x={50} y={58} r={14} fill={GOLD} />{[-1, 1].map((s) => <path key={s} d={`M${50 + s * 22} 48l${s * 9}-4M${50 + s * 23} 58h${s * 10}M${50 + s * 22} 68l${s * 9} 4`} />)}</>,
  // the wheel of fortune
  <><circle cx="50" cy="52" r="34" /><circle cx="50" cy="52" r="26" /><circle cx="50" cy="52" r="7" fill={GOLD} />{each(8).map((i) => <g key={i} transform={`rotate(${i * 45} 50 52)`}><path d="M50 45V26" /><circle cx="50" cy="18" r="3.5" fill={i % 2 ? PINK : CREAM} stroke="none" /></g>)}</>,
  // justice: a pair of scales
  <><path d="M50 22V84M34 86H66M20 34H80" /><circle cx="50" cy="20" r="5" fill={GOLD} />{[22, 78].map((x) => <g key={x}><path d={`M${x} 34 ${x - 12} 60M${x} 34 ${x + 12} 60`} /><path d={`M${x - 14} 60h28a14 12 0 0 1-28 0Z`} fill={x < 50 ? PINK : LAVENDER} /></g>)}</>,
  // the hanged man
  <><path d="M18 18H82M26 18V30M74 18V30M50 18V46M50 30l12 8-12 8" /><path d="M42 46H58L62 68H38Z" fill={LAVENDER} fillOpacity=".6" /><circle cx="50" cy="77" r="8" fill={CREAM} stroke="none" />{each(9).map((i) => <path key={i} d="M50 90V95" transform={`rotate(${(i - 4) * 22} 50 77)`} />)}</>,
  // death: a white rose, and the sun coming up behind it
  <><path d="M16 88H84M28 88a22 22 0 0 1 44 0" fill={GOLD} fillOpacity=".4" /><path d="M50 50V84M50 72c-10 2-14-4-14-8 8-2 13 2 14 8ZM50 64c10 2 14-4 14-8-8-2-13 2-14 8Z" fill={LAVENDER} fillOpacity=".7" />{each(5).map((i) => <circle key={i} cx="50" cy="26" r="8.5" transform={`rotate(${i * 72} 50 36)`} fill={CREAM} stroke={PINK} />)}<circle cx="50" cy="36" r="5" fill={GOLD} stroke="none" /><path d="M78 50q6 2 4 8-6 0-4-8Z" fill={CREAM} stroke="none" /></>,
  // temperance: from one cup to the other
  <><path d="M16 24H38c0 16-6 18-11 18s-11-2-11-18ZM27 42v10M20 52H34" transform="rotate(38 27 38)" fill={PINK} fillOpacity=".5" /><path d="M62 58H86c0 16-6 18-12 18s-12-2-12-18ZM74 76v10M66 87H82" fill={LAVENDER} fillOpacity=".5" /><path d="M40 28C58 24 70 36 72 56M44 34c12 0 20 8 24 22" stroke={CREAM} /><Star x={70} y={20} r={8} /></>,
  // the devil: a lock with little horns, and it isn't closed
  <><path d="M38 52V32a13 13 0 0 1 26 0v7" strokeWidth="4" /><path d="M31 58C20 54 15 44 18 33c4 8 10 11 19 13M69 58c11-4 16-14 13-25-4 8-10 11-19 13" fill={PINK} stroke="none" /><rect x="29" y="50" width="42" height="36" rx="9" fill={LAVENDER} stroke="none" /><circle cx="50" cy="65" r="5" fill={NIGHT} stroke="none" /><path d="M50 65v10" stroke={NIGHT} strokeWidth="4" /><path d="M16 78q-7 4-4 11t11 3M84 78q7 4 4 11t-11 3" strokeDasharray="6 4" /></>,
  // the tower
  <><path d="M34 90 38 40H64L68 90Z" fill={LAVENDER} fillOpacity=".35" /><path d="M34 40V28h7v6h6v-6h8v6h6v-6h7V40Z" transform="rotate(9 51 34)" fill={CREAM} fillOpacity=".85" stroke="none" /><path d="M51 54v8M51 72v8" strokeWidth="5" stroke={GOLD} /><path d="M88 8 70 30h10L62 54" stroke={GOLD} strokeWidth="3.5" /><circle cx="24" cy="44" r="2" fill={PINK} stroke="none" /><circle cx="20" cy="60" r="1.5" fill={PINK} stroke="none" /><circle cx="80" cy="66" r="2" fill={PINK} stroke="none" /></>,
  // the star
  <><Star x={50} y={42} r={28} /><g transform="rotate(45 50 42)"><Star x={50} y={42} r={17} fill={CREAM} /></g>{[[18, 22, 5], [82, 24, 6], [14, 54, 4], [86, 56, 4], [34, 10, 3.5], [66, 10, 3.5]].map(([x, y, r]) => <Star key={x} x={x} y={y} r={r} fill={PINK} />)}<path d="M16 82q9-7 17 0t17 0 17 0 17 0M28 92q6-5 11 0t11 0 11 0 11 0" stroke={LAVENDER} /></>,
  // the moon
  <><path d="M60 12A26 26 0 1 0 60 62 21 21 0 1 1 60 12Z" fill={CREAM} stroke="none" />{[[66, 28, 4], [74, 44, 5], [30, 14, 3]].map(([x, y, r]) => <Star key={x} x={x} y={y} r={r} />)}<path d="M14 92V70h12V92M12 70l8-8 8 8M74 92V70H86V92M72 70l8-8 8 8" fill={LAVENDER} fillOpacity=".4" /><path d="M50 94q-10-8 0-14t0-12" stroke={PINK} strokeDasharray="1 5" strokeWidth="3" /></>,
  // the sun
  <>{each(16).map((i) => <path key={i} d={i % 2 ? "M50 14V22" : "M46 24 50 8 54 24Z"} transform={turn(i, 16)} fill={GOLD} />)}<circle cx="50" cy="50" r="22" fill={GOLD} stroke="none" /><path d="M42 46v3M58 46v3M42 57q8 8 16 0" stroke={NIGHT} strokeWidth="2.5" /><circle cx="38" cy="55" r="3" fill={PINK} stroke="none" /><circle cx="62" cy="55" r="3" fill={PINK} stroke="none" /></>,
  // judgement: a trumpet
  <><path d="M22 26 62 58c8 4 14 2 20-2L72 78c-4-8-8-14-14-16L20 29Z" fill={GOLD} stroke="none" /><path d="M36 40v26h20V56" fill={CREAM} fillOpacity=".85" stroke="none" /><path d="M46 48v18M38 57h16" stroke={PINK} strokeWidth="3" />{[-14, 6, 26].map((a) => <path key={a} d="M84 70l10 3" transform={`rotate(${a + 20} 72 62)`} />)}<path d="M14 88q5-9 14-5 7-8 15 0 10-3 11 5Z" fill={LAVENDER} fillOpacity=".5" /></>,
  // the world: a wreath
  <>{each(20).map((i) => <ellipse key={i} cx="50" cy="12" rx="4" ry="8.5" transform={`translate(12 0) scale(.76 1) rotate(${i * 18} 50 50) rotate(38 50 12)`} fill={i % 5 ? LAVENDER : PINK} fillOpacity=".8" stroke="none" />)}<circle cx="50" cy="50" r="15" fill={GOLD} fillOpacity=".25" /><path d="M35 50H65M50 35c-9 9-9 21 0 30M50 35c9 9 9 21 0 30" /><Star x={18} y={16} r={5} /><Star x={82} y={16} r={5} /><Star x={18} y={84} r={5} /><Star x={82} y={84} r={5} /></>,
];

const ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];

export function TarotPicture({ number, name, reversed, className }: { number: number; name: string; reversed: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 124 208" role="img" aria-label={name + (reversed ? ", reversed" : "")} className={className} style={{ transform: reversed ? "rotate(180deg)" : undefined }}>
      <defs>
        <radialGradient id="tarot-night" cx=".5" cy=".42" r=".75">
          <stop offset="0" stopColor="#332B78" />
          <stop offset="1" stopColor="#151233" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="122" height="206" rx="11" fill="#FFFAF3" />
      <rect x="6" y="6" width="112" height="196" rx="7" fill="url(#tarot-night)" />
      <rect x="10" y="10" width="104" height="188" rx="5" fill="none" stroke={GOLD} strokeOpacity=".7" />
      {[[18, 18], [106, 18], [18, 190], [106, 190]].map(([x, y]) => <Star key={`${x}${y}`} x={x} y={y} r={4} />)}
      <text x="62" y="26" textAnchor="middle" fontSize="11" fontWeight="700" letterSpacing="1.5" fill={GOLD}>{ROMAN[number]}</text>
      <g transform="translate(12 46)" fill="none" stroke={GOLD} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ART[number]}</g>
      <path d="M24 164H100" stroke={GOLD} strokeOpacity=".45" />
      <text x="62" y="184" textAnchor="middle" fontSize={name.length > 14 ? 15 : 18} fill={CREAM} className="font-script">{name.toLowerCase()}</text>
    </svg>
  );
}
