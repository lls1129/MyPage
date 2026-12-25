import type { IssPass, IssPassesResult } from "@/lib/astronomy/iss";
import { clockTime, monthDay, weekday } from "@/lib/clock";

const DAY = 86_400_000;
function dayName(at: string, timezone: string, now: Date): string {
  const key = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: timezone }); // YYYY-MM-DD
  const date = new Date(at);
  // (Before five in the morning it's still "tonight" for whoever stays up.)
  if (key(date) === key(now)) return "today";
  if (key(date) === key(new Date(now.getTime() + DAY))) return "tomorrow";
  return weekday(date, timezone);
}

/** When the space station can be seen from here: it's lit, the sky is dark. */
export function IssPanel({ result, timezone, nowISO }: { result: IssPassesResult; timezone: string; nowISO: string }) {
  const now = new Date(nowISO);
  return (
    <section id="station" className="scroll-mt-6 rounded-lg bg-white border border-pink-100 shadow-soft p-5 md:p-6">
      <h2 className="label text-lavender-600">space station ✦</h2>
      <p className="font-script text-pink-600 text-[30px] leading-none mt-1.5">when it flies over</p>

      {result.kind === "unavailable" ? (
        <p className="text-sm text-ink/75 mt-3">couldn&apos;t find out where the station is right now. try again in a bit.</p>
      ) : result.passes.length === 0 ? (
        <p className="text-sm text-ink/75 mt-3 max-w-prose">
          it can&apos;t be seen from here in the next three days. the station
          has to be in sunlight while your sky is dark, so it comes in seasons ✦
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {result.passes.map((p) => (
            <li key={p.start} className="flex items-center gap-4 rounded-md border border-lavender-100 bg-lavender-50/60 px-4 py-3">
              <Arc pass={p} />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-lavender-600">{dayName(p.start, timezone, now)}</p>
                <p className="font-script text-pink-800 text-[24px] leading-tight">{clockTime(p.start, timezone)}</p>
                <p className="text-xs text-ink/75 mt-0.5">
                  up to {p.maxElevationDeg}°, {p.durationMin} min
                  {p.maxElevationDeg >= 40 ? <span className="block font-semibold text-amber-600">high and bright ✦</span> : null}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-ink/60 mt-3">
        look for a bright dot that glides along without blinking
        {result.kind === "ok" ? `. worked out from its orbit of ${monthDay(result.tleEpoch, timezone)} (CelesTrak)` : ""}.
      </p>
    </section>
  );
}

/** Its way across the sky: the higher the arc, the higher it climbs. */
function Arc({ pass }: { pass: IssPass }) {
  const top = 44 - 38 * (pass.maxElevationDeg / 90);
  return (
    <svg viewBox="0 0 100 58" className="w-[100px] shrink-0" role="img" aria-label={`from ${pass.startDir} to ${pass.endDir}`}>
      <path d="M8 44A42 38 0 0 1 92 44Z" fill="#26215C" />
      {[[30, 26], [52, 13], [70, 28], [44, 33], [62, 38], [22, 38], [80, 38]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 ? 0.6 : 1} fill="#FFFAF3" opacity=".7" />
      ))}
      <path d={`M14 43Q50 ${2 * top - 43} 86 43`} fill="none" stroke="#FAC775" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="0.1 4.2" />
      <circle cx="50" cy={top} r="3" fill="#FFFAF3" stroke="#FAC775" strokeWidth="1.5" />
      <path d="M4 44H96" stroke="#AFA9EC" strokeWidth="1.5" strokeLinecap="round" />
      <g fontSize="9" fontWeight="700" fill="#534AB7" textAnchor="middle">
        <text x="14" y="55">{pass.startDir}</text>
        <text x="86" y="55">{pass.endDir}</text>
      </g>
    </svg>
  );
}
