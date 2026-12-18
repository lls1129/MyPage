"use client";

// A visitor's ♡ favourite photos, kept in this browser only
// (localStorage). Components subscribe via useFavorites().

import { useSyncExternalStore } from "react";

const KEY = "mw_favs";
const EVENT = "mw-favs";
const MAX = 500;

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

let cache: string[] | null = null;
let cacheRaw: string | null = null;
function snapshot(): string[] {
  const raw = typeof window === "undefined" ? null : localStorage.getItem(KEY);
  if (cache && raw === cacheRaw) return cache;
  cacheRaw = raw;
  cache = read();
  return cache;
}
const EMPTY: string[] = [];

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFavorites(): string[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

export function toggleFavorite(id: string): boolean {
  const cur = read();
  const has = cur.includes(id);
  const next = has ? cur.filter((x) => x !== id) : [id, ...cur].slice(0, MAX);
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
  return !has;
}

export function removeFavorites(ids: string[]) {
  const drop = new Set(ids);
  localStorage.setItem(KEY, JSON.stringify(read().filter((x) => !drop.has(x))));
  window.dispatchEvent(new Event(EVENT));
}
