"use client";

import { useEffect, useState } from "react";

/** Whether the small round buttons at the bottom edge should step aside. On a
 *  phone they lie on the text, so they go while somebody reads on, and come
 *  back on the way up, at the top and at the very end. (Only where there's no
 *  room beside the text: see `.step-aside` in globals.css.) */
export function useStepAside(): boolean {
  const [aside, setAside] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const look = () => {
      const end = document.documentElement.scrollHeight - window.innerHeight;
      // (A phone lets a page be pulled over its ends, and it springs back.)
      const at = Math.min(Math.max(window.scrollY, 0), Math.max(end, 0));
      if (at < 80 || at > end - 40) setAside(false);
      else if (Math.abs(at - last) < 6) return;
      else setAside(at > last);
      last = at;
    };
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, []);
  return aside;
}
