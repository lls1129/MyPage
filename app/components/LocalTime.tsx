"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_LOCATION } from "@/lib/astronomy/location";
import { clockTime, monthDay } from "@/lib/clock";

const never = () => () => {};
/** False on the server and while its page is taken over: until then only the
 *  site's own time zone is known, not the one of this device. */
export const useHere = () => useSyncExternalStore(never, () => true, () => false);

/** "dec 28, 9:00 am", with the year when it's another one than now. */
export function momentLabel(iso: string, timeZone?: string): string {
  const year = (at: Date) => at.toLocaleDateString("en-US", { year: "numeric", timeZone });
  const at = new Date(iso);
  return `${monthDay(at, timeZone)}${year(at) === year(new Date()) ? "" : ` ${year(at)}`}, ${clockTime(at, timeZone)}`;
}

/** A moment, in the time of whoever looks at it. */
export function LocalTime({ iso }: { iso: string }) {
  return <time dateTime={iso}>{momentLabel(iso, useHere() ? undefined : DEFAULT_LOCATION.timezone)}</time>;
}
