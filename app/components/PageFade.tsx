"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

/**
 * Switches on the fade between pages (.page-in in globals.css) from the
 * second page on. The first page has to be there at once: fading it in
 * kept its text invisible a third of a second longer on every visit.
 */
export function PageFade() {
  const pathname = usePathname();
  const first = useRef(pathname);
  // A layout effect runs after the new page is in place and before it is
  // painted, so its fade starts from the first frame.
  useLayoutEffect(() => {
    if (pathname !== first.current) document.documentElement.dataset.moved = "";
  }, [pathname]);
  return null;
}
