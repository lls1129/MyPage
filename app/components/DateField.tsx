"use client";

import { useState } from "react";
import { dateInputValue } from "@/lib/photo-date";

// "taken on" for the photo + astrophoto edit forms. Sends the day it
// started from too, so an untouched field leaves the camera's exact time
// alone (dateChangeFromForm in lib/photo-date.ts).
export function DateField({ takenAt, hint }: { takenAt?: string | null; hint?: string }) {
  const [was] = useState(() => dateInputValue(takenAt));
  const [value, setValue] = useState(was);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="taken_at" className="label text-pink-600">
        taken on
      </label>
      <div className="flex items-center gap-2 flex-wrap">
        <input
          id="taken_at"
          name="taken_at"
          type="date"
          max="9999-12-31"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="bg-pink-50 border border-pink-100 rounded-sm px-3 py-2 text-sm text-ink focus:outline-none focus:border-pink-200"
        />
        {value ? (
          <button
            type="button"
            onClick={() => setValue("")}
            className="rounded-pill px-2.5 py-1 text-[11px] font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200"
          >
            no date
          </button>
        ) : null}
      </div>
      <input type="hidden" name="taken_at_was" value={was} />
      {hint ? <p className="text-[11px] text-lavender-600">{hint}</p> : null}
    </div>
  );
}
