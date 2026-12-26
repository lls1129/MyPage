"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { photoDateLabel } from "@/lib/photo-date";
import { cleanWish, cleanWisher, COLOR_NAMES, COLORS, floats, IN_THE_SKY, MAX_WISH, MAX_WISHER, SHAPES, wishProblem, type Color, type Shape, type Wish } from "@/lib/wishes";
import { makeWish } from "./actions";
import { Light, Night } from "./Light";
import { WishTools } from "./WishTools";
import "./wishes.css";

/** The name somebody wrote last time (as under blog posts), and the wishes
 *  sent from this browser that nobody has read yet. */
const NAME = "mw_name";
const MINE = "mw_wishes";
const DAYS = 86_400_000;

function readMine(): Wish[] {
  try {
    const list = JSON.parse(localStorage.getItem(MINE) ?? "[]");
    // (After a month without a yes, it's gone here as well.)
    return Array.isArray(list) ? list.filter((w) => w && typeof w.id === "string" && typeof w.body === "string" && w.color in COLORS && SHAPES.includes(w.shape) && Date.now() - Date.parse(w.createdAt) < 30 * DAYS) : [];
  } catch {
    return [];
  }
}
function keepMine(list: Wish[]) {
  try {
    localStorage.setItem(MINE, JSON.stringify(list.slice(0, 10)));
  } catch {
    // Storage blocked: only until the page is closed, then.
  }
}

