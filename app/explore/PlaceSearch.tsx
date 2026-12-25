"use client";

import { useEffect, useRef, useState } from "react";
import { matcher } from "@/lib/match";
import type { PinBody } from "@/lib/supabase/pins";
import { findOnEarth, findOnMoon, kmBetween, type PinChoice, type Spot } from "./spots";

const PLACEHOLDER = { both: "kyoto, yosemite, tycho…", earth: "kyoto, yosemite…", moon: "tycho, sea of rains…" };

/** Type a place and choose one of the spots with that name. */
export function PlaceSearch({
  on,
  pins = [],
  busy = false,
  onChoose,
}: {
  /** Look only there. Otherwise on the earth and the moon. */
  on?: PinBody;
  /** The admin's own pins, to be chosen as well. They come first. */
  pins?: PinChoice[];
  busy?: boolean;
  onChoose: (choice: PinChoice | Spot) => void;
}) {
  const [text, setText] = useState("");
  const [earth, setEarth] = useState<{ question: string; spots: Spot[] | "asking" | "failed" } | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // (With a finger, not before it's tapped: the keyboard covers a lot.)
    if (window.matchMedia("(hover: hover)").matches) field.current?.focus({ preventScroll: true });
  }, []);

  const question = text.trim();
  const answer = earth?.question === question ? earth.spots : null;
  const spots = [...(on === "earth" ? [] : findOnMoon(question)), ...(Array.isArray(answer) ? answer : [])];
  const matches = matcher(question);
  const own = pins
    .map((pin) => ({ pin, spot: spots.find((s) => kmBetween(pin, s) < 1) }))
    .filter(({ pin, spot }) => !question || spot || matches(pin.name))
    .slice(0, 6);
  // A spot that has a pin doesn't need another one.
  const others = spots.filter((s) => !own.some((o) => kmBetween(o.pin, s) < 1));

  async function find() {
    if (!question || on === "moon" || answer === "asking") return;
    setEarth({ question, spots: "asking" });
    const found = await findOnEarth(question).catch(() => "failed" as const);
    // Unless something else was asked in the meantime.
    setEarth((now) => (now?.question === question ? { question, spots: found } : now));
  }

  return (
    <div className="flex flex-col gap-2" data-testid="place-search">
      <form
        className="flex gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          find();
        }}
      >
        <input
          ref={field}
          type="search"
          enterKeyHint="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="a place"
          placeholder={PLACEHOLDER[on ?? "both"]}
          maxLength={100}
          className="min-w-0 flex-1 bg-pink-50 border border-pink-100 rounded-sm px-2 py-1.5 text-[16px] sm:text-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-200"
        />
        {on === "moon" ? null : (
          <button
            type="submit"
            disabled={!question || answer === "asking"}
            className="rounded-pill bg-pink-300 text-white border border-pink-300 px-3 py-1 text-[11px] font-semibold disabled:opacity-50"
          >
            find
          </button>
        )}
      </form>
      {own.length || others.length ? (
        <ul className="flex flex-col gap-0.5 -mx-1.5">
          {question ? null : <li className="px-1.5 text-[11px] text-ink/70">or one of your pins:</li>}
          {own.map(({ pin, spot }) => (
            <Choice
              key={pin.id}
              busy={busy}
              onClick={() => onChoose(pin)}
              icon="📍"
              name={pin.name}
              about={!question ? "" : spot && spot.name !== pin.name ? `your pin at ${spot.name}` : "your pin"}
            />
          ))}
          {others.map((s) => (
            <Choice
              key={`${s.name}/${s.lat}/${s.lon}`}
              busy={busy}
              onClick={() => onChoose(s)}
              icon={s.body === "moon" ? "🌙" : "🌍"}
              name={s.name}
              about={s.about}
            />
          ))}
        </ul>
      ) : null}
      <p role="status" className="text-[11px] text-ink/70 empty:hidden">
        {answer === "asking"
          ? "looking…"
          : answer === "failed"
            ? "the place search didn’t answer. try again in a moment."
            : answer && !answer.length
              ? `no place called “${question}” found.`
              : on === "moon" && question && !others.length
                ? `nothing called “${question}” in the list. tap the spot instead.`
                : null}
      </p>
      {on === "moon" ? null : (
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="self-start text-[10px] text-ink/60 hover:text-pink-600"
        >
          places © OpenStreetMap
        </a>
      )}
    </div>
  );
}

function Choice({
  busy,
  onClick,
  icon,
  name,
  about,
}: {
  busy: boolean;
  onClick: () => void;
  icon: string;
  name: string;
  about: string;
}) {
  return (
    <li>
      <button
        type="button"
        disabled={busy}
        onClick={onClick}
        className="flex w-full items-baseline gap-1.5 rounded-sm px-1.5 py-1 text-left text-[12px] font-semibold text-pink-800 hover:bg-pink-50 disabled:opacity-60"
      >
        <span aria-hidden>{icon}</span>
        <span className="min-w-0">
          {name} {about ? <span className="font-normal text-ink/60">{about}</span> : null}
        </span>
      </button>
    </li>
  );
}
