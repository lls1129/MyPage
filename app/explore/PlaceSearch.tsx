"use client";

import { useEffect, useRef, useState } from "react";
import { matcher } from "@/lib/match";
import type { PinBody } from "@/lib/supabase/pins";
import { Icon, type IconName } from "../components/Icon";
import { findOnEarth, findOnMoon, kmBetween, type PinChoice, type Spot } from "./spots";

const PLACEHOLDER = { both: "kyoto, tycho…", earth: "kyoto, yosemite…", moon: "tycho, sea of rains…" };

const hasMouse = () => window.matchMedia("(hover: hover)").matches;

/** Type a place and choose one of the spots with that name. What is found
 *  goes below the field, and scrolls when there is no room: the field must
 *  stay where it is, or somebody taps on the wrong thing. */
export function PlaceSearch({
  on,
  pins = [],
  isDone = () => false,
  busy = false,
  onChoose,
}: {
  /** Look only there. Otherwise on the earth and the moon. */
  on?: PinBody;
  /** The admin's own pins, to be chosen as well. They come first.
   *  Null while they are being loaded. */
  pins?: PinChoice[] | null;
  /** Pins there's no point in choosing any more. */
  isDone?: (pin: PinChoice) => boolean;
  busy?: boolean;
  onChoose: (choice: PinChoice | Spot) => void;
}) {
  const [text, setText] = useState("");
  const [earth, setEarth] = useState<{ question: string; spots: Spot[] | "asking" | "failed" } | null>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // (With a finger, not before it's tapped: the keyboard covers a lot.)
    if (hasMouse()) field.current?.focus({ preventScroll: true });
  }, []);

  const question = text.trim();
  const answer = earth?.question === question ? earth.spots : null;
  const spots = [...(on === "earth" ? [] : findOnMoon(question)), ...(Array.isArray(answer) ? answer : [])];
  const matches = matcher(question);
  const isAt = (pin: PinChoice, spot: Spot) => kmBetween(pin, spot) < 1;
  const own = (pins ?? [])
    .map((pin) => ({ pin, spot: spots.find((s) => isAt(pin, s)), done: isDone(pin) }))
    .filter(({ pin, spot, done }) => (question ? spot || matches(pin.name) : !done))
    .sort((a, b) => Number(!!b.spot) - Number(!!a.spot));
  // A spot that has a pin doesn't need another one.
  const others = spots.filter((s) => !pins?.some((pin) => isAt(pin, s)));

  async function find() {
    if (!question || on === "moon" || answer === "asking") return;
    setEarth({ question, spots: "asking" });
    const found = await findOnEarth(question).catch(() => "failed" as const);
    // Unless something else was asked in the meantime.
    setEarth((now) => (now?.question === question ? { question, spots: found } : now));
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2" data-testid="place-search">
      <form
        className="flex shrink-0 gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!hasMouse()) field.current?.blur(); // a phone's keyboard covers what is found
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
        <ul className="flex min-h-0 flex-col gap-0.5 overflow-y-auto -mx-1.5">
          {question ? null : <li className="px-1.5 text-[11px] text-ink/70">or one of your pins:</li>}
          {own.map(({ pin, spot, done }) => (
            <Choice
              key={pin.id}
              busy={busy || done}
              onClick={() => onChoose(pin)}
              icon="place"
              name={pin.name}
              about={
                (!question ? "" : spot && spot.name !== pin.name ? `your pin at ${spot.name}` : "your pin") +
                (done ? ", already there" : "")
              }
            />
          ))}
          {others.map((s) => (
            <Choice
              key={`${s.name}/${s.lat}/${s.lon}`}
              busy={busy}
              onClick={() => onChoose(s)}
              icon={s.body}
              name={s.name}
              about={s.about}
            />
          ))}
        </ul>
      ) : null}
      <p role="status" className="text-[11px] text-ink/70 empty:hidden">
        {!pins
          ? "loading your pins…"
          : answer === "asking"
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
          className="mt-auto self-start text-[10px] text-ink/60 hover:text-pink-600"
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
  icon: IconName;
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
        <Icon name={icon} className="translate-y-[0.2em] text-pink-400" />
        <span className="min-w-0">
          {name} {about ? <span className="font-normal text-ink/60">{about}</span> : null}
        </span>
      </button>
    </li>
  );
}
