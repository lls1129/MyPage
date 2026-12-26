// What drifts through a picture, and what can be painted behind a person.
// Everything follows from the time alone: the photo has the very petals that
// were on the screen when the button was pressed.

import type { Air, Behind } from "./looks";
import { heart, star } from "./wears";

type Ctx = CanvasRenderingContext2D;

/** The same "random" number for the same i and k, 0–1. */
const some = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const part = (x: number) => x - Math.floor(x);

function glowing(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "#fffbe8");
  g.addColorStop(0.16, color);
  g.addColorStop(1, color + "00");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

const AIR: Record<Air, (c: Ctx, w: number, h: number, u: number, t: number) => void> = {
  petals(c, w, h, u, t) {
    const colors = ["#F9C3D3", "#F5A8C0", "#FFE1EA", "#F7B4C8"];
    for (let i = 0; i < 34; i++) {
      const near = i % 9 === 0;
      const size = u * (near ? 5.5 : 1.7 + some(i, 1) * 1.7);
      const way = part(some(i, 2) + t * (0.05 + some(i, 3) * 0.05) * (near ? 1.7 : 1));
      const x = part(some(i, 4) + way * 0.35) * (w + size * 4) - size * 2 + Math.sin(t * (0.7 + some(i, 5)) + i) * u * 3;
      const y = way * (h + size * 4) - size * 2;
      c.save();
      c.translate(x, y);
      c.rotate(i + t * (some(i, 6) - 0.5) * 2.4);
      c.scale(size / 10, (size / 10) * (0.45 + 0.55 * Math.abs(Math.sin(t * 1.1 + i * 2))));
      c.globalAlpha = near ? 0.42 : 0.9;
      c.fillStyle = colors[i % 4];
      c.beginPath();
      c.moveTo(0, 10);
      c.bezierCurveTo(-12, 2, -8, -10, -2.5, -10);
      c.lineTo(0, -7);
      c.lineTo(2.5, -10);
      c.bezierCurveTo(8, -10, 12, 2, 0, 10);
      c.fill();
      c.restore();
    }
  },
  snow(c, w, h, u, t) {
    for (let i = 0; i < 110; i++) {
      const deep = i % 11 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
      const r = u * ([0.28, 0.55, 1.7][deep] + some(i, 1) * [0.2, 0.35, 0.9][deep]);
      const way = part(some(i, 2) + t * (0.05 + deep * 0.028 + some(i, 3) * 0.03));
      const x = part(some(i, 4) + Math.sin(t * 0.5 + i) * 0.012 + way * 0.08) * (w + r * 2) - r;
      const y = way * (h + r * 4) - r * 2;
      c.globalAlpha = [0.9, 0.95, 0.4][deep];
      if (deep === 2) {
        const g = c.createRadialGradient(x, y, r * 0.3, x, y, r);
        g.addColorStop(0, "#fff");
        g.addColorStop(1, "#fff0");
        c.fillStyle = g;
      } else c.fillStyle = "#fff";
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    }
  },
  rain(c, w, h, u, t) {
    c.lineCap = "round";
    for (let i = 0; i < 95; i++) {
      const near = i % 5 === 0;
      const long = u * (near ? 11 : 5 + some(i, 1) * 3);
      const way = part(some(i, 2) + t * (near ? 1.5 : 0.95 + some(i, 3) * 0.3));
      const x = some(i, 4) * w * 1.15 - way * w * 0.07;
      const y = way * (h + long * 2) - long;
      c.globalAlpha = near ? 0.3 : 0.42;
      c.strokeStyle = "#EAF4FF";
      c.lineWidth = u * (near ? 0.42 : 0.2);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x - long * 0.1, y + long);
      c.stroke();
    }
  },
  fireflies(c, w, h, u, t) {
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 26; i++) {
      const x = (0.04 + some(i, 1) * 0.92 + Math.sin(t * (0.2 + some(i, 2) * 0.3) + i) * 0.045) * w;
      const y = (0.22 + some(i, 3) * 0.74 + Math.cos(t * (0.25 + some(i, 4) * 0.3) + i * 2) * 0.04) * h;
      c.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.sin(t * (0.8 + some(i, 5)) + i * 3)) ** 0.7;
      glowing(c, x, y, u * (1.7 + some(i, 6) * 2.5), "#FFD36E");
    }
  },
  hearts(c, w, h, u, t) {
    const colors = ["#ED93B1", "#D4537E", "#F4C0D1", "#AFA9EC"];
    for (let i = 0; i < 20; i++) {
      const way = part(some(i, 2) + t * (0.05 + some(i, 3) * 0.05));
      c.globalAlpha = 0.85 * Math.sin(way * Math.PI) ** 0.5;
      heart(c, some(i, 1) * w + Math.sin(t + i) * u * 2, h * (1.05 - way * 1.1), u * (1.8 + some(i, 4) * 2.4), colors[i % 4], Math.sin(t * 0.8 + i) * 0.35);
    }
  },
  bubbles(c, w, h, u, t) {
    for (let i = 0; i < 17; i++) {
      const r = u * (1.8 + some(i, 1) * 5.4);
      const way = part(some(i, 2) + t * (0.025 + some(i, 3) * 0.03));
      const x = some(i, 4) * w + Math.sin(t * 0.7 + i) * u * 3;
      const y = h + r - way * (h + r * 2);
      const g = c.createRadialGradient(x - r * 0.25, y - r * 0.25, r * 0.2, x, y, r);
      g.addColorStop(0, "#ffffff08");
      g.addColorStop(0.72, "#E9E4FF24");
      g.addColorStop(0.92, i % 2 ? "#F9C3D3A0" : "#C9C4FFA0");
      g.addColorStop(1, "#ffffffC0");
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
      c.strokeStyle = "#ffffffE0";
      c.lineWidth = Math.max(1, r * 0.09);
      c.lineCap = "round";
      c.beginPath();
      c.arc(x, y, r * 0.7, 3.5, 4.4);
      c.stroke();
    }
  },
  dust(c, w, h, u, t) {
    const now = Math.floor(t * 8);
    c.strokeStyle = c.fillStyle = "#FFF6E4";
    for (let i = 0; i < 3; i++) {
      if (some(now, i) > 0.45) continue;
      const x = some(Math.floor(now / 5), i + 9) * w;
      c.globalAlpha = 0.22;
      c.lineWidth = u * 0.14;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + (some(now, i + 3) - 0.5) * u, h);
      c.stroke();
    }
    for (let i = 0; i < 9; i++) {
      c.globalAlpha = 0.5;
      c.beginPath();
      c.ellipse(some(now, i + 20) * w, some(now, i + 40) * h, u * (0.12 + some(now, i + 60) * 0.3), u * 0.12, i, 0, 7);
      c.fill();
    }
  },
  sunbeam(c, w, h, u, t) {
    c.globalCompositeOperation = "screen";
    const far = Math.hypot(w, h);
    const g = c.createRadialGradient(w * 0.94, h * 0.03, 0, w * 0.94, h * 0.03, far * 0.75);
    g.addColorStop(0, "#FFDFA0");
    g.addColorStop(0.18, "#FFB86A90");
    g.addColorStop(1, "#FF9A5A00");
    c.globalAlpha = 0.82 + Math.sin(t * 0.6) * 0.06;
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (const [k, r, color] of [[0.34, 3.2, "#FFD79A"], [0.52, 6.5, "#FFB5A0"], [0.7, 2.2, "#FFE9C0"], [0.86, 9, "#F9B0C0"]] as const) {
      c.globalAlpha = 0.17;
      c.fillStyle = color;
      c.beginPath();
      c.arc(w * (0.94 - k * 0.8), h * (0.03 + k * 0.86), u * r, 0, 7);
      c.fill();
    }
  },
};

