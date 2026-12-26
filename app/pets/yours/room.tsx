// The room of the virtual pet: 400 wide and 340 high, the floor begins at 226.
// Like the pet itself it has its own colours, in every theme.

import { FINDS, thingOf, type Find, type Slot, type ThingId } from "@/lib/pet/things";
import { FOUND, Worn } from "./things-drawn";

export type Light = "day" | "dusk" | "night";
export const lightAt = (hour: number): Light => (hour < 6 || hour >= 20 ? "night" : hour < 8 || hour >= 17 ? "dusk" : "day");

const HEART = "M0 11C-15-1-10.5-11-4.5-11-1.5-11 0-8 0-6.5 0-8 1.5-11 4.5-11 10.5-11 15-1 0 11Z";
const FLOOR = 226;

/** Little pictures all over a wall. */
const Papers = () => (
  <defs>
    <pattern id="pet-dots" width="26" height="26" patternUnits="userSpaceOnUse">
      <rect width="26" height="26" fill="#FFE9F0" />
      <circle cx="6" cy="6" r="3" fill="#F7B3C8" />
      <circle cx="19" cy="19" r="3" fill="#F7B3C8" />
    </pattern>
    <pattern id="pet-stripes" width="28" height="28" patternUnits="userSpaceOnUse">
      <rect width="28" height="28" fill="#F1F8FF" />
      <rect width="14" height="28" fill="#D9EAFB" />
    </pattern>
    <pattern id="pet-hearts" width="36" height="36" patternUnits="userSpaceOnUse">
      <rect width="36" height="36" fill="#FFF3DC" />
      <path d={HEART} transform="translate(9 10) scale(.42)" fill="#F2A0B8" />
      <path d={HEART} transform="translate(27 28) scale(.42)" fill="#F7C78A" />
    </pattern>
    <linearGradient id="pet-dusk" x2="0" y2="1">
      <stop stopColor="#6C62BE" />
      <stop offset=".6" stopColor="#C39BD9" />
      <stop offset="1" stopColor="#F9C3C3" />
    </linearGradient>
  </defs>
);

const SKIES: Record<Light, { sky: string; frame: string }> = {
  day: { sky: "#BFE3F7", frame: "#FFFFFF" },
  dusk: { sky: "#F8C3A8", frame: "#FFF6EE" },
  night: { sky: "#2F2B66", frame: "#F1E9FF" },
};
const Window = ({ light }: { light: Light }) => (
  <g transform="translate(44 44)">
    <rect width="92" height="96" rx="12" fill={SKIES[light].sky} />
    {light === "day" ? (
      <>
        <circle cx="68" cy="24" r="11" fill="#FFD76A" />
        <path d="M14 58c-6 0-8-9-1-11 1-8 13-9 16-2 8-2 12 5 9 10-1 2-3 3-5 3Z" fill="#fff" />
        <path d="M0 84c20-14 34-8 46-2s28 6 46-6v8c0 7-5 12-12 12H12C5 96 0 91 0 84Z" fill="#A9D69B" />
      </>
    ) : light === "dusk" ? (
      <>
        <circle cx="46" cy="70" r="15" fill="#F7875F" />
        <path d="M0 80c22-12 36-6 48-2s28 2 44-6v12c0 7-5 12-12 12H12C5 96 0 91 0 84Z" fill="#8E7CB8" />
      </>
    ) : (
      <>
        <path d="M70 14a14 14 0 1 0 8 21 11 11 0 0 1-8-21Z" fill="#FFE9A8" />
        <path d="M18 20h.1M32 42h.1M14 60h.1M58 58h.1M40 16h.1" stroke="#FFF3C9" strokeWidth="3.4" />
        <path d="M0 84c20-12 34-8 46-3s28 4 46-6v9c0 7-5 12-12 12H12C5 96 0 91 0 84Z" fill="#4A4590" />
      </>
    )}
    <path d="M46 2v92M2 48h88" stroke={SKIES[light].frame} strokeWidth="5" />
    <rect width="92" height="96" rx="12" stroke={SKIES[light].frame} strokeWidth="7" />
    <rect x="-3.5" y="-3.5" width="99" height="103" rx="15" stroke="#D9B79A" strokeWidth="1.6" />
    <path d="M-10 102h112" stroke="#D9B79A" strokeWidth="7" />
    <path d="M-10 101h112" stroke="#FFF6EE" strokeWidth="4" />
  </g>
);

