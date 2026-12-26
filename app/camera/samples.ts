// The little pictures on the buttons: a drawn face with each effect on it, and
// so on. Drawn with the same strokes as the real thing.

import { backdrop } from "@/lib/camera/air";
import type { Face, Spot } from "@/lib/camera/face";
import { cardFor, drawFrame } from "@/lib/camera/frames";
import type { Behind, FrameId, Touch, Wear } from "@/lib/camera/looks";
import { putOn } from "@/lib/camera/wears";

const spots = (...n: number[]): Spot[] => Array.from({ length: n.length / 2 }, (_, i) => ({ x: n[i * 2], y: n[i * 2 + 1] }));

/** A face 100 wide in a square of 200. */
const FACE: Face = {
  points: [],
  eyes: [{ x: 78, y: 112 }, { x: 122, y: 112 }],
  temples: [{ x: 51, y: 104 }, { x: 149, y: 104 }],
  cheeks: [{ x: 70, y: 130 }, { x: 130, y: 130 }],
  dust: [spots(62, 122, 72, 127, 84, 128, 66, 134, 76, 137, 57, 130), spots(138, 122, 128, 127, 116, 128, 134, 134, 124, 137, 143, 130)],
  lids: [spots(72, 105, 78, 103, 84, 105), spots(116, 105, 122, 103, 128, 105)],
  forehead: spots(51, 104, 53, 94, 57, 85, 63, 77, 71, 71, 80, 66, 90, 64, 100, 63, 110, 64, 120, 66, 129, 71, 137, 77, 143, 85, 147, 94, 149, 104),
  top: { x: 100, y: 65 },
  middle: { x: 100, y: 84 },
  bridge: { x: 100, y: 111 },
  nose: { x: 100, y: 125 },
  mouth: { x: 100, y: 138 },
  chin: { x: 100, y: 160 },
  tilt: 0,
  turn: 0,
  size: 100,
  open: 0,
};

function square(canvas: HTMLCanvasElement, draw: (c: CanvasRenderingContext2D) => void) {
  canvas.width = canvas.height = 200;
  draw(canvas.getContext("2d")!);
}

function face(c: CanvasRenderingContext2D, touch?: Touch) {
  c.fillStyle = "#F7D9C8";
  c.strokeStyle = "#C98F7E";
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(100, 112, 50, 49, 0, 0, 7);
  c.fill();
  c.stroke();
  c.fillStyle = "#72243E";
  for (const x of [78, 122]) {
    c.beginPath();
    c.ellipse(x, 112, 4.4, 5.6, 0, 0, 7);
    c.fill();
  }
  const rgb = (v: readonly number[]) => v.map((n) => Math.round(n * 255)).join(" ");
  if (touch && touch.id !== "none") {
    for (const { x, y } of FACE.cheeks) {
      const g = c.createRadialGradient(x, y, 0, x, y, 17);
      g.addColorStop(0, `rgb(${rgb(touch.blush)} / ${0.25 + touch.cheeks})`);
      g.addColorStop(1, `rgb(${rgb(touch.blush)} / 0)`);
      c.fillStyle = g;
      c.fillRect(x - 17, y - 17, 34, 34);
    }
    c.fillStyle = "#ffffffd0";
    c.beginPath();
    c.ellipse(76, 88, 9, 4.500, -0.5, 0, 7);
    c.fill();
  }
  c.strokeStyle = touch && touch.id !== "none" ? `rgb(${rgb(touch.lip)})` : "#A8526A";
  c.lineWidth = touch ? 5 : 3;
  c.lineCap = "round";
  c.beginPath();
  c.arc(100, 131, 9, 0.5, Math.PI - 0.5);
  c.stroke();
}

export const sampleWear = (canvas: HTMLCanvasElement, id: Wear) =>
  square(canvas, (c) => {
    if (id === "bunny" || id === "halo") c.setTransform(0.86, 0, 0, 0.86, 14, 30);
    else c.setTransform(1.08, 0, 0, 1.08, -8, -8);
    face(c);
    putOn(c, id, [FACE], 8.1);
  });

export const sampleTouch = (canvas: HTMLCanvasElement, touch: Touch) =>
  square(canvas, (c) => {
    c.setTransform(1.36, 0, 0, 1.36, -36, -52);
    face(c, touch);
  });

/** Somebody from the shoulders up, in front of it. */
function person(c: CanvasRenderingContext2D) {
  c.fillStyle = "#F4C0D1";
  c.beginPath();
  c.ellipse(100, 204, 62, 54, 0, 0, 7);
  c.fill();
  c.fillStyle = "#8A5A4A";
  c.beginPath();
  c.ellipse(100, 98, 43, 47, 0, 0, 7);
  c.fill();
  c.save();
  c.translate(37, 35);
  c.scale(0.63, 0.63);
  face(c);
  c.restore();
}

export const sampleBehind = (canvas: HTMLCanvasElement, id: Behind) =>
  square(canvas, (c) => {
    c.fillStyle = "#EEEDFE";
    c.fillRect(0, 0, 200, 200);
    if (id === "same" || id === "blur") {
      const spread = id === "blur" ? 16 : 0;
      for (const [x, y, r, color] of [[34, 46, 26, "206 203 246"], [168, 60, 32, "250 199 117"], [28, 130, 24, "237 147 177"], [176, 142, 24, "175 169 236"]] as const) {
        const g = c.createRadialGradient(x, y, Math.max(0, r - spread), x, y, r + spread);
        g.addColorStop(0, `rgb(${color})`);
        g.addColorStop(1, `rgb(${color} / ${spread ? 0 : 1})`);
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, r + spread, 0, 7);
        c.fill();
      }
    } else c.drawImage(backdrop(id, 200, 200), 0, 0, 200, 200);
    person(c);
  });

export const sampleFrame = (canvas: HTMLCanvasElement, id: FrameId) => {
  const card = cardFor(id, 150, id === "instant" ? 140 : 160);
  canvas.width = card.w;
  canvas.height = card.h;
  const c = canvas.getContext("2d")!;
  const g = c.createLinearGradient(0, card.y, 0, card.y + card.ph);
  g.addColorStop(0, "#CECBF6");
  g.addColorStop(0.62, "#F9D3DF");
  g.addColorStop(0.63, "#A7D0A0");
  c.fillStyle = g;
  c.fillRect(card.x, card.y, card.pw, card.ph);
  drawFrame(c, id, card, id === "ribbon" ? "" : "hello", new Date());
};