export function drawAir(c: Ctx, air: Air | undefined, w: number, h: number, t: number) {
  if (!air) return;
  c.save();
  AIR[air](c, w, h, Math.min(w, h) / 100, t);
  c.restore();
}

// ---- behind a person --------------------------------------------------

function sky(c: Ctx, w: number, h: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, 0, 0, h);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

function cloud(c: Ctx, x: number, y: number, r: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  for (const [dx, dy, k] of [[-1.5, 0.25, 0.62], [-0.75, -0.2, 0.85], [0.1, -0.45, 1.05], [0.95, -0.12, 0.8], [1.6, 0.28, 0.58], [0, 0.3, 0.9]]) {
    c.moveTo(x + (dx + k) * r, y + dy * r);
    c.arc(x + dx * r, y + dy * r, k * r, 0, 7);
  }
  c.fill();
}

const BACKS: Record<Exclude<Behind, "same" | "blur">, (c: Ctx, w: number, h: number, u: number) => void> = {
  stars(c, w, h, u) {
    sky(c, w, h, "#0F0D2E", "#26215C", "#5A4A9C", "#B98BC4");
    for (let i = 0; i < 150; i++) {
      c.globalAlpha = 0.4 + some(i, 3) * 0.6;
      const [x, y] = [some(i, 1) * w, some(i, 2) ** 1.4 * h * 0.92];
      if (i % 8) {
        c.fillStyle = "#FFF7E6";
        c.beginPath();
        c.arc(x, y, u * (0.16 + some(i, 4) * 0.26), 0, 7);
        c.fill();
      } else star(c, x, y, u * (1.2 + some(i, 5) * 1.4), i % 3 ? "#FFF3D2" : "#F9CBD9");
    }
    c.globalAlpha = 1;
    const [x, y, r] = [w * 0.82, h * 0.16, u * 9];
    glowing(c, x, y, r * 3, "#FAC775");
    c.fillStyle = "#FFE9B8";
    // Two circles: the second one takes away what's not lit.
    c.beginPath();
    c.arc(x, y, r, 0.45, 0.45 + Math.PI * 1.34);
    c.arc(x + r * 0.5, y - r * 0.24, r * 0.83, 4.44, 0.67, true);
    c.fill();
    cloud(c, w * 0.12, h * 0.95, u * 11, "#D7A9D2A0");
    cloud(c, w * 0.9, h * 0.98, u * 13, "#E7B9D3A0");
  },
  clouds(c, w, h, u) {
    sky(c, w, h, "#C9C4F6", "#F0C6E0", "#FFE3DC", "#FFF1E2");
    for (const [x, y, r, color] of [[0.16, 0.2, 8, "#FFFFFF90"], [0.86, 0.13, 10, "#FFF6FAB0"], [0.93, 0.5, 9, "#FFE9F1B0"], [0.05, 0.56, 11, "#FFF3F7B0"], [0.24, 0.88, 14, "#FFFFFFC0"], [0.78, 0.9, 16, "#FFF6FAC8"], [0.5, 1, 17, "#FFFFFFD8"]] as const) cloud(c, x * w, y * h, r * u, color);
    for (let i = 0; i < 16; i++) star(c, some(i, 1) * w, some(i, 2) * h * 0.7, u * (0.9 + some(i, 3) * 1.4), "#FFFFFFD8");
  },
  meadow(c, w, h, u) {
    sky(c, w, h * 0.75, "#BFE0F2", "#E6F1F0", "#FFF2DC");
    cloud(c, w * 0.2, h * 0.16, u * 8, "#FFFFFFD0");
    cloud(c, w * 0.84, h * 0.24, u * 9, "#FFFFFFC0");
    const hill = (from: number, to: number, up: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, h);
      c.lineTo(0, from * h);
      c.bezierCurveTo(w * 0.3, (from - up) * h, w * 0.65, (to + up) * h, w, to * h);
      c.lineTo(w, h);
      c.fill();
    };
    hill(0.56, 0.5, 0.12, "#BFDDB4");
    hill(0.62, 0.68, 0.1, "#A7D0A0");
    hill(0.76, 0.72, 0.06, "#8FC08E");
    const colors = ["#FFFFFF", "#F9C3D3", "#FAC775", "#C9C4F6", "#ED93B1"];
    for (let i = 0; i < 130; i++) {
      const y = 0.72 + some(i, 2) * 0.28;
      const r = u * (0.35 + (y - 0.7) * 3.4);
      const x = some(i, 1) * w;
      for (let k = 0; k < 5; k++) {
        c.fillStyle = colors[i % 5];
        c.beginPath();
        c.arc(x + Math.cos(k * 1.257) * r, y * h + Math.sin(k * 1.257) * r, r * 0.72, 0, 7);
        c.fill();
      }
      c.fillStyle = i % 5 === 2 ? "#BA7517" : "#EF9F27";
      c.beginPath();
      c.arc(x, y * h, r * 0.55, 0, 7);
      c.fill();
    }
  },
  hearts(c, w, h, u) {
    sky(c, w, h, "#FBE3EB", "#F9D3DF");
    c.fillStyle = "#FFFFFF50";
    for (let x = -1; x * u * 9 < w; x += 2) c.fillRect(x * u * 9, 0, u * 9, h);
    const colors = ["#ED93B1", "#FFFFFF", "#AFA9EC", "#D4537E", "#FAC775"];
    for (let k = 0; k * u * 15 < w + u * 15; k++) {
      const x = (k + 0.4) * u * 15;
      const long = h * (0.42 + some(k, 1) * 0.5);
      c.strokeStyle = "#C97C96";
      c.lineWidth = u * 0.18;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, long);
      c.stroke();
      for (let y = u * (6 + some(k, 2) * 8), i = 0; y < long + u; y += u * 13, i++) heart(c, x, y, u * 3.8, colors[(i + k * 2) % 5], (some(k, i + 5) - 0.5) * 0.4);
    }
  },
};

const painted = new Map<string, HTMLCanvasElement>();

/** Painted once for each shape of picture. */
export function backdrop(id: Exclude<Behind, "same" | "blur">, w: number, h: number): HTMLCanvasElement {
  const k = 900 / Math.max(w, h);
  const [bw, bh] = [Math.round(w * k), Math.round(h * k)];
  const key = `${id} ${bw}x${bh}`;
  let canvas = painted.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = bw;
    canvas.height = bh;
    BACKS[id](canvas.getContext("2d")!, bw, bh, Math.min(bw, bh) / 100);
    if (painted.size > 5) painted.clear();
    painted.set(key, canvas);
  }
  return canvas;
}
