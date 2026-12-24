// Dates on photos, in one place.
//
// A photo's date is a calendar day ("we were there on Dec 20"), so every
// visitor should see the same day wherever they are, and the server and
// the browser have to agree on it. Two kinds of values are stored:
//
//   from the camera  an exact moment, read as a day in the site's home
//                    time zone
//   typed by hand    noon UTC on that day, which is the same calendar day
//                    in nearly every time zone
//
// Older hand-typed astrophoto dates were stored as midnight UTC; those
// are read in UTC, so they keep showing the day that was typed.

import { DEFAULT_LOCATION } from "./astronomy/location";

const HOME_ZONE = DEFAULT_LOCATION.timezone;
const DAY_MS = 86_400_000;

function zoneFor(d: Date): string {
  return d.getTime() % DAY_MS === 0 ? "UTC" : HOME_ZONE;
}

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export type CalendarDay = { y: number; m: number; d: number };

export function dayInZone(date: Date, timeZone: string): CalendarDay {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

/** The calendar day a stored photo date stands for. */
export function photoDay(iso: string | null | undefined): CalendarDay | null {
  const d = parse(iso);
  return d ? dayInZone(d, zoneFor(d)) : null;
}

/** "December 20, 2026" (or "Dec 20, 2026" with month: "short"). */
export function photoDateLabel(
  iso: string | null | undefined,
  month: "long" | "short" = "long"
): string | null {
  const d = parse(iso);
  if (!d) return null;
  return d.toLocaleDateString("en-US", {
    timeZone: zoneFor(d),
    month,
    day: "numeric",
    year: "numeric",
  });
}

/** Value for <input type="date">: "2026-12-20", or "" without a date. */
export function dateInputValue(iso: string | null | undefined): string {
  const day = photoDay(iso);
  if (!day) return "";
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(day.y, 4)}-${pad(day.m)}-${pad(day.d)}`;
}

/** What to store for a day typed as "2026-12-20"; null when it isn't a
 *  real calendar day. */
export function storedDateFromInput(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T12:00:00.000Z`;
  const d = new Date(iso);
  // new Date() rolls "2026-02-31" over to March; that isn't what was typed.
  if (Number.isNaN(d.getTime()) || d.toISOString() !== iso) return null;
  return iso;
}

/**
 * Reads a date field out of a form.
 *   undefined  leave the stored date alone (no such field, or not changed)
 *   null       the date was cleared
 *   string     the new value to store
 * `was` is the day the field showed when the form opened, so saving an
 * untouched form keeps the camera's exact time.
 */
export function dateChangeFromForm(
  value: FormDataEntryValue | null,
  was: FormDataEntryValue | null
): { ok: true; date: string | null | undefined } | { ok: false; error: string } {
  if (typeof value !== "string") return { ok: true, date: undefined };
  const v = value.trim();
  if (typeof was === "string" && v === was.trim()) return { ok: true, date: undefined };
  if (v === "") return { ok: true, date: null };
  const date = storedDateFromInput(v);
  return date ? { ok: true, date } : { ok: false, error: `"${v}" isn't a date. Use year-month-day, like 2026-04-15.` };
}
