import { ImageResponse } from "next/og";
import { PREVIEW_SIZE, PreviewCard } from "./components/PreviewCard";

// Link preview picture for the whole site (pages without their own).
export const alt = "my world ✿ — a personal corner of the internet";
export const size = PREVIEW_SIZE;
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <PreviewCard>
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
      </PreviewCard>
    ),
    size
  );
}