/** Things for the room. Rugs and what stands in the corner stand on 0, 0. */
const PLACED: Partial<Record<ThingId, React.ReactNode>> = {
  daisy: (
    <g transform="scale(1 .3)">
      {Array.from({ length: 10 }, (_, i) => (
        <ellipse key={i} cy="-66" rx="24" ry="36" transform={`rotate(${i * 36})`} fill="#fff" stroke="#E3D3C4" strokeWidth="3" />
      ))}
      <circle r="42" fill="#FFD04F" stroke="#D9A21B" strokeWidth="4" />
    </g>
  ),
  heart: (
    <g transform="scale(1 .34)">
      <path d={HEART} transform="scale(8.6)" fill="#F7B3C8" stroke="#E9577F" strokeWidth=".7" />
      <path d={HEART} transform="scale(6.6)" stroke="#fff" strokeWidth=".6" strokeDasharray="1.4 1.6" />
    </g>
  ),
  moon: (
    <g transform="scale(1 .3)">
      <circle r="100" fill="#4B4590" stroke="#2C2862" strokeWidth="5" />
      <path d="M14-66A62 62 0 1 0 60 30 54 54 0 0 1 14-66Z" fill="#FFE08A" />
      <path d="M50-44h.1M72-8h.1M28-20h.1" stroke="#FFF3C9" strokeWidth="13" />
    </g>
  ),
  plant: (
    <>
      <path d="M0-34C-4-60-22-74-34-72c-2 18 12 34 34 38ZM0-34C4-62 24-78 36-74 38-56 24-38 0-34ZM0-34C-10-64-6-90 4-98 16-86 14-58 0-34Z" fill="#8CC474" stroke="#4F8A3B" strokeWidth="2.2" />
      <path d="M0-36C2-58 3-74 4-90" stroke="#4F8A3B" strokeWidth="1.8" />
      <path d="M-22-36h44l-6 33c-.5 2-2 3-4 3h-24c-2 0-3.5-1-4-3Z" fill="#E99A78" stroke="#A85C3C" strokeWidth="2.2" />
      <path d="M-25-37h50" stroke="#A85C3C" strokeWidth="8" />
      <path d="M-25-37h50" stroke="#F2B093" strokeWidth="4.5" />
    </>
  ),
  books: (
    <>
      <rect x="-30" y="-16" width="60" height="15" rx="3" fill="#8F78E8" stroke="#55409E" strokeWidth="2" />
      <rect x="-25" y="-31" width="54" height="15" rx="3" fill="#F2789C" stroke="#A92B54" strokeWidth="2" />
      <rect x="-28" y="-46" width="50" height="15" rx="3" fill="#7FD0B4" stroke="#3D8A77" strokeWidth="2" />
      <path d="M-20-9h12M-15-24h10M-18-39h14" stroke="#fff" strokeOpacity=".8" strokeWidth="2.6" />
      <path d="M-9-48c-1-9 3-13 9-13s10 4 9 13Z" fill="#fff" stroke="#C9A78A" strokeWidth="2" />
      <path d="M9-58c6-1 7 7 0 8" stroke="#C9A78A" strokeWidth="2" />
    </>
  ),
  tent: (
    <>
      <path d="M0-104-44 0h88Z" fill="#FFF3DC" stroke="#C79A5E" strokeWidth="2.4" />
      <path d="M0-104-24 0h12ZM0-104 24 0H12Z" fill="#F7B3C8" />
      <path d="M0-72C-6-40-12-18-16 0h32C12-18 6-40 0-72Z" fill="#8C5A72" />
      <path d="M0-104-44 0h88ZM-5-114 0-104l5-10" stroke="#C79A5E" strokeWidth="2.4" />
      <path d="M0-112v-12l12 5-12 5" fill="#E9577F" stroke="#A92B54" strokeWidth="1.6" />
    </>
  ),
  flags: (
    <>
      <path d="M0 6C110 40 290 40 400 6" stroke="#C79A5E" strokeWidth="2" />
      {["#F2789C", "#FFD04F", "#7FD0B4", "#8CBDF5", "#CDBCF4", "#F2789C", "#FFD04F", "#7FD0B4"].map((c, i) => {
        const x = 28 + i * 49;
        return <path key={i} d="M-13-2h26L0 24Z" transform={`translate(${x} ${8 + 24 * (1 - ((x - 200) / 200) ** 2)}) rotate(${(200 - x) * 0.05})`} fill={c} stroke="#fff" strokeWidth="1.5" />;
      })}
    </>
  ),
  lights: (
    <>
      <path d="M0 4C50 34 90 34 133 10 176 36 224 36 267 10 310 34 350 34 400 4" stroke="#6B7A55" strokeWidth="2" />
      {[24, 58, 96, 160, 200, 240, 304, 342, 376].map((x, i) => {
        const y = [16, 25, 24, 24, 29, 24, 24, 25, 16][i];
        return (
          <g key={x} transform={`translate(${x} ${y + 5})`}>
            <circle r="13" fill="#FFE08A" fillOpacity=".35" />
            <path d="M0-6c5 5 5 13 0 13S-5-1 0-6Z" fill={["#FFD04F", "#F7A8BF", "#FFE9A8"][i % 3]} stroke="#C99A3A" strokeWidth="1.2" />
          </g>
        );
      })}
    </>
  ),
};

