import { ImageResponse } from "next/og";

// Link-preview card for the whole site (pages without their own image).
export const alt = "my world ✿ — a personal corner of the internet";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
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
        <div
          style={{
            display: "flex",
            width: 150,
            height: 150,
            borderRadius: 999,
            background: "radial-gradient(circle at 30% 30%, #AFA9EC, #534AB7)",
            boxShadow: "0 20px 60px rgba(83,74,183,0.35)",
            marginBottom: 36,
          }}
        />
        <div style={{ fontSize: 96, fontStyle: "italic", letterSpacing: -1 }}>welcome to my world</div>
        <div style={{ fontSize: 30, marginTop: 18, color: "#534AB7", letterSpacing: 6, textTransform: "uppercase" }}>
          photos · sky · little moments
        </div>
      </div>
    ),
    size
  );
}

// Four-point sparkle (the default OG font has no ✦ glyph).
function Sparkle({ x, y, s, color }: { x: number; y: number; s: number; color: string }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" style={{ position: "absolute", left: x, top: y }}>
      <path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0 Z" fill={color} />
    </svg>
  );
}
