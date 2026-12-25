"use client";

import { useState } from "react";
import type { PinBody } from "@/lib/supabase/pins";
import { PlaceSearch } from "./PlaceSearch";
import type { Spot } from "./spots";

/** On the globe while a pin is being moved. */
export function MoveBar({
  body,
  onChoose,
  onCancel,
}: {
  body: PinBody;
  onChoose: (spot: Pick<Spot, "lat" | "lon">) => void;
  onCancel: () => void;
}) {
  const [typing, setTyping] = useState(false);
  return (
    <div className="absolute inset-x-2 top-2 z-[110] mx-auto max-w-[340px] max-h-[calc(100%-1rem)] overflow-y-auto rounded-md bg-white text-pink-800 border border-pink-200 shadow-soft px-3 py-2 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 text-[12px] font-semibold">
        <p role="status">✥ tap the new spot{typing ? ", or type it" : ""}</p>
        <span className="flex gap-1.5">
          {typing ? null : <Btn onClick={() => setTyping(true)}>type it</Btn>}
          <Btn onClick={onCancel}>cancel</Btn>
        </span>
      </div>
      {typing ? <PlaceSearch on={body} onChoose={onChoose} /> : null}
    </div>
  );
}

function Btn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-pill bg-pink-50 border border-pink-100 hover:border-pink-300 px-2.5 py-1 text-[11px] font-semibold"
    >
      {children}
    </button>
  );
}
