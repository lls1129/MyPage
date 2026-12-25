"use client";

// "✿ style" menu: colour theme, handwriting + body fonts and an ambient
// effect. Changes apply instantly and are remembered per visitor
// (cookies). The admin can also make the current look the site default.

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BODY_FONTS,
  CORNERS,
  EFFECTS,
  SCRIPT_FONTS,
  THEMES,
  type SiteStyle,
} from "@/lib/theme";
import { STYLE_EVENT, applyStyle, currentStyle, rememberSiteDefault, resetStyle } from "@/lib/theme-client";
import { setSiteStyle } from "@/app/theme-actions";
import { Icon } from "../Icon";

export function StylePicker({
  isAdmin,
  variant = "pill",
}: {
  isAdmin: boolean;
  /** "pill": nav button + dropdown. "inline": the panel itself, always
   *  open. "wide": the panel laid out for a roomy card. */
  variant?: "pill" | "inline" | "wide";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (variant !== "pill") return <StylePanel isAdmin={isAdmin} wide={variant === "wide"} />;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="change the site's style"
        title="style"
        className={
          "lift inline-flex items-center gap-1.5 rounded-pill px-3.5 md:max-[1100px]:px-2.5 py-2 text-sm font-semibold border " +
          (open
            ? "bg-pink-200 text-white border-pink-200 shadow-soft"
            : "bg-white text-pink-800 border-pink-100 hover:border-pink-200")
        }
      >
        <Icon name="palette" size={18} />
        {isAdmin ? null : <span className="hidden xl:inline">style</span>}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="style"
          className="fixed inset-x-4 top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[320px] sm:max-h-none z-[110] rounded-lg bg-white border border-pink-100 shadow-soft p-4"
        >
          <StylePanel isAdmin={isAdmin} />
        </div>
      ) : null}
    </div>
  );
}

function StylePanel({ isAdmin, wide = false }: { isAdmin: boolean; wide?: boolean }) {
  const router = useRouter();
  const [style, setStyle] = useState<SiteStyle | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Follow the page: another picker (the menu, ⌘K) may change the style
  // while this panel is on screen.
  useEffect(() => {
    const sync = () => setStyle(currentStyle());
    sync();
    window.addEventListener(STYLE_EVENT, sync);
    return () => window.removeEventListener(STYLE_EVENT, sync);
  }, []);
  if (!style) return null;

  const pick = (patch: Partial<SiteStyle>) => {
    applyStyle(patch);
    setMsg(null);
  };

  return (
    <div className={"flex flex-col " + (wide ? "gap-4" : "gap-3")} data-testid="style-panel">
      <Section label="theme">
        <div className={"grid gap-2 " + (wide ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-3")}>
          {THEMES.map((t) => {
            const active = style.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => pick({ theme: t.id })}
                aria-pressed={active}
                className={
                  "flex flex-col items-center gap-1 rounded-md border p-1.5 text-[11px] font-semibold transition " +
                  (active ? "border-pink-400 bg-pink-50 text-pink-800" : "border-pink-100 text-ink/75 hover:border-pink-200")
                }
              >
                <span
                  aria-hidden
                  className="theme-keep relative block w-full h-7 rounded-sm border border-black/5 overflow-hidden"
                  style={{ background: t.swatch[0] }}
                >
                  <span className="absolute left-2 top-1.5 w-4 h-4 rounded-full" style={{ background: t.swatch[1] }} />
                  <span className="absolute left-5 top-1.5 w-4 h-4 rounded-full ring-2" style={{ background: t.swatch[2], ["--tw-ring-color" as string]: t.swatch[0] }} />
                </span>
                {t.label}
              </button>
            );
          })}
        </div>
      </Section>

      <div className={wide ? "grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4" : "contents"}>
      <Section label="handwriting">
        <div className="flex flex-wrap gap-1.5">
          {SCRIPT_FONTS.map((f) => (
            <Chip key={f.id} active={style.script === f.id} onClick={() => pick({ script: f.id })}>
              <span style={{ fontFamily: `var(${f.cssVar}), cursive` }} className="text-[15px] leading-none">
                {f.label}
              </span>
            </Chip>
          ))}
        </div>
      </Section>

      <Section label="text">
        <div className="flex flex-wrap gap-1.5">
          {BODY_FONTS.map((f) => (
            <Chip key={f.id} active={style.body === f.id} onClick={() => pick({ body: f.id })}>
              <span style={{ fontFamily: `var(${f.cssVar}), sans-serif` }}>{f.label}</span>
            </Chip>
          ))}
        </div>
      </Section>

      <Section label="corners">
        <div className="flex flex-wrap gap-1.5">
          {CORNERS.map((c) => (
            <Chip key={c.id} active={style.corners === c.id} onClick={() => pick({ corners: c.id })}>
              <span
                aria-hidden
                className="inline-block w-3.5 h-3.5 border-2 border-current"
                style={{ borderRadius: c.id === "bubbly" ? 7 : c.id === "crisp" ? 1 : 4 }}
              />
              {c.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section label="ambience">
        <div className="flex flex-wrap gap-1.5">
          {EFFECTS.map((e) => (
            <Chip key={e.id} active={style.effect === e.id} onClick={() => pick({ effect: e.id })}>
              {e.icon ? <Icon name={e.icon} /> : <span aria-hidden>{e.glyph}</span>} {e.label}
            </Chip>
          ))}
        </div>
      </Section>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-pink-100">
        <button
          type="button"
          onClick={() => {
            resetStyle();
            setMsg("back to the site default");
          }}
          className="text-[11px] font-semibold text-lavender-600 hover:text-lavender-800"
        >
          ↺ site default
        </button>
        {isAdmin ? (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const chosen = currentStyle();
                const r = await setSiteStyle(chosen);
                if (r.ok) {
                  rememberSiteDefault(chosen);
                  router.refresh();
                }
                setMsg(r.ok ? "saved as everyone's default ✓" : r.error);
              })
            }
            className="ml-auto rounded-pill px-3 py-1 text-[11px] font-semibold bg-pink-200 text-white hover:bg-pink-400 disabled:opacity-60"
            title="visitors who haven't picked their own style will see this"
          >
            {pending ? "saving…" : "make this the site default"}
          </button>
        ) : null}
      </div>
      {msg ? <p className="text-[11px] text-ink/60 -mt-1">{msg}</p> : null}
    </div>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="label text-pink-600">{label}</p>
      {children}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={
        "inline-flex items-center gap-1 rounded-pill border px-2.5 py-1 text-[12px] font-semibold transition " +
        (active ? "bg-pink-200 text-white border-pink-200" : "bg-white text-pink-800 border-pink-100 hover:border-pink-200")
      }
    >
      {children}
    </button>
  );
}
