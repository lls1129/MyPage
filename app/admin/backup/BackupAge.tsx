import { DEFAULT_LOCATION } from "@/lib/astronomy/location";

const DAY = 86_400_000;

/** "last one: December 24, 2026", louder when that is a while ago. */
export function BackupAge({ last }: { last: Date | null }) {
  const days = last ? Math.floor((Date.now() - last.getTime()) / DAY) : null;
  const late = days === null || days > 60;
  const when = last?.toLocaleDateString("en-US", {
    timeZone: DEFAULT_LOCATION.timezone,
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  return (
    <p className={"text-xs mt-1.5 font-semibold " + (late ? "text-amber-900" : "text-lavender-600")}>
      {when ? `last one: ${when}${late ? " — time for a new one" : ""}` : "you haven’t made one yet"}
    </p>
  );
}
