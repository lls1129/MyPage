"use client";

// ⌘K / Ctrl+K (or "/") quick jump: pages, a random photo, the style
// picker's themes and ambience, and "search everything for …".
// Purely client-side; the search hand-off goes to /search?q=.

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { GAMES } from "@/lib/games/list";
import { askForMusic } from "@/lib/music";
import { matcher } from "@/lib/match";
import { EFFECTS, THEMES } from "@/lib/theme";
import { applyStyle } from "@/lib/theme-client";
import { Icon } from "../Icon";

type Cmd = { id: string; label: string; hint: string; glyph: React.ReactNode; run: () => void; keywords?: string };

function typingInField(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}

export function CommandPalette({ showNew = false }: { /** temporary "what's new" tab is on */ showNew?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  // Text to start with when opened by the "mw-open-palette" event
  // (detail = the query), e.g. from the what's-new tour.
  const startWith = useRef("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "/" && !typingInField(e.target) && !document.querySelector("[aria-modal=true]")) {
        e.preventDefault();
        setOpen(true);
      }
    };
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent).detail;
      startWith.current = typeof d === "string" ? d : "";
      setOpen(true);
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("mw-open-palette", onOpen);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("mw-open-palette", onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setQ(startWith.current);
    startWith.current = "";
    setSel(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(t);
  }, [open]);

  const commands = useMemo<Cmd[]>(() => {
    const go = (href: string) => () => {
      setOpen(false);
      router.push(href);
    };
    const pages: Cmd[] = ([
      ["/", "home", "✿"],
      ["/photos", "photos", "❀"],
      ["/camera", "camera · filters and frames", <Icon key="i" name="camera" />],
      ["/astronomy", "astronomy · tonight’s sky", "✦"],
      ["/explore", "explore · earth + moon", "◍"],
      ["/divination", "divination", "☯"],
      ["/games", "games", <Icon key="i" name="game" />],
      ["/bio", "bio", "♡"],
      ["/blog", "blog", "✎"],
      ["/meals", "meals · what to eat?", <Icon key="i" name="bowl" />],
      ["/pets", "pets", <Icon key="i" name="paw" />],
      ["/wishes", "wishes · a sky full of them", "✦"],
      ["/pets/yours", "your own pet · a virtual one", <Icon key="i" name="paw" />],
    ] as [string, string, React.ReactNode][]).map(([href, label, glyph]) => ({ id: "go:" + href, label, glyph, hint: "go", run: go(href) }));
    if (showNew) {
      pages.splice(1, 0, {
        id: "go:/whats-new",
        label: "what’s new",
        glyph: "✦",
        hint: "go",
        keywords: "whats new changes updates tour",
        run: go("/whats-new"),
      });
    }
    const extra: Cmd[] = [
      {
        id: "favs",
        label: "my favorite photos",
        glyph: "♡",
        hint: "photo",
        keywords: "favorites hearts liked saved",
        run: go("/photos/favorites"),
      },
      {
        id: "random",
        label: "surprise me — a random photo",
        glyph: <Icon name="dice" />,
        hint: "photo",
        keywords: "random shuffle",
        run: () => {
          setOpen(false);
          window.location.href = "/photos/random";
        },
      },
    ];
    // (Looked up when the menu opens: there may be no music, and on the server
    // there is no page to look at yet.)
    if (open && document.querySelector("[data-testid=music]")) {
      extra.push({
        id: "music",
        label: "music",
        glyph: <Icon name="note" />,
        hint: "music",
        keywords: "player songs tunes sound play listen",
        run: () => {
          setOpen(false);
          askForMusic();
        },
      });
    }
    const games: Cmd[] = GAMES.map((g) => ({
      id: "game:" + g.slug,
      label: `play: ${g.name}`,
      glyph: <Icon name="game" />,
      hint: "game",
      keywords: g.words,
      run: go(`/games/${g.slug}`),
    }));
    const themes: Cmd[] = THEMES.map((t) => ({
      id: "theme:" + t.id,
      label: `theme: ${t.label}`,
      glyph: t.dark ? "☾" : "◐",
      hint: "style",
      keywords: "colour color palette " + (t.dark ? "dark mode night" : "light"),
      run: () => {
        applyStyle({ theme: t.id });
        setOpen(false);
      },
    }));
    const effects: Cmd[] = EFFECTS.map((e) => ({
      id: "fx:" + e.id,
      label: `ambience: ${e.label}`,
      glyph: e.icon ? <Icon name={e.icon} /> : e.glyph,
      hint: "style",
      keywords: "effect animation",
      run: () => {
        applyStyle({ effect: e.id });
        setOpen(false);
      },
    }));
    return [...pages, ...extra, ...games, ...themes, ...effects];
  }, [router, showNew, open]);

  const query = q.trim();
  const list = useMemo(() => {
    const matches = matcher(query);
    const hits = query
      ? commands.filter((c) => matches(c.label, c.keywords, c.hint))
      : commands.filter((c) => c.hint === "go" || c.id === "random" || c.id === "favs");
    const out = [...hits];
    if (query) {
      out.push({
        id: "search",
        label: `search everything for “${query}”`,
        glyph: "⌕",
        hint: "search",
        run: () => {
          setOpen(false);
          router.push(`/search?q=${encodeURIComponent(query)}`);
        },
      });
    }
    return out;
  }, [commands, query, router]);

  useEffect(() => setSel(0), [query]);

  if (!open) return null;
  const choose = (i: number) => list[i]?.run();

  return createPortal(
    <div
      className="fixed inset-0 z-[130] bg-skynavy-900/50 backdrop-blur-[2px] flex items-start justify-center px-4 pt-[12vh]"
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="quick jump"
    >
      <div
        className="w-full max-w-[520px] rounded-lg bg-white border border-pink-100 shadow-soft overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        data-testid="command-palette"
      >
        <div className="flex items-center gap-2 px-4 border-b border-pink-100">
          <span aria-hidden className="text-pink-400 text-lg">⌕</span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(list.length - 1, s + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(0, s - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                choose(sel);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            placeholder="jump to a page, pick a theme, or search…"
            className="min-w-0 flex-1 bg-transparent py-3.5 text-[15px] text-ink placeholder:text-ink/55 outline-none!"
            aria-label="command"
          />
          <kbd className="text-[10px] font-semibold text-ink/60 border border-pink-100 rounded px-1.5 py-0.5 pointer-coarse:hidden">esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto py-1.5" role="listbox">
          {list.length === 0 ? (
            <li className="px-4 py-3 text-sm text-ink/65">nothing matches</li>
          ) : (
            list.map((c, i) => (
              <li key={c.id} role="option" aria-selected={i === sel}>
                <button
                  type="button"
                  onMouseEnter={() => setSel(i)}
                  onClick={() => choose(i)}
                  className={
                    "w-full flex items-center gap-3 px-4 py-2 text-left text-sm " +
                    (i === sel ? "bg-pink-50 text-pink-800" : "text-ink/80")
                  }
                >
                  <span aria-hidden className="w-5 text-center">{c.glyph}</span>
                  <span className="flex-1 truncate font-semibold">{c.label}</span>
                  <span className="label text-lavender-600 text-[10px]">{c.hint}</span>
                </button>
              </li>
            ))
          )}
        </ul>
        <p className="px-4 py-2 border-t border-pink-100 text-[10px] text-ink/65 flex gap-3 pointer-coarse:hidden">
          <span>↑↓ move</span>
          <span>↵ open</span>
          <span className="ml-auto">⌘K or / anywhere</span>
        </p>
      </div>
    </div>,
    document.body
  );
}