/** Behind the pet. */
export function Room({ light, has, found }: { light: Light; has: Partial<Record<Slot, ThingId>>; found: readonly Find[] }) {
  return (
    <>
      <Papers />
      <rect width="400" height={FLOOR} fill={has.wall ? `url(#pet-${has.wall})` : "#FFF1EA"} />
      {has.wall === "dusk" ? <path d="M176 40h.1M216 92h.1M250 34h.1M300 150h.1M160 130h.1M372 60h.1M20 170h.1" stroke="#FFF3C9" strokeWidth="4" strokeLinecap="round" /> : null}
      <rect y={FLOOR} width="400" height="114" fill="#F2D3B6" />
      <path d={`M0 ${FLOOR + 28}h400M0 ${FLOOR + 62}h400M90 ${FLOOR}v28M250 ${FLOOR}v28M160 ${FLOOR + 28}v34M330 ${FLOOR + 28}v34M60 ${FLOOR + 62}v52M240 ${FLOOR + 62}v52`} stroke="#DDB592" strokeWidth="1.6" />
      <rect y={FLOOR - 9} width="400" height="10" fill="#FFFAF5" />
      <path d={`M0 ${FLOOR + 1}h400`} stroke="#DDB592" strokeWidth="1.6" />
      <Window light={light} />
      {/* What it has found lately. */}
      <g transform="translate(232 108)">
        {found.slice(-4).map((f, i) => (
          <g key={f} transform={`translate(${20 + i * 36} -13) scale(.8)`}>
            {FOUND[f]}
          </g>
        ))}
        <rect y="1" width="148" height="8" rx="4" fill="#E0B48C" stroke="#B9855A" strokeWidth="1.6" />
        <path d="M22 10v9M126 10v9" stroke="#B9855A" strokeWidth="4" />
      </g>
      {has.corner ? <g transform="translate(346 252)">{PLACED[has.corner]}</g> : null}
      <g transform="translate(200 294)">{has.rug ? PLACED[has.rug] : <ellipse rx="104" ry="25" fill="#E6DEFA" stroke="#C3B4EC" strokeWidth="2" />}</g>
    </>
  );
}
export const Hanging = ({ id }: { id?: ThingId }) => <>{id ? PLACED[id] : null}</>;

