"use client";

// Small soft sounds for the games, made by the browser itself. Off until
// somebody switches them on; the choice is remembered in this browser.

import { useSyncExternalStore } from "react";

const KEY = "mw_game_sound";
const EVENT = "mw-game-sound";

export type Sound = "tap" | "good" | "better" | "oh" | "win";

/** Notes that sound well in any order (C D E G A …), in Hz. */
const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

let context: AudioContext | null = null;

/** Where nothing can be kept, it's remembered until the page is closed. */
let forgetful: boolean | null = null;
function isOn() {
  if (forgetful !== null) return forgetful;
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

function pluck(at: number, frequency: number, volume: number, lasts: number, type: OscillatorType = "sine") {
  const [tone, level] = [context!.createOscillator(), context!.createGain()];
  tone.type = type;
  tone.frequency.value = frequency;
  level.gain.setValueAtTime(0.0001, at);
  level.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  level.gain.exponentialRampToValueAtTime(0.0001, at + lasts);
  tone.connect(level).connect(context!.destination);
  tone.start(at);
  tone.stop(at + lasts + 0.02);
}

/** An iPhone only allows sounds after a touch, and forgets that when one was
 *  somewhere else meanwhile. So each touch or key asks again. */
export async function wake() {
  if (!isOn()) return;
  try {
    context ??= new AudioContext();
    if (context.state !== "running") await context.resume();
  } catch {
    // No sound here, then.
  }
}

/** `height`: 0 and up, higher and higher. */
export function play(sound: Sound, height = 0) {
  // (While it isn't running, sounds would wait and then come all at once.)
  if (!isOn() || context?.state !== "running") return;
  try {
    const now = context.currentTime;
    const note = (n: number) => NOTES[Math.min(NOTES.length - 1, Math.max(0, n))];
    if (sound === "tap") pluck(now, 392, 0.05, 0.09, "triangle");
    else if (sound === "good") pluck(now, note(height), 0.1, 0.32);
    else if (sound === "better") [0, 2].forEach((n, i) => pluck(now + i * 0.07, note(height + n), 0.1, 0.4));
    else if (sound === "oh") [330, 262].forEach((f, i) => pluck(now + i * 0.11, f, 0.09, 0.3, "triangle"));
    else [0, 2, 3, 5].forEach((n, i) => pluck(now + i * 0.11, note(n), 0.11, 0.7));
  } catch {
    // No sound here, then.
  }
}

function subscribe(tell: () => void) {
  window.addEventListener(EVENT, tell);
  return () => window.removeEventListener(EVENT, tell);
}

export function useSound(): [boolean, () => void] {
  const on = useSyncExternalStore(subscribe, isOn, () => false);
  return [
    on,
    () => {
      try {
        localStorage.setItem(KEY, on ? "off" : "on");
      } catch {
        forgetful = !on;
      }
      window.dispatchEvent(new Event(EVENT));
      void wake().then(() => play("good", 2));
    },
  ];
}
