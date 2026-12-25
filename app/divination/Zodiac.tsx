"use client";

import { useEffect, useState } from "react";
import FIGURES from "@/lib/divination/zodiac-figures.json";
import { ascendantFromBirth, momentThere, pairReading, sunSignFromDate, ZODIAC, type AscendantResult, type ZodiacSign } from "@/lib/divination/zodiac";
import { another, Quote, ToolCard, useDrawn } from "./ToolCard";

type Figure = { lines: string; stars: number[][]; named?: [string, number, number] };

/** The symbols, in a square of 24 (as text, phones show them as coloured tiles). */
const SYMBOLS = [
  "M12 21V9c0-3-2-5-4.5-5S4 6 4 8s1.5 3 3 3M12 9c0-3 2-5 4.5-5S20 6 20 8s-1.5 3-3 3",
  "M5 3c1 4 4 6.5 7 6.5S18 7 19 3M12 9.5a5.7 5.7 0 1 1 0 11.4 5.7 5.7 0 0 1 0-11.4Z",
  "M5 3c4 2.5 10 2.5 14 0M5 21c4-2.5 10-2.5 14 0M9 4.7v14.6M15 4.7v14.6",
  "M4.2 9.5C6 5 14 3.5 20 6.5M7 7.2a2.9 2.9 0 1 1 0 5.8 2.9 2.9 0 0 1 0-5.8ZM19.8 14.5C18 19 10 20.5 4 17.5M17 11a2.9 2.9 0 1 1 0 5.8 2.9 2.9 0 0 1 0-5.8Z",
  "M7 12.2a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM9.3 13.3C8.3 10.5 7 9 7 7c0-2.5 2-4 4.2-4s4.3 1.5 4.3 4.2c0 3.3-3 7-3 10.3 0 2 1.4 3.5 3.3 3.5s2.9-1.3 2.9-2.8",
  "M3 5c1.5 0 2 1 2 2.5V18M5 8c0-2 1-3 2.5-3S10 6 10 8v10M10 8c0-2 1-3 2.5-3S15 6 15 8v9c0 2.5 2 4 4.5 4M15 11c1-1.7 5-2.2 5 1.5S16 19 12.5 21",
  "M4 20.5h16M4 16h5.2C7.6 15 6.5 13.2 6.5 11a5.5 5.5 0 0 1 11 0c0 2.2-1.1 4-2.7 5H20",
  "M3 5c1.5 0 2 1 2 2.5V18M5 8c0-2 1-3 2.5-3S10 6 10 8v10M10 8c0-2 1-3 2.5-3S15 6 15 8v9c0 2 1.5 3 3 3h3.5M19 17.5l2.5 2.5-2.5 2.5",
  "M4 20 20 4M12 4h8v8M6.5 11.5l6 6",
  "M4 5c2 0 3 1.5 3 4v7M7 9c0-2.5 1.5-4 3.5-4S14 6.5 14 9v7c0 3-1.5 5-4 5M14 15.5a3.2 3.2 0 1 1 3.2 3.2c-1.8 0-3.2-1.4-3.2-3.2Z",
  "M3 10l3.5-3L10 10l3.5-3L17 10l3.5-3M3 17l3.5-3 3.5 3 3.5-3 3.5 3 3.5-3",
  "M6 3c4 5 4 13 0 18M18 3c-4 5-4 13 0 18M4.5 12h15",
];
const Symbol = ({ sign, size, className }: { sign: ZodiacSign; size: number; className?: string }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={SYMBOLS[sign.index]} />
  </svg>
);

/** A few faint stars behind the figure, always the same ones. */
const DUST = Array.from({ length: 34 }, (_, i) => [(i * 61.8 + 13) % 200, (i * 38.2 + 7) % 130, 0.35 + ((i * 7) % 5) * 0.13].map((n) => Math.round(n * 100) / 100));