/** In front of it, while it's washed. */
export const Tub = () => (
  <>
    <path d="M-46 0l-6 9M46 0l6 9" stroke="#C9921A" strokeWidth="7" />
    <path d="M-74-46h148c2 26-14 48-36 48h-76c-22 0-38-22-36-48Z" fill="#fff" stroke="#C9B4DE" strokeWidth="2.4" />
    <path d="M-60-30c2 14 9 23 20 25" stroke="#E6DEFA" strokeWidth="5" />
    <path d="M-78-46H78" stroke="#C9B4DE" strokeWidth="11" />
    <path d="M-78-46H78" stroke="#fff" strokeWidth="6.5" />
  </>
);
/** And while it sleeps. */
export const Blanket = () => (
  <>
    <path d="M-50 2c-6-16-4-34 8-40 24-8 60-8 84 0 12 6 14 24 8 40-30 7-70 7-100 0Z" fill="#B7A3EC" stroke="#7C66C4" strokeWidth="2.2" />
    <path d="M-44-34c28-9 60-9 88 0-1 5-3 8-6 10-24-6-52-6-76 0-3-2-5-5-6-10Z" fill="#fff" stroke="#7C66C4" strokeWidth="2.2" />
    <path d={HEART} transform="translate(-20 -10) scale(.5)" fill="#E6DEFA" />
    <path d={HEART} transform="translate(6 -7) scale(.5)" fill="#E6DEFA" />
    <path d={HEART} transform="translate(30 -12) scale(.5)" fill="#E6DEFA" />
  </>
);
export const Ball = () => (
  <>
    <circle r="12" fill="#F2789C" stroke="#A92B54" strokeWidth="2" />
    <path d="M-11-3C-4 3 4 3 11-3M-8-8C-2-4 2-4 8-8" stroke="#fff" strokeWidth="2.6" />
  </>
);
export const Foam = ({ r }: { r: number }) => (
  <>
    <circle r={r} fill="#fff" fillOpacity=".92" stroke="#BFD9EE" strokeWidth="1.4" />
    <path d={`M${-r * 0.5}${-r * 0.2}q${r * 0.1}-${r * 0.35} ${r * 0.45}-${r * 0.4}`} stroke="#BFD9EE" strokeWidth="1.6" />
  </>
);
/** It could do with a bath. */
export const Smudges = () => (
  <g fill="#8A6A4F" fillOpacity=".42">
    <path d="M-38-92c5-5 14-3 14 3s-9 7-13 4-4-4-1-7Z" />
    <path d="M22-52c5-3 12 0 10 5s-10 4-12 1 0-4 2-6Z" />
    <path d="M-16-18c4-4 11-2 10 3s-9 5-11 2 0-4 1-5Z" />
  </g>
);

/** Each thing as a small picture, for the shelves of the shop. */
export function ThingPicture({ id }: { id: ThingId }) {
  const { slot } = thingOf(id)!;
  const box = id === "bow" ? "-20 -140 92 56" : { head: "-46 -168 92 78", neck: "-40 -58 80 50", face: "-50 -101 100 46", wall: "0 0 78 52", rug: "-112 -38 224 76", corner: "-50 -128 100 132", hang: "0 -4 400 58" }[slot];
  return (
    <svg viewBox={box} aria-hidden className="mx-auto block h-11 w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {slot === "wall" ? (
        <rect width="78" height="52" rx="8" fill={`url(#pet-${id})`} stroke="#E3C9B4" strokeWidth="1.5" />
      ) : slot === "rug" || slot === "corner" || slot === "hang" ? (
        PLACED[id]
      ) : (
        <Worn id={id} />
      )}
    </svg>
  );
}
export const FindPicture = ({ id }: { id: Find }) => (
  <svg viewBox="-20 -20 40 40" aria-hidden className="mx-auto block h-9 w-9" fill="none" strokeLinecap="round" strokeLinejoin="round">
    {FOUND[id]}
  </svg>
);
export const findName = (id: Find) => FINDS.find((f) => f.id === id)!.name;
