"use client";

// Thin bar along the top of the window that fills as you read the
// element with id `targetId` (a blog post).

import { useEffect, useState } from "react";

export function ReadingProgress({ targetId }: { targetId: string }) {
  const [p, setP] = useState(0);
  useEffect(() => {
    const el = document.getElementById(targetId);
    if (!el) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const total = r.height - window.innerHeight;
      const done = total <= 0 ? (r.top <= 0 ? 1 : 0) : -r.top / total;
      setP(Math.max(0, Math.min(1, done)));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [targetId]);
  return (
    <div aria-hidden className="fixed top-0 left-0 right-0 z-[80] h-[3px] pointer-events-none">
      <div
        className="h-full bg-gradient-to-r from-pink-200 via-pink-400 to-lavender-400 rounded-r-full"
        style={{ width: `${(p * 100).toFixed(2)}%`, transition: "width 80ms linear" }}
        data-testid="reading-progress"
      />
    </div>
  );
}
