import Link from "next/link";
import { useEffect, useRef } from "react";
import { optimizedSrc } from "@/lib/image-url";
import { latLonOf, positionOf } from "@/lib/pin-position";
import type { Pin, PinBody, PinPicture, PinType } from "@/lib/supabase/pins";
import { TYPE_GLYPHS, TYPE_LABELS } from "./pin-style";
import { PlaceName } from "./PlaceName";
import { Icon } from "../components/Icon";

const TYPES: PinType[] = ["travel", "diary", "astronomy"];

const ACTIVE: Record<PinType, string> = {
  travel: "bg-pink-100 text-pink-800 border-pink-400",
  diary: "bg-lavender-100 text-lavender-800 border-lavender-400",
  astronomy: "bg-amber-100 text-amber-800 border-amber-400",
};

function formatCoords(lat: number, lon: number): string {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"} · ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`;
}

export type PinPanelProps = {
  pin: Pin | null;
  body: PinBody;
  isAdmin: boolean;
  isDraft: boolean;
  pending: boolean;
  pictures: PinPicture[];
  /** In the small window on the globe, instead of below it. */
  compact?: boolean;
  onSetType: (t: PinType) => void;
  onSaveNote: (note: string) => void;
  onSaveDraft: () => void;
  onMove: () => void;
  onDelete: () => void;
  onOpenPicker: () => void;
  onClose: () => void;
  onOpenPhoto: (id: string) => void;
};

/** What a pin has to say: a little postcard for visitors, a form for the admin. */
export function PinPanel(props: PinPanelProps) {
  const { pin, isAdmin, compact } = props;
  if (!pin) {
    if (compact) return null;
    return (
      <div className="rounded-lg bg-white border border-pink-100 shadow-soft p-6 text-center text-sm text-lavender-600">
        ✿ no pin selected · {isAdmin ? "tap anywhere on the surface to drop a draft" : "tap any pin on the globe"}
      </div>
    );
  }
  return isAdmin ? <Form {...props} pin={pin} /> : <Postcard {...props} pin={pin} />;
}

type Shown = PinPanelProps & { pin: Pin };

function Close({ onClose, compact }: Pick<Shown, "onClose" | "compact">) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="close"
      title="close"
      className={
        "absolute -top-2.5 -right-2.5 z-10 rounded-full bg-white text-lavender-600 hover:text-pink-600 border border-pink-100 shadow-soft flex items-center justify-center transition-colors " +
        (compact ? "w-7 h-7 text-xs" : "w-8 h-8 text-sm")
      }
    >
      ✕
    </button>
  );
}

/** A picture on the pin. Photos open in the viewer, astrophotos have their own page. */
function Picture({ picture, wide, onOpenPhoto, more = 0 }: { picture: PinPicture; wide?: boolean; onOpenPhoto: (id: string) => void; more?: number }) {
  const look = {
    "aria-label": `open ${picture.name || "photo"}`,
    className:
      "group/picture relative block w-full overflow-hidden cursor-pointer " +
      (wide ? "aspect-[16/10] max-h-[136px] rounded-t-lg sm:max-h-none" : "aspect-square rounded-sm border border-pink-100 hover:border-pink-200"),
    children: (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={optimizedSrc(picture.src, wide ? 640 : 256)}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-500 group-hover/picture:scale-105"
        />
        {more ? <span className="absolute inset-0 flex items-center justify-center bg-ink/45 text-xs font-bold text-white">+{more}</span> : null}
      </>
    ),
  };
  return picture.photo ? <button type="button" onClick={() => onOpenPhoto(picture.id)} {...look} /> : <Link href={picture.href} {...look} />;
}

function Postcard({ pin, body, pictures, compact, onClose, onOpenPhoto }: Shown) {
  const { lat, lon } = latLonOf(positionOf(pin));
  const [cover, ...others] = pictures;
  const room = compact ? 5 : 12;
  return (
    <article className={"relative rounded-lg bg-white border border-pink-100 shadow-soft " + (compact ? "" : "sm:flex")}>
      <Close onClose={onClose} compact={compact} />
      {cover ? (
        <div className={compact ? "" : "sm:w-2/5 sm:shrink-0"}>
          <Picture picture={cover} wide onOpenPhoto={onOpenPhoto} />
        </div>
      ) : null}
      <div className={"flex min-w-0 flex-1 flex-col " + (compact ? "gap-2 p-3.5" : "gap-3 p-5")}>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold">
          <span className={"rounded-pill border px-2 py-0.5 " + ACTIVE[pin.type]}>{TYPE_LABELS[pin.type]}</span>
          <span className="text-lavender-600">
            <PlaceName body={body} lat={lat} lon={lon} />
          </span>
        </p>
        {pin.note ? (
          <p className={"font-serif whitespace-pre-line text-ink/90 " + (compact ? "max-h-[132px] overflow-y-auto text-[15px] leading-snug" : "text-[17px] leading-relaxed")}>
            {pin.note}
          </p>
        ) : null}
        {others.length ? (
          <ul className={"grid gap-1.5 " + (compact ? "grid-cols-5" : "grid-cols-4 sm:grid-cols-6 gap-2")}>
            {others.slice(0, room).map((p, i) => (
              <li key={p.id}>
                <Picture picture={p} onOpenPhoto={onOpenPhoto} more={i === room - 1 ? others.length - room : 0} />
              </li>
            ))}
          </ul>
        ) : null}
        <p className="tabular-nums text-[10px] text-ink/60">{formatCoords(lat, lon)}</p>
      </div>
    </article>
  );
}

