"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { signOut } from "../admin/actions";
import { StylePicker } from "./theme/StylePicker";

const NAV = [
  { href: "/", label: "home" },
  { href: "/photos", label: "photos" },
  { href: "/astronomy", label: "astronomy" },
  { href: "/explore", label: "explore" },
  { href: "/divination", label: "divination" },
  { href: "/games", label: "games" },
  { href: "/bio", label: "bio" },
  { href: "/blog", label: "blog" },
  { href: "/meals", label: "meals" },
  { href: "/pets", label: "pets" },
] as const;

// TEMPORARY "what's new" tab (app/whats-new/page.tsx). It shows while
// PageShell passes `showNew` (the admin can switch it off). To retire it
// for good, delete NEW_TAB and the places below that use it.
const NEW_TAB = { href: "/whats-new", label: "new" } as const;
// The little dot shows until this visitor has opened the page. Bump the
// value when the page gets new content to bring the dot back.
const NEW_SEEN_KEY = "mw_seen_new";
const NEW_SEEN_VALUE = "2026-12-27 camera";

const newTabTone = (active: boolean) =>
  active
    ? "bg-lavender-400 text-[var(--mw-page,#fff)] border-lavender-400 shadow-soft"
    : "bg-lavender-50 text-lavender-800 border-lavender-200 hover:border-lavender-400";

/** On a tablet held sideways all tabs fit, if they are a little narrower. For
 *  the admin, who has two more, they always are. */
const TIGHT = "md:max-[1100px]:px-2.5";
const TIGHTER = "md:px-2.5 md:max-[1100px]:px-2";

function UnseenDot() {
  return (
    <span aria-hidden className="relative ml-1.5 flex h-2 w-2">
      <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-70 animate-ping motion-reduce:hidden" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-400" />
    </span>
  );
}

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

