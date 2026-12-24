"use client";

import Link from "next/link";
import { optimizedSrc } from "@/lib/image-url";
import type { PhotoVersion } from "@/lib/versions";

// "3 versions" under an open photo, as small pictures to switch between.
export function VersionStrip({
  versions,
  currentId,
  onOpen,
  dark = false,
}: {
  versions?: PhotoVersion[];
  currentId: string;
  /** Open it in place instead of following the link. */
  onOpen?: (id: string) => void;
  dark?: boolean;
}) {
  if (!versions || versions.length < 2) return null;
  return (
    <div className="mt-4" data-testid="versions">
      <p className={"text-[11px] font-semibold " + (dark ? "text-cream/60" : "text-lavender-600")}>
        {versions.length} versions of this photo
      </p>
      <ul className="flex flex-wrap gap-2 mt-1.5">
        {versions.map((v, i) => {
          const current = v.id === currentId;
          return (
            <li key={v.id}>
              <Link
                href={v.href}
                scroll={false}
                aria-current={current ? "true" : undefined}
                aria-label={`version ${i + 1}${v.hidden ? " (hidden)" : ""}`}
                title={v.hidden ? "hidden from visitors" : undefined}
                onClick={(e) => {
                  if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  if (!current) onOpen(v.id);
                }}
                className={
                  "block w-14 h-14 rounded-sm overflow-hidden border-2 transition " +
                  (current
                    ? "border-pink-300"
                    : dark
                    ? "border-cream/20 hover:border-cream/60"
                    : "border-pink-100 hover:border-pink-300")
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={optimizedSrc(v.src, 128)}
                  alt=""
                  loading="lazy"
                  className={"w-full h-full object-cover " + (v.hidden ? "opacity-45" : "")}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
