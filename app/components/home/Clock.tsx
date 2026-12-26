"use client";

import { useEffect, useState } from "react";
import { clockTime, monthDay, weekday } from "@/lib/clock";

/** The visitor's own time and day. (Empty until the browser says what it is.) */
export function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(id);
  }, []);
  const minutes = now ? now.getHours() * 60 + now.getMinutes() : 0;
  return (
    <div className="lift relative flex items-center justify-between gap-4 rounded-lg border border-pink-100 bg-white p-4 shadow-soft sm:p-5">
      <div className="min-w-0">
        <div className="label text-pink-600">where you are</div>
        <div className="mt-2 whitespace-nowrap font-script text-[29px] leading-none sm:text-[34px] text-pink-800">{now ? clockTime(now) : "…"}</div>
        <div className="mt-1.5 text-xs font-medium text-lavender-600">{now ? `${weekday(now)}, ${monthDay(now)}` : " "}</div>
      </div>
      <svg aria-hidden viewBox="0 0 48 48" className={"w-[52px] shrink-0 transition-opacity max-sm:absolute max-sm:right-3 max-sm:top-9 max-sm:w-9 " + (now ? "" : "opacity-0")}>
        <circle cx="24" cy="24" r="20" fill="#FBEAF0" stroke="#ED93B1" strokeWidth="2" />
        {Array.from({ length: 12 }, (_, i) => (
          <circle key={i} cx="24" cy="8.5" r={i % 3 ? 0.8 : 1.5} fill="#D4537E" transform={`rotate(${i * 30} 24 24)`} />
        ))}
        <g stroke="#993556" strokeWidth="2.6" strokeLinecap="round">
          <path d="M24 24V14.5" transform={`rotate(${minutes / 2} 24 24)`} />
          <path d="M24 24V10.5" strokeWidth="1.9" transform={`rotate(${minutes * 6} 24 24)`} />
        </g>
        <circle cx="24" cy="24" r="2.2" fill="#FAC775" stroke="#993556" strokeWidth="1.2" />
      </svg>
    </div>
  );
}
