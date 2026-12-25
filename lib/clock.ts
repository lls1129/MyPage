// Times and days, written the same way everywhere: "9:15 pm", "dec 24".
// (For the dates of photos see photo-date.ts.)

/** Some systems put a narrow space before "pm", others a normal one. */
const plain = (s: string) => s.replace(/\s/g, " ").toLowerCase();

/** "9:15 pm", or "—" when there is no such moment (a day without sunset). */
export function clockTime(at: Date | string | number | null | undefined, timeZone?: string): string {
  const date = at === null || at === undefined ? null : new Date(at);
  if (!date || Number.isNaN(date.getTime())) return "—";
  return plain(date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone }));
}

/** "dec 24" */
export const monthDay = (at: Date | string | number, timeZone?: string) => plain(new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone }));

/** "thursday" */
export const weekday = (at: Date | string | number, timeZone?: string) => plain(new Date(at).toLocaleDateString("en-US", { weekday: "long", timeZone }));

/** "11 h 18 min" */
export function duration(minutes: number): string {
  const all = Math.round(minutes);
  const [h, m] = [Math.floor(all / 60), all % 60];
  return [h ? `${h} h` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" ");
}

/** "right now", "in 40 min", "3 h ago", "tomorrow", "in 6 days" */
export function fromNow(minutes: number): string {
  const n = Math.abs(minutes);
  if (n < 3) return "right now";
  const days = Math.round(n / 1440);
  if (n >= 1440 && days === 1) return minutes < 0 ? "yesterday" : "tomorrow";
  const span = n < 90 ? `${Math.round(n)} min` : n < 1440 ? `${Math.round(n / 30) / 2} h` : `${days} days`;
  return minutes < 0 ? `${span} ago` : `in ${span}`;
}

/** How long, or how far into it: 83.4 seconds → "1:23" */
export function clipTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds + 0.05));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
