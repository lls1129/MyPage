import { useId } from "react";

type Kind = "galaxy" | "cluster" | "ball" | "cloud" | "ring" | "shell";
const KINDS: Record<string, Kind> = {
  G: "galaxy", GPair: "galaxy", GTrpl: "galaxy", GGroup: "galaxy",
  OCl: "cluster", "Cl+N": "cloud", GCl: "ball",
  Neb: "cloud", HII: "cloud", EmN: "cloud", RfN: "cloud",
  PN: "ring", SNR: "shell",
};

// x, y, size
const LOOSE = [[13, 14, 1.7], [21, 11, 1.2], [27, 16, 1.9], [17, 21, 1.3], [24, 23, 1.5], [12, 26, 1.1], [30, 27, 1.2], [20, 29, 1.8], [9, 19, 0.9], [31, 10, 0.8]];
/** A ball of stars, thickest in its middle (the angle that sunflowers use). */
const BALL = Array.from({ length: 46 }, (_, i) => {
  const [r, a] = [11.5 * (i / 46) ** 0.85, i * 2.39996];
  return [20 + r * Math.cos(a), 20 + r * Math.sin(a), 1.25 - 0.6 * (i / 46)].map((v) => Math.round(v * 100) / 100);
});
const TINTS = ["#FFFAF3", "#CECBF6", "#FAC775"];

/** A little drawing of what kind of thing it is. */
export function DeepSkyIcon({ type, size = 36 }: { type: string; size?: number }) {
  const kind = KINDS[type] ?? "cluster";
  const id = `dso${useId().replace(/[^\w]/g, "")}`;
  const glow = (name: string, colour: string, strength = 1) => (
    <radialGradient id={`${id}-${name}`}>
      <stop offset="0" stopColor={colour} stopOpacity={strength} />
      <stop offset="1" stopColor={colour} stopOpacity="0" />
    </radialGradient>
  );
  const use = (name: string) => `url(#${id}-${name})`;
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 40 40" className="shrink-0 rounded-[10px] bg-skynavy-900">
      <defs>
        {glow("cream", "#FFFAF3")}
        {glow("lavender", "#AFA9EC", 0.95)}
        {glow("pink", "#ED93B1", 0.95)}
        {glow("amber", "#FAC775", 0.9)}
      </defs>
      {kind === "galaxy" ? (
        <g transform="rotate(-28 20 20)">
          <ellipse cx="20" cy="20" rx="17" ry="7" fill={use("lavender")} />
          <path d="M20 20c5-5 12-3 12 .5S25 26 17 24.5M20 20c-5 5-12 3-12-.5S15 14 23 15.5" fill="none" stroke="#CECBF6" strokeOpacity=".75" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="20" cy="20" r="6" fill={use("cream")} />
        </g>
      ) : null}
      {kind === "cloud" ? (
        <>
          <circle cx="15" cy="17" r="12" fill={use("pink")} />
          <circle cx="25" cy="15" r="10" fill={use("lavender")} />
          <circle cx="22" cy="26" r="11" fill={use("pink")} />
          <circle cx="14" cy="26" r="7" fill={use("amber")} />
        </>
      ) : null}
      {kind === "ring" || kind === "shell" ? (
        <>
          <circle cx="20" cy="20" r="16" fill={use(kind === "ring" ? "lavender" : "amber")} opacity=".55" />
          <circle cx="20" cy="20" r={kind === "ring" ? 7.5 : 10.5} fill="none" stroke={kind === "ring" ? "#AFA9EC" : "#ED93B1"} strokeWidth={kind === "ring" ? 4 : 2.5} strokeOpacity=".8" strokeDasharray={kind === "ring" ? undefined : "9 3 14 2.5 6 4"} strokeLinecap="round" />
          <circle cx="20" cy="20" r="1.5" fill="#FFFAF3" />
        </>
      ) : null}
      {kind === "ball" ? <circle cx="20" cy="20" r="14" fill={use("amber")} opacity=".5" /> : null}
      {(kind === "ball" ? BALL : kind === "cluster" || type === "Cl+N" ? LOOSE : LOOSE.slice(8)).map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={TINTS[(i * 7) % 3]} />
      ))}
    </svg>
  );
}
