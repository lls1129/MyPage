import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { optimizedSrc } from "@/lib/image-url";
import { positionOf, type PinPosition } from "@/lib/pin-position";
import type { PinType } from "@/lib/supabase/pins";
import type { PinDisplayMode } from "@/lib/supabase/settings";
import type { GlobePin } from "../GlobeScene";
import { TYPE_COLORS, TYPE_GLYPHS, TYPE_INKS } from "../pin-style";
import { TOO_CLOSE, type Stage } from "./stage";
import { distanceToPart, groupPins, middleOf, unit } from "./view";

type Placed = GlobePin & { at: PinPosition; alone: boolean };

export const pinName = ({ pin }: GlobePin) => pin.note.trim() || `${pin.type} pin`;

/** The pins, as buttons above the 3D picture. */
export function Pins({
  stage,
  pins,
  display,
  gap,
  openGroup,
  setOpenGroup,
  onSelectPin,
  onGroup,
}: {
  stage: Stage;
  pins: GlobePin[];
  display: PinDisplayMode;
  /** Pins closer together than this angle become one. */
  gap: number;
  /** A pin from the group whose list is open. */
  openGroup: string | null;
  setOpenGroup: (id: string | null) => void;
  onSelectPin: ((id: string) => void) | null;
  onGroup: () => void;
}) {
  const groups = useMemo(() => {
    const placed: Placed[] = pins.map((p) => ({ ...p, at: unit(positionOf(p.pin)), alone: p.selected || p.isDraft }));
    return groupPins(placed, gap);
  }, [pins, gap]);

  const chosen = groups.find((g) => g.length > 1 && g.some((p) => p.pin.id === openGroup));
  useEffect(() => {
    if (!chosen) setOpenGroup(null); // its pins have parted
  }, [chosen, setOpenGroup]);
  function choose(group: Placed[]) {
    if (group.length === 1) {
      setOpenGroup(null);
      onSelectPin?.(group[0].pin.id);
      return;
    }
    onGroup();
    // Coming closer pulls most groups apart. What is in the very same place gets a list.
    const spots = group.map((p) => p.at);
    const closer = distanceToPart(spots, TOO_CLOSE, stage.nearest * 1.03, stage.height);
    if (closer && closer < stage.distance.current * 0.97) stage.flyTo(middleOf(spots), { distance: closer });
    else if (group === chosen) setOpenGroup(null);
    else {
      setOpenGroup(group[0].pin.id);
      stage.flyTo(middleOf(spots), { room: Math.min(230, 40 + group.length * 46), ifNeeded: true });
    }
  }
  return (
    <>
      {groups.map((group) => (
        <Marker key={keyOf(group)} stage={stage} group={group} display={display} onChoose={onSelectPin ? () => choose(group) : null} />
      ))}
      {chosen && onSelectPin ? (
        <Beside stage={stage} id="group" at={middleOf(chosen.map((p) => p.at))} className="w-[230px] z-[105]">
          <div ref={takeKeyboard} tabIndex={-1} data-testid="pin-group" className="max-h-[230px] overflow-y-auto overscroll-contain rounded-lg border border-pink-100 bg-white p-2 shadow-soft outline-none">
            <p className="label px-2 pb-1 pt-0.5 text-lavender-600">{chosen.length} pins here</p>
            <ul>
              {chosen.map((p) => (
                <li key={p.pin.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenGroup(null);
                      onSelectPin(p.pin.id);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] font-semibold text-ink hover:bg-pink-50"
                  >
                    <span className="h-8 w-8 shrink-0 overflow-hidden rounded-full border-2" style={{ borderColor: TYPE_COLORS[p.pin.type] }}>
                      <Face pin={p} />
                    </span>
                    <span className="line-clamp-2">{pinName(p)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Beside>
      ) : null}
    </>
  );
}

/** An open list takes the keyboard, so that Tab goes into it and Escape closes
 *  it, and gives it back. (The button it came from may be another one by then.) */
function takeKeyboard(list: HTMLElement | null) {
  const before = document.activeElement;
  list?.focus({ preventScroll: true });
  return () => {
    if (list?.contains(document.activeElement) && before instanceof HTMLElement) before.focus({ preventScroll: true });
  };
}

const keyOf = (group: Placed[]) => (group.length === 1 ? group[0].pin.id : group.map((p) => p.pin.id).sort().join());

const GROUP = "#993556";
const SOFT: Record<PinType, string> = { travel: "#FBE3EC", diary: "#E9E7FD", astronomy: "#FDEBCB" };

/** What is in a pin: its picture, or the sign of its kind. */
function Face({ pin: { pin, thumbUrl } }: { pin: GlobePin }) {
  return thumbUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={optimizedSrc(thumbUrl, 128)} alt="" draggable={false} className="h-full w-full object-cover" />
  ) : (
    <span
      className="flex h-full w-full items-center justify-center text-[17px] font-bold leading-none"
      style={{ background: SOFT[pin.type], color: TYPE_INKS[pin.type] }}
    >
      {TYPE_GLYPHS[pin.type]}
    </span>
  );
}

function Marker({
  stage,
  group,
  display,
  onChoose,
}: {
  stage: Stage;
  group: Placed[];
  display: PinDisplayMode;
  onChoose: (() => void) | null;
}) {
  const [first] = group;
  const many = group.length > 1;
  const id = keyOf(group);
  const at = many ? middleOf(group.map((p) => p.at)) : first.at;
  const where = at.join();
  const place = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      stage.place(id, { at: where.split(",").map(Number) as PinPosition, node });
      return () => stage.place(id, null);
    },
    [stage, id, where]
  );
  const colour = TYPE_COLORS[first.pin.type];
  const name = many ? `${group.length} pins: ${group.map(pinName).join(", ")}` : pinName(first);
  const { selected, isDraft } = first;
  return (
    // `data-behind`: out of sight until the picture has put it in its place.
    <div ref={place} className={"absolute left-0 top-0 h-0 w-0 will-change-transform " + (selected ? "z-[101]! " : "")} data-pins={group.length} data-behind="">
      {display === "dot" ? null : (
        <span className="theme-keep absolute -left-1 -top-1 h-2 w-2 rounded-full border border-white/90" style={{ background: colour }} />
      )}
      <button
        type="button"
        title={name}
        aria-label={name}
        disabled={!onChoose}
        onClick={onChoose ?? undefined}
        // By keyboard one also reaches pins on the far side: the globe turns to them.
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && stage.flyTo(at)}
        onPointerDown={(e) => dragThrough(e, stage)}
        className={
          "group/pin pointer-events-auto absolute left-0 flex touch-none cursor-pointer items-center justify-center outline-none disabled:pointer-events-none " +
          (display === "dot" ? "h-7 w-7 -translate-x-1/2 -translate-y-1/2" : "bottom-1 h-11 w-11 -translate-x-1/2 origin-bottom")
        }
      >
        {display === "dot" ? (
          <span
            className={
              "theme-keep flex items-center justify-center rounded-full border-2 border-white text-[10px] font-bold leading-none text-white shadow-[0_2px_8px_rgba(15,13,46,0.6)] transition-transform group-hover/pin:scale-125 group-focus-visible/pin:scale-125 " +
              (many ? "h-5 min-w-5 px-1 " : "h-3.5 w-3.5 ") +
              (selected ? "scale-150 " : "") +
              (isDraft ? "opacity-70" : "")
            }
            style={{ background: many ? GROUP : colour }}
          >
            {many ? group.length : null}
          </span>
        ) : (
          <span
            className={
              // (A pin has a white rim in every style of the site.)
              "theme-keep relative block h-full w-full origin-bottom transition-transform duration-200 group-hover/pin:scale-110 group-focus-visible/pin:scale-110 " +
              (selected ? "scale-[1.18] " : "") +
              (isDraft ? "pin-drop " : "")
            }
          >
            {many ? (
              <>
                <Drop className="rotate-[-68deg] opacity-80" colour={TYPE_COLORS[group.at(-1)!.pin.type]} />
                <Drop className="rotate-[-22deg] opacity-80" colour={TYPE_COLORS[group[1].pin.type]} />
              </>
            ) : null}
            <Drop className="rotate-[-45deg]" colour={colour} dashed={isDraft} glowing={selected}>
              <span className="block h-full w-full rotate-45 overflow-hidden rounded-full">
                <Face pin={first} />
              </span>
            </Drop>
            <span
              className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-[1.5px] border-white px-[3px] text-[10px] font-bold leading-none text-white"
              style={{ background: many ? GROUP : colour }}
            >
              {many ? group.length : TYPE_GLYPHS[first.pin.type]}
            </span>
          </span>
        )}
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-full left-1/2 mb-2.5 hidden max-w-[190px] -translate-x-1/2 truncate rounded-pill bg-white px-2.5 py-1 text-[11px] font-semibold text-pink-800 shadow-soft group-hover/pin:block group-focus-visible/pin:block pointer-coarse:hidden!"
        >
          {many ? `${group.length} pins` : pinName(first)}
        </span>
      </button>
    </div>
  );
}

