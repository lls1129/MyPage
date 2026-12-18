// A finished picture with its (CSS) frame around it. Frames are the one
// decoration that stays live: a plain border/padding box around a plain
// image, so there's nothing to drift. Shared by every viewer and the
// editor's preview, so the preview shows exactly what visitors get.

import {
  frameMatBgFor,
  frameOuterRadiusFor,
  frameOverlayFor,
  framePadFor,
} from "../cover-decorations";

export function FramedPicture({
  frame,
  frameWidth,
  frameOpacity,
  fill = false,
  className = "",
  children,
}: {
  /** Resolved frame preset id (null = none). */
  frame: string | null;
  frameWidth: string | null | undefined;
  frameOpacity?: number | null;
  /** Fill a sized parent (absolute inset-0) instead of flowing. */
  fill?: boolean;
  className?: string;
  /** The picture: an <img> / <canvas> styled to fill its box. */
  children: React.ReactNode;
}) {
  const width = frameWidth || "medium";
  const overlay = frameOverlayFor(frame, width);
  const pad = framePadFor(frame, width);
  const radius = frameOuterRadiusFor(frame, width);
  const mat = frameMatBgFor(frame);
  return (
    <div
      className={
        (fill ? "absolute inset-0 " : "relative ") +
        // theme-keep: a white mat stays white in the dark theme.
        "theme-keep overflow-hidden " +
        [pad, radius, pad ? mat : "", className].filter(Boolean).join(" ")
      }
    >
      <div className={"relative w-full h-full overflow-hidden " + (pad && radius ? "rounded-[inherit]" : "")}>
        {children}
      </div>
      {overlay ? (
        <div
          aria-hidden
          className={"absolute inset-0 pointer-events-none " + overlay}
          style={frameOpacity != null && frameOpacity !== 1 ? { opacity: frameOpacity } : undefined}
        />
      ) : null}
    </div>
  );
}
