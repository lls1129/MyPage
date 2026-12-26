"use client";

// The best results of a visitor, kept in this browser only (localStorage).

import { useSyncExternalStore } from "react";

const KEY = "mw_games";
const EVENT = "mw-games";

type Bests = Record<string, number>;

let raw: string | null = null;
let bests: Bests = {};
const NONE: Bests = {};
/** Where nothing can be kept, they're remembered until the page is closed. */
let forgetful: Bests | null = null;
function snapshot(): Bests {
  if (forgetful) return forgetful;
  let now: string | null = null;
  try {
    now = localStorage.getItem(KEY);
  } catch {
    return NONE; // (storage switched off)
  }
  if (now === raw) return bests;
  raw = now;
  try {
    const v = JSON.parse(now ?? "{}");
    bests = Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter((e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1])));
  } catch {
    bests = {};
  }
  return bests;
}

function subscribe(tell: () => void) {
  const other = (e: StorageEvent) => (e.key === KEY || e.key === null) && tell();
  window.addEventListener(EVENT, tell);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener(EVENT, tell);
    window.removeEventListener("storage", other);
  };
}

/** All of them, such as { "moons": 2340, "pairs:8": 11 }. */
export const useBests = () => useSyncExternalStore(subscribe, snapshot, () => NONE);

/** Whether `value` is better than what there was. If so, it's kept. */
export function keepBest(what: string, value: number, less: "is better" | "is worse" = "is worse"): boolean {
  const before = snapshot()[what];
  if (before !== undefined && (less === "is better" ? value >= before : value <= before)) return false;
  const now = { ...snapshot(), [what]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    forgetful = now;
  }
  window.dispatchEvent(new Event(EVENT));
  return true;
}
