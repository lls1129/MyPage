"use client";

import Link from "next/link";
import { useState } from "react";
import { adopt, cleanName, MAX_NAME } from "@/lib/pet/pet";
import { keepPet } from "@/lib/pet/keep";
import { FURS, KINDS, MARKS, type Fur, type Kind, type Mark } from "@/lib/pet/things";
import { Choice, LOUD, ROUND, SoundButtons } from "../../games/Frame";
import { Creature } from "./Creature";

/** Who should it be? */
export function Adopt() {
  const [kind, setKind] = useState<Kind>("cat");
  const [fur, setFur] = useState<Fur>("honey");
  const [mark, setMark] = useState<Mark>("plain");
  const [name, setName] = useState("");
  const here = { kind, fur, mark, has: {} };
  return (
    <section data-game="adopt" className="grid gap-x-10 gap-y-5 wide:grid-cols-2 wide:items-center">
      <header className="flex items-center gap-2.5 wide:col-span-2">
        <Link href="/pets" aria-label="all pets" className={ROUND}>
          ←
        </Link>
        <h1 className="min-w-0 flex-1 font-script text-[32px] leading-none text-pink-600 wide:text-[38px]">a pet of your own</h1>
        <SoundButtons />
      </header>
      <div className="flex flex-col items-center rounded-lg border-2 border-pink-100 bg-white p-4 shadow-soft">
        <svg viewBox="-90 -180 180 195" role="img" aria-label={`a ${fur} ${kind}`} className="h-44 wide:h-72" fill="none">
          <ellipse rx="66" ry="11" cy="1" fill="var(--color-pink-100)" fillOpacity=".7" />
          <g className="pet-breathes">
            <Creature looks={here} face={cleanName(name) ? "happy" : "open"} />
          </g>
        </svg>
        <p className="font-script text-[26px] leading-tight text-pink-800">{cleanName(name) || "who am i?"}</p>
      </div>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          keepPet(adopt({ name, kind, fur, mark }, Date.now()));
          window.scrollTo({ top: 0 });
        }}
      >
        <div role="group" aria-label="animal" className="grid grid-cols-5 gap-2">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={k.id === kind}
              onClick={() => setKind(k.id)}
              className={`rounded-md border-2 px-1 pb-1.5 pt-2 text-xs font-semibold ${k.id === kind ? "border-lavender-400 bg-lavender-100 text-lavender-800" : "border-pink-100 bg-white text-pink-800 hover:border-pink-200"}`}
            >
              <svg viewBox="-80 -170 160 178" aria-hidden className="mx-auto block w-full max-w-16" fill="none">
                <Creature looks={{ kind: k.id, fur, mark: "plain", has: {} }} />
              </svg>
              {k.name}
            </button>
          ))}
        </div>
        <div role="group" aria-label="fur" className="flex flex-wrap gap-2">
          {FURS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === fur}
              aria-label={f.name}
              title={f.name}
              onClick={() => setFur(f.id)}
              className={`h-9 w-9 rounded-full border-2 ${f.id === fur ? "outline-2 outline-offset-2 outline-lavender-400" : ""}`}
              style={{ background: f.fur, borderColor: f.edge }}
            />
          ))}
        </div>
        <Choice label="markings" options={MARKS.map((m) => [m.id, m.name] as const)} value={mark} onChoose={setMark} />
        <label className="block text-sm font-semibold text-pink-800">
          its name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_NAME}
            placeholder="mochi"
            autoComplete="off"
            enterKeyHint="done"
            className="mt-1 block w-full max-w-xs rounded-md border border-pink-100 bg-white px-3 py-2 text-base font-medium text-ink outline-none focus:border-pink-400"
          />
        </label>
        <button type="submit" className={`${LOUD} self-start`}>
          take {cleanName(name) || "mochi"} home
        </button>
        <p className="max-w-prose text-[13px] leading-relaxed text-ink/75">
          it lives in this browser, and nobody else can see it. it’s fine when you’re gone for a while: it never runs away, and it’s always glad to see you.
        </p>
      </form>
    </section>
  );
}
