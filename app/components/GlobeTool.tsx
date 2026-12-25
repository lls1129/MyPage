"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { pinsToChoose, putOnGlobe, takeOffGlobe } from "../explore/admin-actions";
import { PlaceSearch } from "../explore/PlaceSearch";
import type { PinChoice, Spot } from "../explore/spots";
import { Icon } from "./Icon";

/** Pins that were made here during this visit, with the note they got. Such
 *  a pin goes away again when its last picture is taken off. */
const madeHere = new Map<string, string>();

const NO_SERVER = { ok: false as const, error: "couldn’t reach the server." };

/** Puts the selected pictures on the globe: on a pin, or on a new one. */
export function GlobeTool({ ids }: { ids: string[] }) {
  const [pins, setPins] = useState<PinChoice[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0); // empties the search field

  useEffect(() => {
    pinsToChoose()
      .catch(() => NO_SERVER)
      .then((r) => {
        setPins(r.ok ? r.pins : []);
        if (!r.ok) setError(r.error);
      });
  }, []);

  async function put(at: PinChoice | Spot) {
    setBusy(true);
    setError(null);
    const isPin = "id" in at;
    const r = await putOnGlobe(ids, isPin ? { pinId: at.id } : at).catch(() => NO_SERVER);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (!isPin) madeHere.set(r.pin.id, at.name);
    setPins((now) => [r.pin, ...(now ?? []).filter((p) => p.id !== r.pin.id)]);
    setRound((n) => n + 1);
  }

  async function takeOff(pin: PinChoice) {
    setBusy(true);
    setError(null);
    const r = await takeOffGlobe(ids, pin.id, madeHere.get(pin.id) ?? null).catch(() => NO_SERVER);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setPins((now) => (now ?? []).flatMap((p) => (p.id !== pin.id ? [p] : r.gone ? [] : [{ ...p, photo_ids: r.left }])));
  }

  const holding = (pins ?? []).flatMap((pin) => {
    const count = pin.photo_ids.filter((id) => ids.includes(id)).length;
    return count ? [{ pin, count }] : [];
  });

  return (
    <>
      <p className="text-[11px] font-semibold">put on the globe</p>
      <PlaceSearch
        key={round}
        pins={pins}
        isDone={(pin) => ids.every((id) => pin.photo_ids.includes(id))}
        // (Without knowing them, a spot could get a second one.)
        busy={busy || !pins}
        onChoose={put}
      />
      {error ? (
        <p role="alert" className="text-[11px] font-semibold text-pink-600">
          {error}
        </p>
      ) : null}
      {holding.length ? (
        <div className="shrink-0 max-h-[112px] overflow-y-auto border-t border-pink-100 pt-2" data-testid="on-the-globe">
          <p className="text-[11px] font-semibold">on the globe now</p>
          <ul className="flex flex-col gap-1.5 mt-1.5">
            {holding.map(({ pin, count }) => (
              <li key={pin.id} className="flex items-center gap-1.5 text-[11px] font-semibold">
                <Link
                  href={`/explore?pin=${encodeURIComponent(pin.id)}`}
                  title="see it on the globe"
                  className="min-w-0 flex-1 truncate rounded-sm py-1 underline decoration-pink-200 underline-offset-2 hover:text-pink-600"
                >
                  <Icon name={pin.body} /> {pin.name}
                </Link>
                {count < ids.length ? <span className="font-normal text-ink/60">{count} of {ids.length}</span> : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => takeOff(pin)}
                  aria-label={`take off ${pin.name}`}
                  className="shrink-0 rounded-pill bg-pink-50 text-pink-800 border border-pink-100 hover:border-pink-300 px-2 py-0.5 disabled:opacity-50"
                >
                  take off ×
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