function Sky({ sign }: { sign: ZodiacSign }) {
  const figure = (FIGURES as unknown as Record<string, Figure>)[sign.name];
  return (
    <svg viewBox="0 0 200 130" className="h-full w-full max-w-[380px] overflow-visible py-4" role="img" aria-label={`the constellation ${sign.name.toLowerCase()}`}>
      {DUST.map(([x, y, r]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={r} fill="#CECBF6" opacity=".55" />
      ))}
      <path d={figure.lines} className="draw-lines" pathLength={1} fill="none" stroke="#AFA9EC" strokeOpacity=".7" strokeWidth=".9" strokeLinejoin="round" />
      {figure.stars.map(([x, y, r], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r={r * 2.2} fill="#FFF1D6" opacity=".16" />
          <circle r={r} fill="#FFF7E8" className={i % 3 === 1 ? "twinkle" : undefined} style={i % 3 === 1 ? { animationDelay: `${i * 0.6}s` } : undefined} />
        </g>
      ))}
      {figure.named ? (
        <text x={figure.named[1] + (figure.named[1] > 120 ? -7 : 7)} y={figure.named[2] - 6} textAnchor={figure.named[1] > 120 ? "end" : "start"} fontSize="7.5" fontWeight="600" fill="#FAC775">
          {figure.named[0]}
        </text>
      ) : null}
    </svg>
  );
}

const field = "w-full rounded-sm border border-lavender-200 bg-white px-3 py-2 text-sm text-ink placeholder:text-lavender-400 outline-none! focus:border-lavender-400";
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-lavender-800">
    {label}
    {children}
  </label>
);
const birthdays = { min: "1900-01-01", max: "2030-12-31" };

/** Where the birthplace is, and which clocks it goes by. */
async function findPlace(name: string): Promise<{ lat: number; lon: number; timeZone: string; label: string } | null> {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json`);
  if (!res.ok) throw new Error();
  const hit = (await res.json())?.results?.[0];
  if (typeof hit?.latitude !== "number" || typeof hit.longitude !== "number" || !hit.timezone) return null;
  return { lat: hit.latitude, lon: hit.longitude, timeZone: hit.timezone, label: [hit.name, hit.country].filter(Boolean).join(", ") };
}

function Rising({ birthday }: { birthday: string }) {
  const [time, setTime] = useState("");
  const [place, setPlace] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [rising, setRising] = useState<(AscendantResult & { place: string }) | null>(null);

  async function find(e: React.FormEvent) {
    e.preventDefault();
    setRising(null);
    if (!birthday || !time || !place.trim()) return setNote(`this needs ${[!birthday && "your birthday above", !time && "the time", !place.trim() && "the place"].filter(Boolean).join(" and ")}.`);
    setNote("");
    setBusy(true);
    try {
      const found = await findPlace(place.trim());
      const result = found && ascendantFromBirth(momentThere(birthday, time, found.timeZone), found.lat, found.lon);
      if (result) setRising({ ...result, place: found.label });
      else setNote(`couldn't find "${place.trim()}". try the nearest city.`);
    } catch {
      setNote("couldn't look that place up just now. try again in a moment.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={find} className="mt-4 border-t border-lavender-100 pt-4">
      <p className="mb-2 text-sm font-semibold text-lavender-800">your rising sign</p>
      <div className="grid grid-cols-2 gap-2.5">
        <Field label="time you were born">
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} />
        </Field>
        <Field label="and the place">
          <input type="text" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="a city" className={field} />
        </Field>
      </div>
      <button type="submit" disabled={busy} className="mt-2.5 rounded-pill border border-lavender-200 bg-lavender-50 px-3.5 py-1.5 text-xs font-semibold text-lavender-800 hover:border-lavender-400 disabled:opacity-60">
        {busy ? "looking…" : "✦ find it"}
      </button>
      <div aria-live="polite">
        {note ? <p className="mt-2 text-xs font-medium text-pink-600">{note}</p> : null}
        {rising ? (
          <p className="mt-3 flex items-center gap-3 rounded-sm bg-lavender-50 px-3 py-2.5 text-[13px] leading-snug text-ink/80">
            <Symbol sign={rising.sign} size={28} className="shrink-0 text-lavender-600" />
            <span>
              <strong className="font-semibold text-lavender-800">{rising.sign.name.toLowerCase()}</strong> was coming up in the east over {rising.place}. it&apos;s the face you show first: how you arrive in a room.
            </span>
          </p>
        ) : null}
      </div>
    </form>
  );
}

