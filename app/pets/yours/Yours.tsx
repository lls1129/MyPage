"use client";

// A virtual pet for each visitor. The rules are in lib/pet, without React.

import { useEffect, useState } from "react";
import { unpack, type Pet } from "@/lib/pet/pet";
import { keepPet, usePet } from "@/lib/pet/keep";
import { LOUD, QUIET, useReady } from "../../games/Frame";
import { Adopt } from "./Adopt";
import { Creature } from "./Creature";
import { Home } from "./Home";

export function Yours() {
  const ready = useReady();
  const pet = usePet();
  const [guest, setGuest] = useState<Pet | "broken" | null>(null);

  // A link that brings one along from another phone or computer.
  useEffect(() => {
    const look = () => {
      const link = /^#pet=(.*)$/.exec(location.hash);
      if (!link) return;
      history.replaceState(history.state, "", location.pathname + location.search);
      setGuest(unpack(link[1], Date.now()) ?? "broken");
    };
    look();
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, []);

  if (!ready) return <div aria-hidden className="min-h-[70svh]" />;
  if (guest && guest !== "broken")
    return (
      <Asks looks={guest} title={`${guest.name} is at the door`}>
        <p>
          {pet ? `there’s only room for one. if ${guest.name} moves in, ${pet.name} has to leave this browser for good.` : `${guest.name} would like to live in this browser, too.`}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            className={LOUD}
            onClick={() => {
              keepPet(guest);
              setGuest(null);
            }}
          >
            {pet ? `let ${guest.name} in instead` : `let ${guest.name} in`}
          </button>
          <button type="button" className={QUIET} onClick={() => setGuest(null)}>
            {pet ? `no, keep ${pet.name}` : "not now"}
          </button>
        </div>
      </Asks>
    );
  return (
    <>
      {guest === "broken" ? (
        <p role="alert" className="mb-4 rounded-lg border border-pink-100 bg-white px-4 py-3 text-sm font-semibold text-pink-700">
          a part of this link is missing. copy it once more on the other device, the whole of it.
        </p>
      ) : null}
      {pet ? <Home pet={pet} /> : <Adopt />}
    </>
  );
}

function Asks({ looks, title, children }: { looks: Pet; title: string; children: React.ReactNode }) {
  return (
    <section className="mx-auto max-w-md rounded-lg border border-pink-100 bg-white p-6 text-center shadow-soft">
      <svg viewBox="-80 -175 160 185" aria-hidden className="mx-auto h-44" fill="none">
        <Creature looks={looks} face="happy" />
      </svg>
      <h1 className="mt-2 font-script text-[32px] leading-tight text-pink-600">{title}</h1>
      <div className="mt-2 text-sm text-ink/80">{children}</div>
    </section>
  );
}
