"use client";

import { useEffect, useRef, useState } from "react";

// Text that hasn't been saved yet survives a closed tab or a crash: it's
// kept in this browser, and offered again the next time the form opens.

type Copy<T> = { fields: T; at: number };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function read<T>(key: string): Copy<T> | null {
  try {
    const copy = JSON.parse(localStorage.getItem(key) ?? "null") as Copy<T> | null;
    return copy && typeof copy.at === "number" && copy.fields ? copy : null;
  } catch {
    return null;
  }
}

function forget(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // storage blocked
  }
}

/**
 * `saved` is what the server has. Returns whether `fields` differ from it,
 * and a copy from an earlier visit if there is one (`found`), until the
 * person has decided what to do with it.
 */
export function useUnsaved<T>(key: string, fields: T, saved: T) {
  const dirty = !same(fields, saved);
  const [found, setFound] = useState<Copy<T> | null>(null);
  const first = useRef({ key, saved });

  useEffect(() => {
    const copy = read<T>(first.current.key);
    if (copy && !same(copy.fields, first.current.saved)) setFound(copy);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(key, JSON.stringify({ fields, at: Date.now() } satisfies Copy<T>));
      } catch {
        // storage blocked or full: the warning below still works
      }
    }, 300);
    return () => clearTimeout(t);
  }, [key, fields, dirty]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return {
    dirty,
    found,
    /** The copy was taken over or thrown away. */
    settle: () => {
      setFound(null);
      forget(first.current.key);
    },
    /** Everything is on the server now. */
    forget: () => forget(key),
  };
}