export function Wishes({ wishes, isAdmin }: { wishes: Wish[]; isAdmin: boolean }) {
  const router = useRouter();
  const [mine, setMine] = useState<Wish[]>([]);
  const [flying, setFlying] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [from, setFrom] = useState(0);
  const sky = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Those that everybody can see by now needn't be kept here.
    const there = new Set(wishes.map((w) => w.id));
    const rest = readMine().filter((w) => !there.has(w.id));
    keepMine(rest);
    setMine(rest);
  }, [wishes]);

  const all = useMemo(() => [...mine.filter((m) => !wishes.some((w) => w.id === m.id)), ...wishes], [mine, wishes]);
  const start = from < all.length ? from : 0;
  const here = all.slice(start, start + IN_THE_SKY);
  const chosen = here.find((w) => w.id === open) ?? null;
  const step = (by: number) => {
    const at = here.findIndex((w) => w.id === open);
    setOpen(here[(at + by + here.length) % here.length].id);
  };

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("[role=dialog]")) return;
      setOpen(null);
      sky.current?.querySelector<HTMLElement>(`[data-wish="${open}"]`)?.focus();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);

  const sent = (wish: Wish) => {
    if (!wish.shown) {
      const list = [wish, ...readMine().filter((w) => w.id !== wish.id)];
      keepMine(list);
      setMine(list);
    } else router.refresh();
    setFrom(0);
    setFlying(wish.id);
    setOpen(null);
    sky.current?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div ref={sky} data-sky className="night theme-keep relative h-[500px] overflow-hidden rounded-lg border border-skynavy-500 text-cream shadow-soft lg:h-[540px]">
        <Night />
        {here.length ? (
          <ul className="absolute inset-x-0 top-[2%] h-[76%]">
            {here.map((w, n) => {
              const { narrow, wide, wait, slow } = floats(w.id, n);
              const waits = !w.shown;
              return (
                <li key={w.id} className="sky-light absolute -translate-x-1/2 -translate-y-1/2" style={{ "--x": `${narrow.x}%`, "--y": `${narrow.y}%`, "--wx": `${wide.x}%`, "--wy": `${wide.y}%` } as React.CSSProperties}>
                  <span className={`block ${flying === w.id ? "let-go" : ""}`}>
                    <button
                      type="button"
                      data-wish={w.id}
                      aria-label={`${waits ? "your wish" : w.name ? `a wish from ${w.name}` : "a wish"}, ${w.shape}`}
                      aria-expanded={open === w.id}
                      onClick={() => setOpen(open === w.id ? null : w.id)}
                      className={`floats-by block rounded-full transition-[scale] duration-200 hover:scale-110 ${open === w.id ? "scale-125 drop-shadow-[0_0_14px_rgba(255,241,210,.8)]" : ""} ${waits ? "outline-2 -outline-offset-1 outline-dashed outline-cream/50" : ""}`}
                      style={{ "--wait": `${wait}s`, "--slow": `${slow}s` } as React.CSSProperties}
                    >
                      <Light shape={w.shape} color={w.color} className="h-[72px] sm:h-[88px]" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="absolute inset-x-6 top-[34%] text-center font-script text-[30px] leading-tight">
            the sky is still empty.
            <br />
            the first light could be yours.
          </p>
        )}

        <div aria-live="polite">
          {chosen ? (
            <div data-open-wish className="pop-in absolute inset-x-3 bottom-3 z-10 mx-auto max-w-[460px] rounded-lg bg-white p-4 text-ink shadow-[0_12px_40px_rgba(10,8,40,.45)] sm:p-5">
              <p className="break-words pr-7 font-script text-[25px] leading-snug text-pink-800">{chosen.body}</p>
              <p className="mt-2 text-xs font-semibold text-lavender-600">
                {chosen.name ? `${chosen.name} · ` : ""}
                {photoDateLabel(chosen.createdAt, "short")?.toLowerCase()}
                {chosen.byAdmin ? <span className="ml-2 rounded-pill bg-lavender-100 px-2 py-px text-lavender-800">✿ who lives here</span> : null}
              </p>
              {chosen.shown ? null : <p className="mt-1 text-xs text-ink/75">only you see it until it’s been read.</p>}
              {isAdmin && chosen.shown ? <WishTools id={chosen.id} shown onGone={() => setOpen(null)} /> : null}
              <button type="button" aria-label="close" onClick={() => setOpen(null)} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full text-pink-600 hover:bg-pink-50">
                ✕
              </button>
              {here.length > 1 ? (
                <p className="mt-2 flex gap-2">
                  <button type="button" onClick={() => step(-1)} className="rounded-pill border border-pink-100 px-3 py-1 text-xs font-semibold text-pink-800 hover:border-pink-200">
                    ← before
                  </button>
                  <button type="button" onClick={() => step(1)} className="rounded-pill border border-pink-100 px-3 py-1 text-xs font-semibold text-pink-800 hover:border-pink-200">
                    next →
                  </button>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
        {all.length > IN_THE_SKY && !chosen ? (
          <button
            type="button"
            onClick={() => {
              setFrom(start + IN_THE_SKY < all.length ? start + IN_THE_SKY : 0);
              setFlying(null);
            }}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-pill border border-cream/30 bg-skynavy-900/60 px-4 py-2 text-xs font-semibold text-cream hover:border-cream/60"
          >
            {all.length} wishes, show others ↻
          </button>
        ) : null}
      </div>
      <WishForm isAdmin={isAdmin} onSent={sent} />
    </div>
  );
}

const FIELD = "w-full rounded-sm border border-pink-100 bg-white px-3 py-2 text-sm text-ink placeholder:text-pink-400 focus:border-pink-300 focus:outline-none";

function WishForm({ isAdmin, onSent }: { isAdmin: boolean; onSent: (w: Wish) => void }) {
  const [body, setBody] = useState("");
  const [name, setName] = useState("");
  const [shape, setShape] = useState<Shape>("lantern");
  const [color, setColor] = useState<Color>("rose");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [thanks, setThanks] = useState("");
  const trap = useRef<HTMLInputElement>(null);
  const left = MAX_WISH - Array.from(cleanWish(body)).length;

  useEffect(() => {
    try {
      setName(localStorage.getItem(NAME)?.slice(0, MAX_WISHER) ?? "");
    } catch {
      // storage blocked
    }
  }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const words = { body: cleanWish(body), name: cleanWisher(name), shape, color };
    const problem = wishProblem(words.body);
    setThanks("");
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      const r = await makeWish({ ...words, trap: trap.current?.value ?? "" });
      if (!r.ok) return setError(r.error);
      setBody("");
      setThanks(r.shown ? "there it goes ✦" : "there it goes ✦ everybody can see it once it’s been read.");
      if (r.id) onSent({ ...words, id: r.id, shown: r.shown, byAdmin: r.shown, createdAt: new Date().toISOString() });
    } catch {
      setError("that didn’t arrive. your wish is still here, try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(e) => void send(e)} noValidate data-testid="wish-form" className="flex flex-col gap-4 self-start rounded-lg border border-pink-100 bg-white p-5 shadow-soft">
      <label className="flex flex-col gap-1.5">
        <span className="flex items-baseline justify-between">
          <span className="label text-pink-600">your wish</span>
          {left < 60 ? <span className={`text-[11px] font-semibold tabular-nums ${left < 0 ? "text-pink-600" : "text-lavender-600"}`}>{left}</span> : null}
        </span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} placeholder="for the new year, for somebody, for no reason…" className={FIELD + " leading-relaxed"} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label text-pink-600">from</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_WISHER} autoComplete="given-name" placeholder="your name, or nobody" className={FIELD} />
      </label>
      <div role="group" aria-label="what it looks like" className="grid grid-cols-5 gap-1.5">
        {SHAPES.map((s) => (
          <button key={s} type="button" aria-label={s} aria-pressed={s === shape} title={s} onClick={() => setShape(s)} className={`flex aspect-square items-center justify-center rounded-md border-2 ${s === shape ? "border-lavender-400 bg-lavender-50" : "border-pink-100 hover:border-pink-200"}`}>
            <Light shape={s} color={color} glow={false} className="h-[82%]" />
          </button>
        ))}
      </div>
      <div role="group" aria-label="its color" className="flex flex-wrap gap-2.5">
        {COLOR_NAMES.map((c) => (
          <button key={c} type="button" aria-label={c} aria-pressed={c === color} title={c} onClick={() => setColor(c)} className={`h-8 w-8 rounded-full border-2 ${c === color ? "ring-2 ring-lavender-400 ring-offset-2 ring-offset-white" : ""}`} style={{ background: COLORS[c][0], borderColor: COLORS[c][1] }} />
        ))}
      </div>
      {/* Nobody sees this one; programs that fill in every field give themselves away. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          leave this empty
          <input ref={trap} name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <button type="submit" disabled={busy} className="lift self-start rounded-pill border border-pink-200 bg-pink-200 px-5 py-2.5 text-sm font-semibold text-white shadow-soft hover:border-pink-400 disabled:opacity-60">
        {busy ? "lighting it…" : "let it fly ✦"}
      </button>
      <p role="status" className={thanks ? "text-sm font-semibold text-pink-800" : "text-[11px] leading-relaxed text-lavender-600"}>
        {thanks || (isAdmin ? "yours flies right away." : "it’s read before everybody can see it. no account, no email.")}
      </p>
      {error ? (
        <p role="alert" className="text-xs font-semibold text-pink-600">
          {error}
        </p>
      ) : null}
    </form>
  );
}
