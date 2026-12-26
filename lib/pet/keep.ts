"use client";

// The virtual pet lives in this browser only (localStorage).

import { useSyncExternalStore } from "react";
import { pass, played, readPet, type Pet } from "./pet";

/** (Also known to `Ending` in app/games/Frame.tsx and to PetDoor.) */
const KEY = "mw_pet";
const EVENT = "mw-pet";

let raw: string | null = null;
let pet: Pet | null = null;
/** Where nothing can be kept, it stays until the page is closed. */
let forgetful = false;

function snapshot(): Pet | null {
  if (forgetful) return pet;
  let now: string | null = null;
  try {
    now = localStorage.getItem(KEY);
  } catch {
    return pet;
  }
  if (now === raw) return pet;
  raw = now;
  try {
    pet = readPet(JSON.parse(now ?? "null"), Date.now());
  } catch {
    pet = null;
  }
  return pet;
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

export const usePet = () => useSyncExternalStore(subscribe, snapshot, () => null);

export function keepPet(next: Pet | null) {
  pet = next;
  try {
    if (next) localStorage.setItem(KEY, (raw = JSON.stringify(next)));
    else localStorage.removeItem(KEY), (raw = null);
  } catch {
    forgetful = true;
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Does something with it, as it is right now. */
export function act<T extends { pet: Pet }>(what: (pet: Pet, now: number) => T): T | null {
  const before = snapshot();
  if (!before) return null;
  const now = Date.now();
  const done = what(pass(before, now), now);
  keepPet(done.pet);
  return done;
}

/** After a round of a game. */
export function afterRound(): { name: string; petals: number } | null {
  const done = act(played);
  return done && done.petals ? { name: done.pet.name, petals: done.petals } : null;
}