function Together({ yours }: { yours: ZodiacSign | null }) {
  const [birthday, setBirthday] = useState("");
  const theirs = sunSignFromDate(birthday);
  const pair = yours && theirs ? pairReading(yours, theirs) : null;
  return (
    <div className="mt-4 border-t border-lavender-100 pt-4">
      <p className="mb-2 text-sm font-semibold text-lavender-800">you and someone else</p>
      <Field label="their birthday">
        <input type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} {...birthdays} className={field} />
      </Field>
      {theirs && !yours ? <p className="mt-2 text-xs font-medium text-pink-600">add your own birthday above, too.</p> : null}
      {pair && yours && theirs ? (
        <div className="mt-3 rounded-sm bg-lavender-50 px-3 py-2.5 text-[13px] leading-relaxed text-ink/80">
          <p className="flex items-center gap-2 font-semibold text-lavender-800">
            <Symbol sign={yours} size={20} /> {yours.name.toLowerCase()} and {theirs.name.toLowerCase()} <Symbol sign={theirs} size={20} />
          </p>
          <p className="mt-1">{pair.summary}</p>
          <p className="mt-1">{pair.elementRelation}</p>
        </div>
      ) : null}
    </div>
  );
}

const todaysSign = () => {
  const now = new Date();
  return sunSignFromDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`)!.index;
};

export function Zodiac() {
  const [advanced, setAdvanced] = useState(false);
  const [birthday, setBirthday] = useState("");
  const [shown, setShown] = useState<number | null>(null);
  const [drawn, countDraw] = useDrawn();
  // Whose turn it is depends on the visitor's calendar.
  useEffect(() => setShown(todaysSign()), []);
  const yours = sunSignFromDate(birthday);
  const sign = yours ?? (shown === null ? null : ZODIAC[shown]);

  return (
    <ToolCard
      tint="night"
      label="zodiac"
      title={sign ? sign.name.toLowerCase() : "your stars"}
      advanced={advanced}
      onAdvanced={setAdvanced}
      drawLabel="↻ another sign"
      onDraw={() => {
        countDraw();
        setBirthday("");
        setShown(another(ZODIAC.length, sign?.index ?? null));
      }}
      picture={sign ? <Sky key={`${sign.index}-${drawn}`} sign={sign} /> : null}
    >
      {sign ? (
        <div className="text-lavender-800">
          <p className="flex items-center gap-2 text-sm font-medium text-ink/80">
            <Symbol sign={sign} size={22} className="shrink-0 text-lavender-600" />
            <span>
              {sign.dateRange.toLowerCase().replace(" — ", " to ")} · {sign.modality} {sign.element}, {sign.ruler === "Sun" || sign.ruler === "Moon" ? "the " : ""}
              {sign.ruler.toLowerCase()}&apos;s sign
            </span>
          </p>
          <Quote>{sign.vibe}</Quote>
          <p className="mt-3 text-sm leading-relaxed text-ink/80">
            at their best: {sign.strength} at their worst: {sign.shadow}
          </p>
          <div className="mt-4">
            <Field label="which one is yours? your birthday:">
              <input type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} {...birthdays} className={field} />
            </Field>
          </div>
          {advanced ? (
            <>
              <Rising birthday={yours ? birthday : ""} />
              <Together yours={yours} />
            </>
          ) : null}
        </div>
      ) : null}
    </ToolCard>
  );
}
