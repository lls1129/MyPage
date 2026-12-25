"use client";

import { latLonOf, pinPositionAt, positionOf } from "@/lib/pin-position";
import type { GlobeProps } from "./GlobeScene";
import { TYPE_COLORS } from "./pin-style";
import { SURFACES } from "./surfaces";

/** Takes the globe's place where 3D can't be drawn: the same map laid flat,
 *  with the same pins. */
export function FlatMap({ body, onBodyClick, pins, onSelectPin, popup }: GlobeProps) {
  const [small, middle] = SURFACES[body];
  return (
    <div className="absolute inset-0 flex flex-col items-center gap-3 overflow-y-auto">
      <div
        role="group"
        aria-label={`map of the ${body}`}
        className="relative my-auto aspect-[2/1] w-full shrink-0 bg-[length:100%_100%]"
        style={{ backgroundImage: `url(${middle}), url(${small})` }}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const lat = 90 - (180 * (e.clientY - box.top)) / box.height;
          const lon = (360 * (e.clientX - box.left)) / box.width - 180;
          onBodyClick(pinPositionAt(lat, lon));
        }}
      >
        {pins.map(({ pin, selected, isDraft }) => {
          const { lat, lon } = latLonOf(positionOf(pin));
          return (
            <button
              key={pin.id}
              type="button"
              aria-label={pin.note || `${pin.type} pin`}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPin?.(pin.id);
              }}
              style={{ left: `${(lon + 180) / 3.6}%`, top: `${(90 - lat) / 1.8}%`, background: TYPE_COLORS[pin.type] }}
              className={
                "absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-soft transition-transform " +
                (selected ? "scale-150 " : "") +
                (onSelectPin ? "" : "pointer-events-none ") +
                (isDraft ? "opacity-60" : "")
              }
            />
          );
        })}
      </div>
      {popup ? <div className="w-[280px] max-w-[80vw] shrink-0">{popup.content}</div> : null}
      <p className="shrink-0 pb-3 text-center text-xs font-semibold text-cream/70">
        this browser can’t draw the globe, so here is the map
      </p>
    </div>
  );
}