export function TopNav({
  admin,
  showNew = false,
  dot: waiting = null,
}: {
  admin: { email: string } | null;
  /** Shown at "admin" when something waits there. */
  dot?: React.ReactNode;
  /** Show the temporary "new ✦" tab. */
  showNew?: boolean;
}) {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const tight = admin ? TIGHTER : TIGHT;

  const onNew = isActive(pathname, NEW_TAB.href);
  const [unseen, setUnseen] = useState(false);
  useEffect(() => {
    if (!showNew) return;
    try {
      if (onNew) {
        localStorage.setItem(NEW_SEEN_KEY, NEW_SEEN_VALUE);
        setUnseen(false);
      } else {
        setUnseen(localStorage.getItem(NEW_SEEN_KEY) !== NEW_SEEN_VALUE);
      }
    } catch {
      // private mode etc. — just no dot.
    }
  }, [showNew, onNew]);
  const dot = unseen && !onNew ? <UnseenDot /> : null;
  // The temporary tab sits right after "home" so it stays in view even
  // when the row is too narrow and the later tabs scroll.
  const items = showNew ? [NAV[0], NEW_TAB, ...NAV.slice(1)] : NAV;

  // Close the drawer whenever the route changes.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // When the row is too narrow the tabs scroll sideways. Fade the edge
  // that has more tabs behind it, so a cut-off tab reads as "more this
  // way" rather than as a glitch.
  const listRef = useRef<HTMLUListElement>(null);
  const [fade, setFade] = useState({ left: false, right: false });
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const measure = () => {
      // (More than the row's own padding, which is empty.)
      const left = el.scrollLeft > 20;
      const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 12;
      setFade((f) => (f.left === left && f.right === right ? f : { left, right }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    // Web fonts change the tab widths once they load.
    document.fonts?.ready.then(measure).catch(() => {});
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [showNew, admin, unseen]);
  // There the tab of this page comes into view. (The dot on "new", which
  // appears a moment later, makes the row wider.)
  useEffect(() => {
    const el = listRef.current;
    const show = () => {
      const tab = el?.querySelector("[aria-current]")?.getBoundingClientRect();
      if (!el || !tab) return;
      const row = el.getBoundingClientRect();
      el.scrollLeft += tab.left + tab.width / 2 - row.left - row.width / 2;
    };
    show();
    document.fonts?.ready.then(show).catch(() => {});
  }, [pathname, unseen]);
  const mask =
    fade.left || fade.right
      ? `linear-gradient(to right, transparent 0, #000 ${fade.left ? 48 : 0}px, #000 calc(100% - ${fade.right ? 40 : 0}px), transparent 100%)`
      : undefined;

  return (
    <>
      <nav className="flex items-center justify-between gap-3">
        {/* Brand pill — visible on mobile so the bar isn't empty next to the
            hamburger; hidden on md+ where the full pill list takes over. */}
        <Link
          href="/"
          className="md:hidden lift inline-flex items-center rounded-pill px-4 py-2 text-sm font-semibold bg-white text-pink-800 border border-pink-100"
        >
          ✿ my world
        </Link>

        {/* Desktop pill list. flex-1 + overflow-x-auto so on widths where the
            row would otherwise wrap (iPad portrait, narrow laptops) the tabs
            scroll horizontally instead. Items must not shrink so they keep
            their natural width. Scrollbar hidden — drag/trackpad to scroll. */}
        <ul
          ref={listRef}
          // (The padding is there so that shadows aren't cut off.)
          className={`hidden md:flex items-center ${admin ? "gap-1.5 max-[1100px]:gap-1" : "gap-2 max-[1100px]:gap-1.5"} flex-1 min-w-0 -my-6 -ml-5 -mr-3 py-6 pl-5 pr-3 overflow-x-auto no-scrollbar`}
          style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
        >
          {items.map((item) => {
            const active = isActive(pathname, item.href);
            const temp = item.href === NEW_TAB.href;
            return (
              <li key={item.href} className="shrink-0">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  title={temp ? "what’s new" : undefined}
                  data-testid={temp ? "nav-new" : undefined}
                  className={
                    `lift inline-flex items-center rounded-pill px-3 ${tight} py-2 text-sm font-semibold border whitespace-nowrap ` +
                    (temp
                      ? newTabTone(active)
                      : active
                      ? "bg-pink-200 text-white border-pink-200 shadow-soft"
                      : "bg-white text-pink-800 border-pink-100 hover:border-pink-200")
                  }
                >
                  {temp ? (
                    <>
                      {item.label}
                      <span aria-hidden className="ml-1">✦</span>
                      {dot}
                    </>
                  ) : (
                    item.label
                  )}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-2 md:max-[1100px]:gap-1.5 shrink-0">
          {/* Temporary tab on phones: a small pill beside the menu button
              (the full list lives in the drawer). */}
          {showNew ? (
            <Link
              href={NEW_TAB.href}
              aria-current={onNew ? "page" : undefined}
              aria-label="what’s new"
              data-testid="nav-new-mobile"
              className={
                "md:hidden lift inline-flex items-center rounded-pill px-3 py-2 text-sm font-semibold border whitespace-nowrap " +
                newTabTone(onNew)
              }
            >
              <span aria-hidden>✦</span>
              <span className="ml-1 max-[359px]:hidden">{NEW_TAB.label}</span>
              {dot}
            </Link>
          ) : null}
          <StylePicker isAdmin={!!admin} />
          {/* Admin / login pill — visible on both. The admin link is hidden on
              mobile because it lives inside the drawer, but sign-out and login
              stay handy. */}
          {admin ? (
            <>
              <Link
                href="/admin"
                className={
                  `relative hidden md:inline-flex lift items-center rounded-pill px-3 ${tight} py-2 text-sm font-semibold border ` +
                  (pathname.startsWith("/admin")
                    ? "bg-pink-200 text-white border-pink-200 shadow-soft"
                    : "bg-white text-pink-800 border-pink-100 hover:border-pink-200")
                }
                title={admin.email}
              >
                ✿ admin{waiting}
              </Link>
              <form action={signOut} className="hidden md:block">
                <button
                  type="submit"
                  className={`lift inline-flex items-center rounded-pill px-3 ${tight} py-2 text-sm font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200`}
                >
                  sign out
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/login"
              className={`hidden md:inline-flex lift items-center rounded-pill px-3 ${tight} py-2 text-sm font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200`}
            >
              login
            </Link>
          )}

          {/* Mobile hamburger — md hidden */}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="open menu"
            aria-expanded={open}
            className="relative md:hidden lift inline-flex items-center justify-center w-10 h-10 rounded-full bg-white text-pink-800 border border-pink-100 hover:border-pink-200 text-lg"
          >
            ☰
            {waiting}
          </button>
        </div>
      </nav>

      {open ? (
        <MobileDrawer pathname={pathname} admin={admin} waiting={waiting} showNew={showNew} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

function MobileDrawer({
  pathname,
  admin,
  waiting,
  showNew,
  onClose,
}: {
  pathname: string;
  admin: { email: string } | null;
  waiting: React.ReactNode;
  showNew: boolean;
  onClose: () => void;
}) {
  const items = showNew ? [NAV[0], NEW_TAB, ...NAV.slice(1)] : NAV;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] bg-skynavy-900/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        className="absolute right-0 top-0 bottom-0 w-72 max-w-[85vw] bg-pink-50 border-l border-pink-100 shadow-soft flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-2 p-4 border-b border-pink-100">
          <p className="font-script text-pink-600 text-2xl leading-none">my world ✿</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="close menu"
            className="w-9 h-9 rounded-full bg-white text-pink-800 border border-pink-100 hover:border-pink-200 flex items-center justify-center"
          >
            ✕
          </button>
        </header>

        <ul className="flex flex-col gap-2 p-4 flex-1 overflow-auto">
          {items.map((item) => {
            const active = isActive(pathname, item.href);
            const temp = item.href === NEW_TAB.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={
                    "block rounded-md px-4 py-3 text-base font-semibold transition-colors " +
                    (temp
                      ? "border " + newTabTone(active)
                      : active
                      ? "bg-pink-200 text-white shadow-soft"
                      : "bg-white text-pink-800 border border-pink-100 hover:border-pink-200")
                  }
                >
                  {temp ? "what’s new ✦" : item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        <footer className="p-4 border-t border-pink-100 flex flex-col gap-2">
          {admin ? (
            <>
              <Link
                href="/admin"
                className={
                  "relative block rounded-md px-4 py-3 text-base font-semibold transition-colors " +
                  (pathname.startsWith("/admin")
                    ? "bg-pink-200 text-white shadow-soft"
                    : "bg-white text-pink-800 border border-pink-100 hover:border-pink-200")
                }
                title={admin.email}
              >
                ✿ admin{waiting}
              </Link>
              <form action={signOut}>
                <button
                  type="submit"
                  className="w-full rounded-md px-4 py-3 text-base font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200"
                >
                  sign out
                </button>
              </form>
            </>
          ) : (
            <Link
              href="/login"
              className="block rounded-md px-4 py-3 text-base font-semibold bg-white text-pink-800 border border-pink-100 hover:border-pink-200"
            >
              login
            </Link>
          )}
        </footer>
      </aside>
    </div>,
    document.body
  );
}
