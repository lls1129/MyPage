import type { IssPassesResult } from "@/lib/astronomy/iss";

function fmtDay(d: Date, tz: string, now: Date): string {
  const key = (x: Date) =>
    x.toLocaleDateString("en-CA", { timeZone: tz }); // YYYY-MM-DD
  const today = key(now);
  const tomorrow = key(new Date(now.getTime() + 86400_000));
  const k = key(d);
  if (k === today) return "tonight";
  if (k === tomorrow) return "tomorrow";
  return d.toLocaleDateString("en-US", { weekday: "short", timeZone: tz });
}

function fmtTime(d: Date, tz: string): string {
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: tz,
  });
}

// Next visible ISS passes (sunlit station, dark sky, >10° up) over the
// selected location, from lib/astronomy/iss.ts. Server component.
export function IssPanel({
  result,
  timezone,
  nowISO,
}: {
  result: IssPassesResult;
  timezone: string;
  nowISO: string;
}) {
  const now = new Date(nowISO);
  return (
    <section className="rounded-lg bg-white border border-pink-100 shadow-soft p-5 md:p-6">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <div>
          <p className="label text-lavender-600 mb-1">space station ✦</p>
          <h2 className="font-script text-pink-600 text-3xl leading-none">
            ISS passes
          </h2>
        </div>
        <p className="text-[11px] text-ink/60 font-semibold">
          next 3 days · visible passes only
        </p>
      </div>

      {result.kind === "unavailable" ? (
        <p className="text-sm text-ink/75 mt-3">
          couldn&apos;t fetch the station&apos;s orbit right now — try again in a bit.
        </p>
      ) : result.passes.length === 0 ? (
        <p className="text-sm text-ink/75 mt-3">
          no visible passes in the next 3 days from here. the station needs
          to be sunlit while your sky is dark, so it comes in seasons ✦
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {result.passes.map((p) => {
            const start = new Date(p.start);
            const bright = p.maxElevationDeg >= 40;
            return (
              <li
                key={p.start}
                className="rounded-md border border-lavender-100 bg-lavender-50/60 px-4 py-3"
              >
                <p className="text-[11px] uppercase tracking-wider font-semibold text-lavender-600">
                  {fmtDay(start, timezone, now)}
                </p>
                <p className="font-mono text-pink-800 text-lg leading-tight">
                  {fmtTime(start, timezone)}
                </p>
                <p className="text-sm text-ink/85 mt-1">
                  {p.startDir} → {p.endDir} · up to{" "}
                  <span className="font-semibold">{p.maxElevationDeg}°</span>
                </p>
                <p className="text-[11px] text-ink/60 mt-0.5">
                  ~{p.durationMin} min visible
                  {bright ? " · high + bright ✦" : ""}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-[10px] text-ink/50 mt-3">
        predicted from CelesTrak orbital elements via SGP4
        {result.kind === "ok"
          ? ` (epoch ${new Date(result.tleEpoch).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })})`
          : ""}
        . look for a steady, bright, fast-moving dot — no blinking.
      </p>
    </section>
  );
}