/** A drop shape standing on its point, on the spot. */
function Drop({ className, colour, dashed, glowing, children }: { className: string; colour: string; dashed?: boolean; glowing?: boolean; children?: ReactNode }) {
  return (
    <span
      // (Its size in pixels: Safari makes an `aspect-square` here taller than wide.)
      className={"absolute left-[3px] top-0 h-[38px] w-[38px] bg-white p-[2.5px] " + className}
      style={{
        // Turned by 45°, the one sharp corner is the point below.
        borderRadius: "50% 50% 50% 3px",
        border: `2px ${dashed ? "dashed" : "solid"} ${colour}`,
        boxShadow: glowing ? `0 0 0 4px ${colour}55, 0 0 22px ${colour}` : "0 3px 12px rgba(15,13,46,0.55)",
      }}
    >
      {children}
    </span>
  );
}

/** A drag that begins on a pin turns the globe, like anywhere else. */
function dragThrough(e: React.PointerEvent, stage: Stage) {
  const { clientX, clientY, pointerId, pointerType, isPrimary } = e;
  const stop = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", stop);
    window.removeEventListener("pointercancel", stop);
  };
  const move = (m: PointerEvent) => {
    if (m.pointerId !== pointerId || Math.hypot(m.clientX - clientX, m.clientY - clientY) < 6) return;
    stop();
    stage.canvas?.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId, pointerType, isPrimary, clientX: m.clientX, clientY: m.clientY, button: 0, buttons: 1 })
    );
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", stop);
  window.addEventListener("pointercancel", stop);
}

/** A window next to a spot on the globe. */
export function Beside({ stage, id, at, className, children }: { stage: Stage; id: string; at: PinPosition; className: string; children: ReactNode }) {
  const node = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const where = at.join();
  useLayoutEffect(() => {
    stage.open(id, { at: where.split(",").map(Number) as PinPosition, node: node.current!, tip: tip.current! });
    const size = new ResizeObserver(() => stage.measured(id));
    size.observe(node.current!);
    return () => {
      size.disconnect();
      stage.open(id, null);
    };
  }, [stage, id, where]);
  return (
    // Out of sight until the picture has put it in its place.
    <div ref={node} className={"absolute left-0 top-0 max-w-[calc(100%-24px)] will-change-transform " + className} style={{ opacity: 0 }}>
      <span ref={tip} className="absolute h-3 w-3 border-l border-t border-pink-100 bg-white" />
      {children}
    </div>
  );
}