function Form({ pin, body, isDraft, pending, pictures, compact = false, onSetType, onSaveNote, onSaveDraft, onMove, onDelete, onOpenPicker, onClose, onOpenPhoto }: Shown) {
  const noteRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    if (noteRef.current) noteRef.current.value = pin.note;
  }, [pin.id, pin.note]);
  const { lat, lon } = latLonOf(positionOf(pin));
  const room = compact ? 10 : 18;
  const round = "rounded-full flex items-center justify-center transition-colors disabled:opacity-50 " + (compact ? "w-8 h-8 text-xs " : "w-9 h-9 text-sm ");

  return (
    <div
      className={
        "relative rounded-lg shadow-soft flex flex-col border " +
        (compact ? "p-3.5 gap-2.5 " : "p-5 gap-4 ") +
        (isDraft ? "bg-pink-50 border-pink-200 border-dashed" : "bg-white border-pink-100")
      }
    >
      <Close onClose={onClose} compact={compact} />
      <div className="flex flex-wrap items-center justify-between gap-2 pr-3">
        <div className="flex items-center gap-1" role="group" aria-label="kind of pin">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onSetType(t)}
              disabled={pending}
              title={TYPE_LABELS[t]}
              aria-label={TYPE_LABELS[t]}
              aria-pressed={pin.type === t}
              className={
                "rounded-pill border transition-colors whitespace-nowrap flex items-center justify-center " +
                (compact ? "h-8 min-w-8 px-2 text-sm " : "px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold ") +
                (pin.type === t ? ACTIVE[t] : "bg-pink-50 text-pink-400 border-transparent hover:bg-pink-100")
              }
            >
              {/* Its name only where there is room for it: on the chosen one. */}
              {!compact ? TYPE_LABELS[t] : pin.type === t ? <span className="text-[11px] font-semibold">{TYPE_LABELS[t]}</span> : TYPE_GLYPHS[t]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {isDraft ? (
            <button
              type="button"
              onClick={onSaveDraft}
              disabled={pending}
              title="save pin as-is"
              className="lift inline-flex h-8 items-center rounded-pill bg-pink-200 text-white border border-pink-200 shadow-soft hover:border-pink-400 px-3 text-[11px] font-semibold disabled:opacity-60"
            >
              ✓ save
            </button>
          ) : (
            <button type="button" onClick={onMove} disabled={pending} aria-label="move pin" title="move pin" className={round + "bg-pink-50 text-pink-600 hover:bg-pink-100"}>
              ✥
            </button>
          )}
          <button
            type="button"
            onClick={onDelete}
            disabled={pending}
            aria-label={isDraft ? "discard draft" : "delete pin"}
            title={isDraft ? "discard draft" : "delete pin"}
            className={round + "bg-pink-50 text-pink-600 hover:bg-pink-100"}
          >
            {isDraft ? "✕" : <Icon name="trash" size={16} />}
          </button>
        </div>
      </div>

      <textarea
        ref={noteRef}
        defaultValue={pin.note}
        onBlur={(e) => {
          if (e.target.value !== pin.note) onSaveNote(e.target.value);
        }}
        rows={compact ? 2 : 3}
        aria-label="note"
        placeholder="leave yourself a little memory…"
        className={
          // (Smaller than 16 px, and an iPhone zooms in on it.)
          "w-full bg-pink-50 border border-pink-100 rounded-sm text-ink placeholder:text-pink-400 focus:outline-none focus:border-pink-200 text-[16px] leading-snug " +
          (compact ? "resize-none px-3 py-2 sm:text-[13px]" : "resize-y px-3 py-2 sm:text-sm") +
          (isDraft ? " bg-white" : "")
        }
      />

      {pictures.length > 0 ? (
        <ul className={"grid gap-1.5 " + (compact ? "grid-cols-5" : "grid-cols-4 sm:grid-cols-6 gap-2")}>
          {pictures.slice(0, room).map((p, i) => (
            <li key={p.id}>
              <Picture picture={p} onOpenPhoto={onOpenPhoto} more={i === room - 1 ? pictures.length - room : 0} />
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex items-end justify-between gap-3">
        <p className={"min-w-0 font-semibold text-lavender-600 " + (compact ? "text-[11px]" : "text-xs")}>
          <PlaceName body={body} lat={lat} lon={lon} />
          <span className="block tabular-nums text-[10px] font-normal text-ink/60">{formatCoords(lat, lon)}</span>
        </p>
        <button
          type="button"
          onClick={onOpenPicker}
          disabled={pending}
          className={"shrink-0 rounded-pill border border-pink-100 bg-white px-2.5 py-1 font-semibold text-pink-600 hover:border-pink-200 hover:text-pink-800 disabled:opacity-50 " + (compact ? "text-[11px]" : "text-xs")}
        >
          {pictures.length ? `edit (${pictures.length})` : "+ link photos"}
        </button>
      </div>
    </div>
  );
}
