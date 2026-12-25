import type { ReactNode } from "react";

// The background of the link preview pictures that are drawn by code
// (opengraph-image.tsx). next/og draws them and knows only part of CSS: every
// box with more than one thing in it needs `display: "flex"`.

export const PREVIEW_SIZE = { width: 1200, height: 630 };

export function PreviewCard({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #FBEAF0 0%, #F4C0D1 55%, #CECBF6 100%)",
        color: "#72243E",
        fontFamily: "Georgia, serif",
        position: "relative",
      }}
    >
      <Sparkle x={80} y={60} s={52} color="#D4537E" />
      <Sparkle x={1040} y={470} s={64} color="#7F77DD" />
      <Sparkle x={990} y={120} s={30} color="#EF9F27" />
      <Sparkle x={210} y={430} s={22} color="#ED93B1" />
      {children}
    </div>
  );
}

// Four-point sparkle (the default font has no ✦ glyph).
function Sparkle({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" style={{ position: "absolute", left: x, top: y }}>
      <path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0 Z" fill={color} />
    </svg>
  );
}
