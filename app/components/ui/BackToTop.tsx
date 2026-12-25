"use client";

// Small "↑ top" button that appears once the page has been scrolled a
// screen or so. Mounted once by PageShell.

import { useEffect, useState } from "react";

export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > Math.max(600, window.innerHeight * 0.9));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <button
      type="button"
      aria-label="back to top"
      title="back to top"
      onClick={() => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      }}
      className={
        "fixed z-[70] right-4 sm:right-6 w-11 h-11 rounded-full bg-white text-pink-800 border border-pink-100 shadow-soft " +
        "flex items-center justify-center text-lg font-semibold hover:border-pink-200 transition-all duration-300 " +
        (show ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3 pointer-events-none")
      }
      style={{ bottom: "calc(1.25rem + env(safe-area-inset-bottom) + var(--mw-bottom, 0px))" }}
      data-testid="back-to-top"
    >
      ↑
    </button>
  );
}
