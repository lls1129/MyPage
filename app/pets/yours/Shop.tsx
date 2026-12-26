"use client";

import { useState } from "react";
import type { Pet } from "@/lib/pet/pet";
import { buy } from "@/lib/pet/pet";
import { act } from "@/lib/pet/keep";
import { play } from "@/lib/games/sound";
import { FOODS, SLOTS, THINGS, type Food, type Slot } from "@/lib/pet/things";
import { Choice } from "../../games/Frame";
import type { Face } from "./Creature";
import { ThingPicture } from "./room";
import { MEALS } from "./things-drawn";

const TILES = "grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2";
const TILE = "flex flex-col items-center gap-0.5 rounded-md border bg-white px-1 pb-1.5 pt-2 text-center text-[11px] font-semibold leading-tight transition-colors";

export function Kitchen({ pet, onFeed }: { pet: Pet; onFeed: (id: Food) => void }) {
  const known = pet.diary.some((d) => d.what.startsWith("likes:"));
  return (
    <ul aria-label="food" className={TILES}>
      {FOODS.map((f) => (
        <li key={f.id}>
          <button type="button" data-food={f.id} onClick={() => onFeed(f.id)} className={`${TILE} h-full w-full border-pink-100 text-pink-800 hover:border-pink-200 ${pet.petals < f.price ? "opacity-55" : ""}`}>
            <svg viewBox="-20 -20 40 40" aria-hidden className="h-10 w-10" fill="none" strokeLinecap="round" strokeLinejoin="round">
              {MEALS[f.id]}
            </svg>
            <span>
              {f.name}
              {known && pet.likes === f.id ? <span aria-label=", the favourite"> ♥</span> : null}
            </span>
            <span className="mt-auto font-medium text-ink/65">{f.price ? `${f.price} ✿` : "free"}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const WEAR: Slot[] = ["head", "neck", "face"];
/** Clothes and furniture. What it has already can be put on and away again. */
export function Shop({ pet, onSay }: { pet: Pet; onSay: (text: string, face?: Face, ms?: number) => void }) {
  const [what, setWhat] = useState<"wear" | "room">("wear");
  return (
    <div className="flex flex-col gap-3">
      <Choice label="what kind of things" options={[["wear", "to wear"], ["room", "for the room"]] as const} value={what} onChoose={setWhat} />
      {SLOTS.filter((s) => WEAR.includes(s.slot) === (what === "wear")).map(({ slot, name }) => (
        <div key={slot}>
          <h2 className="label mb-1.5 text-[10px] text-lavender-600">{name}</h2>
          <ul className={TILES}>
            {THINGS.filter((t) => t.slot === slot).map((t) => {
              const owns = pet.owns.includes(t.id);
              const on = pet.has[slot] === t.id;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    data-thing={t.id}
                    aria-pressed={owns ? on : undefined}
                    onClick={() => {
                      const done = act((p, now) => buy(p, t.id, now));
                      if (!done) return;
                      if (done.why) return onSay(`${t.price - done.pet.petals} ✿ more, then we can.`);
                      play(owns ? "tap" : "better", 2);
                      if (!owns) onSay("for me? thank you!", "love");
                    }}
                    className={`${TILE} h-full w-full ${on ? "border-lavender-400 bg-lavender-100! text-lavender-800" : "border-pink-100 text-pink-800 hover:border-pink-200"} ${!owns && pet.petals < t.price ? "opacity-55" : ""}`}
                  >
                    <ThingPicture id={t.id} />
                    {t.name}
                    <span className="mt-auto font-medium text-ink/65">{on ? "in use" : owns ? "yours" : `${t.price} ✿`}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
