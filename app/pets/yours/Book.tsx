"use client";

import { useState } from "react";
import { cleanName, lineOf, MAX_NAME, pack, type Pet } from "@/lib/pet/pet";
import { act, keepPet } from "@/lib/pet/keep";
import { FINDS } from "@/lib/pet/things";
import { QUIET } from "../../games/Frame";
import { FindPicture } from "./room";

/** Its diary, what it has found, and everything about where it lives. */
export function Book({ pet }: { pet: Pet }) {
  const [name, setName] = useState(pet.name);
  const [link, setLink] = useState<{ url: string; copied: boolean } | null>(null);
  const next = cleanName(name);
  const day = (at: number) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();

  const share = async () => {
    const url = `${location.origin}/pets/yours#pet=${pack(pet)}`;
    let copied = true;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      copied = false;
    }
    setLink({ url, copied });
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-lg border border-pink-100 bg-white p-4">
        <h2 className="label mb-2 text-lavender-600">dear diary</h2>
        <ul data-diary className="flex max-h-52 flex-col gap-1.5 overflow-y-auto text-sm text-ink/85">
          {pet.diary.toReversed().map((d, i) => (
            <li key={i} className="flex gap-3">
              <span className="w-12 shrink-0 text-ink/60">{day(d.at)}</span>
              <span className="min-w-0">{lineOf(d.what, pet.name)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="label mb-1.5 text-lavender-600">
          found on walks · {pet.found.length} of {FINDS.length}
        </h2>
        <ul className="grid grid-cols-6 gap-1.5">
          {FINDS.map((f) => {
            const has = pet.found.includes(f.id);
            return (
              <li key={f.id} title={has ? f.name : undefined} className={`flex aspect-square items-center justify-center rounded-md border ${has ? "border-pink-100 bg-white" : "border-dashed border-pink-100 text-pink-200"}`}>
                {has ? (
                  <>
                    <FindPicture id={f.id} />
                    <span className="sr-only">{f.name}</span>
                  </>
                ) : (
                  <span aria-label="not found yet">?</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (next) act((p) => ({ pet: { ...p, name: next } }));
        }}
      >
        <label className="min-w-0 flex-1 text-sm font-semibold text-pink-800">
          its name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_NAME} autoComplete="off" className="mt-1 block w-full rounded-md border border-pink-100 bg-white px-3 py-1.5 text-base font-medium text-ink outline-none focus:border-pink-400" />
        </label>
        <button type="submit" disabled={!next || next === pet.name} className={QUIET}>
          save
        </button>
      </form>
      <div className="text-[13px] leading-relaxed text-ink/80">
        <div className="mb-2 flex flex-wrap gap-2">
          <button type="button" className={QUIET} onClick={share}>
            take {pet.name} to another device
          </button>
          <button
            type="button"
            className={QUIET}
            onClick={() => {
              if (window.confirm(`say goodbye to ${pet.name}? everything it has is gone then, and nobody can bring it back.`)) keepPet(null);
            }}
          >
            say goodbye
          </button>
        </div>
        {link ? (
          <div role="status">
            <p>{link.copied ? "the link is copied. " : "copy this link. "}open it on your other phone or computer. all of {pet.name} is inside the link, as it is right now.</p>
            {link.copied ? null : <input readOnly value={link.url} aria-label="the link" onFocus={(e) => e.target.select()} className="mt-2 block w-full rounded-md border border-pink-100 bg-white px-3 py-1.5 text-base text-ink" />}
          </div>
        ) : (
          <p>{pet.name} lives in this browser only. when you clear the browser’s data, it’s gone, too.</p>
        )}
      </div>
    </div>
  );
}
