// What a face can put on, drawn onto the picture. All sizes are parts of the
// face: it is 100 wide.

import { apart, between, type Face, type Spot } from "./face";
import type { Wear } from "./looks";

type Ctx = CanvasRenderingContext2D;

const PINK = "#ED93B1";
const ROSE = "#D4537E";
const WINE = "#72243E";
const PALE = "#FBEAF0";
const GOLD = "#FAC775";
const AMBER = "#EF9F27";
const LILAC = "#AFA9EC";
const LEAF = "#9CC79A";

/** Draws around a spot, upright for the face, in hundredths of its width. */
function at(c: Ctx, f: Face, p: Spot, draw: () => void, turn = 0, wide = 1, high = 1) {
  c.save();
  c.translate(p.x, p.y);
  c.rotate(f.tilt + turn);
  c.scale((f.size / 100) * wide, (f.size / 100) * high);
  draw();
  c.restore();
}

/** On top of the head. When it turns, the face goes one way and the rest of
 *  the head the other. */
const onHead = (f: Face, x: number, y: number): Spot => from(f, f.top, x - f.turn * 24, y);

/** From a spot so far to the side and up, seen from the face. */
export function from(f: Face, p: Spot, x: number, y: number): Spot {
  const [cos, sin, k] = [Math.cos(f.tilt), Math.sin(f.tilt), f.size / 100];
  return { x: p.x + (x * cos - y * sin) * k, y: p.y + (x * sin + y * cos) * k };
}

const paths = new Map<string, Path2D>();
const shape = (d: string) => paths.get(d) ?? paths.set(d, new Path2D(d)).get(d)!;

function fill(c: Ctx, d: string, color: string | CanvasGradient, line?: string | CanvasGradient, wide = 1.6) {
  c.fillStyle = color;
  c.fill(shape(d));
  if (!line) return;
  c.strokeStyle = line;
  c.lineWidth = wide;
  c.stroke(shape(d));
}

const HEART = "M0 9C-12 1-13-9-6-10.5-2.5-11.2-.6-8.8 0-7 .6-8.8 2.5-11.2 6-10.5 13-9 12 1 0 9Z";
const STAR = "M0-10C1-3 3-1 10 0 3 1 1 3 0 10-1 3-3 1-10 0-3-1-1-3 0-10Z";

export function heart(c: Ctx, x: number, y: number, size: number, color: string, turn = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(size / 10, size / 10);
  fill(c, HEART, color);
  c.restore();
}

export function star(c: Ctx, x: number, y: number, size: number, color: string, turn = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(size / 10, size / 10);
  fill(c, STAR, color);
  c.restore();
}

/** Towards the hair a color runs out, as if hair fell over it. */
function rising(c: Ctx, color: string, from: number, to: number) {
  const g = c.createLinearGradient(0, from, 0, to);
  g.addColorStop(0, color + "00");
  g.addColorStop(1, color);
  return g;
}

/** Two ears, further apart or closer together when the head turns. */
function ears(c: Ctx, f: Face, x: number, y: number, lean: number, draw: (side: number) => void) {
  for (const side of [-1, 1]) {
    const away = Math.max(0, side * f.turn);
    at(c, f, onHead(f, side * x * (1 - away * 0.3), y), () => (c.scale(side, 1), draw(side)), side * lean, 1 - away * 0.4);
  }
}

function nose(c: Ctx, f: Face, color: string, line: string, big = 1) {
  at(c, f, f.nose, () => {
    c.translate(f.turn * 3, 0);
    c.scale(big, big);
    fill(c, "M-7.500-3.500C-7-6.500 7-6.500 7.500-3.500 8 0 3 5 0 5-3 5-8 0-7.500-3.500Z", color, line, 1.1);
    c.fillStyle = "#ffffffb0";
    c.beginPath();
    c.ellipse(-2.6, -3, 2.4, 1.1, -0.2, 0, 7);
    c.fill();
  });
}

function whiskers(c: Ctx, f: Face, color: string) {
  c.lineCap = "round";
  f.cheeks.forEach((cheek, i) => {
    const side = i ? 1 : -1;
    const away = Math.max(0, side * f.turn);
    at(c, f, between(cheek, f.mouth, 0.28), () => {
      c.strokeStyle = color;
      c.lineWidth = 1.3;
      for (const k of [-1, 0, 1]) {
        c.beginPath();
        c.moveTo(side * 2, k * 4);
        c.quadraticCurveTo(side * 18, k * 7 - 3, side * 36, k * 10 - 1);
        c.stroke();
      }
    }, 0, 1 - away * 0.6);
  });
}

function flower(c: Ctx, kind: number, size: number, turn: number) {
  c.save();
  c.rotate(turn);
  c.scale(size / 10, size / 10);
  if (kind === 1) {
    // A rose.
    fill(c, "M-9 1C-10-6-5-10 0-10S10-6 9 1 4 10 0 10-8 8-9 1Z", PINK, ROSE, 0.9);
    c.strokeStyle = ROSE;
    c.lineWidth = 1;
    c.stroke(shape("M-5-3C-3-7 4-7 5-2S0 5-2 2 1-2 2 0M-8 2C-5 7 4 8 7 2"));
  } else {
    const [petal, line, middle, many] = kind === 2 ? [LILAC, "#7F77DD", PALE, 5] as const : kind === 3 ? ["#FFF6F9", "#E3AFC1", AMBER, 8] as const : ["#F9CBD9", ROSE, GOLD, 5] as const;
    c.fillStyle = petal;
    c.strokeStyle = line;
    c.lineWidth = 0.7;
    for (let i = 0; i < many; i++) {
      c.save();
      c.rotate((i / many) * Math.PI * 2);
      c.beginPath();
      c.ellipse(0, -5.6, many > 5 ? 2.3 : 3.7, 4.6, 0, 0, 7);
      c.fill();
      c.stroke();
      c.restore();
    }
    c.fillStyle = middle;
    c.beginPath();
    c.arc(0, 0, many > 5 ? 3 : 2.5, 0, 7);
    c.fill();
  }
  c.restore();
}

function butterfly(c: Ctx, wings: string, inner: string, flap: number) {
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side * flap, 1);
    fill(c, "M1-1C5-14 18-17 19-9 20-2 10 1 1 1Z", wings, WINE, 0.8);
    fill(c, "M1 1C9 1 15 6 12 11 9 15 3 10 1 3Z", inner, WINE, 0.8);
    c.fillStyle = "#ffffffc0";
    c.beginPath();
    c.arc(13, -9, 2, 0, 7);
    c.fill();
    c.restore();
  }
  c.strokeStyle = WINE;
  c.lineWidth = 1.6;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(0, -4);
  c.lineTo(0, 7);
  c.stroke();
  c.lineWidth = 0.7;
  c.stroke(shape("M0-4C-1-8-4-10-6-10M0-4C1-8 4-10 6-10"));
}

/** Little hearts that fly up from an open mouth. */
function kisses(c: Ctx, f: Face, t: number) {
  if (f.open < 0.15) return;
  const colors = [PINK, ROSE, LILAC];
  for (let i = 0; i < 6; i++) {
    const way = (t * 0.55 + i / 6) % 1;
    const p = from(f, f.mouth, Math.sin(i * 2.4 + way * 4) * (10 + way * 26), -6 - way * 78);
    c.globalAlpha = Math.min(1, f.open * 1.6) * Math.sin(way * Math.PI);
    heart(c, p.x, p.y, (f.size / 100) * (5 + (i % 3) * 2), colors[i % 3], Math.sin(i + t) * 0.3);
  }
  c.globalAlpha = 1;
}

function warmCheeks(c: Ctx, f: Face, color: string, strong: number) {
  f.cheeks.forEach((cheek, i) =>
    at(c, f, cheek, () => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 17);
      g.addColorStop(0, color);
      g.addColorStop(1, color + "00");
      c.globalAlpha = strong;
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 17, 0, 7);
      c.fill();
      c.globalAlpha = 1;
    }, 0, 1 - Math.max(0, (i ? 1 : -1) * f.turn) * 0.6, 0.7)
  );
}

const DRAW: Record<Exclude<Wear, "none">, (c: Ctx, f: Face, t: number) => void> = {
  kitten(c, f, t) {
    const twitch = Math.max(0, Math.sin(t * 1.3)) ** 24 * 0.12;
    ears(c, f, 34, -9, 0.3 + twitch, () => {
      const [fur, line] = [rising(c, "#FFF1E2", 8, -8), rising(c, "#A8683A", 6, -10)];
      fill(c, "M-19 8C-22-14-15-36-3-46 1-49 5-47 8-42 18-28 22-10 20 8Z", fur, line, 1.5);
      fill(c, "M-10 6C-12-10-7-26-1-34 1-36 3-35 5-32 11-22 13-8 12 6Z", rising(c, "#F2A3BA", 6, -12));
      c.strokeStyle = rising(c, "#FFF1E2", 8, -4);
      c.lineWidth = 2.2;
      c.lineCap = "round";
      c.stroke(shape("M-9 7C-8-4-5-12-2-17M-3 8C-2-2 0-8 1-12M10 7C10-2 8-8 6-14"));
    });
    warmCheeks(c, f, "#F28BA8", 0.42);
    whiskers(c, f, "#FFFFFFE8");
    nose(c, f, "#F2A3BA", "#B85A78");
  },
  bunny(c, f, t) {
    const sway = Math.sin(t * 1.1) * 0.03;
    ears(c, f, 21, -12, 0.14 + sway, (side) => {
      const line = rising(c, "#D898AE", 4, -14);
      if (side > 0) {
        // One of them hangs over.
        fill(c, "M-12 6C-15-20-14-44-6-60 0-70 14-70 24-58 34-46 40-34 36-28 30-24 22-34 14-44 12-28 14-8 12 6Z", rising(c, "#FFFDFD", 6, -10), line, 1.4);
        fill(c, "M-6 4C-8-18-7-38-2-52 0-56 5-56 6-50 5-32 7-12 6 4Z", rising(c, "#F9C4D3", 6, -14));
        c.strokeStyle = "#D898AE";
        c.lineWidth = 1.2;
        c.stroke(shape("M14-44C12-52 8-56 4-57"));
      } else {
        fill(c, "M-12 6C-17-26-14-66-4-82-1-86 3-86 6-81 15-64 16-24 12 6Z", rising(c, "#FFFDFD", 6, -10), line, 1.4);
        fill(c, "M-6 4C-9-22-7-54-1-68 1-71 2-71 4-67 9-52 9-20 6 4Z", rising(c, "#F9C4D3", 6, -14));
      }
    });
    warmCheeks(c, f, "#F28BA8", 0.5);
    nose(c, f, "#F5A9BE", "#C26C88", 0.86);
  },
  bear(c, f) {
    ears(c, f, 38, -9, 0.32, () => {
      fill(c, "M-18 8C-24-12-15-29 1-29S25-12 18 8Z", rising(c, "#B98256", 8, -5), rising(c, "#7A4F2E", 6, -8), 1.6);
      fill(c, "M-9 7C-13-6-8-18 1-18S15-6 10 7Z", rising(c, "#F0C9A4", 7, -5));
    });
    warmCheeks(c, f, "#EE9A7C", 0.4);
    nose(c, f, "#6A4025", "#4A2A16", 1.12);
  },
  flowers(c, f, t) {
    // Along the hair, a little above it, so it bends with the head.
    const line = f.forehead.map((p, i) => from(f, p, 0, -9 - (Math.abs(i - 7) / 7) ** 2 * 7));
    const kinds = [3, 2, 0, 3, 1, 0, 2, 1, 3, 0, 1, 2, 0, 3, 2];
    line.forEach((p, i) => {
      const near = i ? apart(p, line[i - 1]) : apart(p, line[1]);
      if (i) {
        c.strokeStyle = "#7FAE7E";
        c.lineWidth = f.size * 0.018;
        c.beginPath();
        c.moveTo(line[i - 1].x, line[i - 1].y);
        c.lineTo(p.x, p.y);
        c.stroke();
      }
      const k = Math.min(1, near / (f.size * 0.09));
      for (const s of [-1, 1])
        at(c, f, p, () => fill(c, "M0 0C5-4 12-4 16 0 12 4 5 4 0 0Z", LEAF, "#6D9A6C", 0.6), (i - 7) * 0.12 + s * 1.05 - Math.PI / 2, k);
    });
    line.forEach((p, i) => {
      const middle = 1 - Math.abs(i - 7) / 7;
      at(c, f, p, () => flower(c, kinds[i], 7.5 + middle * 4 + (i % 3 === 1 ? 2.4 : 0), i * 1.7 + Math.sin(t * 0.8 + i) * 0.06), (i - 7) * 0.12);
    });
  },
  stars(c, f, t) {
    const k = f.size / 100;
    const colors = ["#FFE9B8", "#FFFFFF", "#F9CBD9", "#D9D5FF"];
    f.dust.forEach((side, s) =>
      side.forEach((p, i) => {
        const shine = 0.65 + 0.35 * Math.sin(t * 2.6 + i * 1.9 + s);
        c.globalAlpha = 0.55 + 0.45 * shine;
        star(c, p.x, p.y, k * (2.6 + ((i * 7 + s * 3) % 4) * 1.15) * (0.75 + 0.25 * shine), colors[(i + s) % 4], i);
        const q = from(f, p, (s ? 1 : -1) * (3 + (i % 3) * 2), 5 - (i % 4) * 3);
        c.fillStyle = colors[(i + 1) % 4];
        c.beginPath();
        c.arc(q.x, q.y, k * (0.7 + (i % 3) * 0.3), 0, 7);
        c.fill();
      })
    );
    f.lids.forEach((lid, s) =>
      lid.forEach((p, i) => {
        const q = from(f, p, 0, -4.5);
        c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 3 + i * 2 + s);
        star(c, q.x, q.y, k * 2.1, "#FFF3D2", i);
      })
    );
    c.globalAlpha = 1;
    at(c, f, f.middle, () => {
      const g = c.createLinearGradient(-8, -8, 8, 8);
      g.addColorStop(0, "#FFF0C6");
      g.addColorStop(1, "#F2B04A");
      c.translate(f.turn * 3, -3);
      fill(c, "M3-9C-6-10-12-4-11 3-10 9-3 12 4 9-2 8-5 4-5 0-5-4-2-8 3-9Z", g, "#C98A2A", 0.8);
      star(c, 5, 0, 3.6, "#FFF3D2", t * 0.4);
    });
  },
  glasses(c, f) {
    const wide = f.eyes.map((e) => apart(e, f.bridge)) as [number, number];
    const usual = f.size * 0.23;
    f.temples.forEach((p, i) => {
      const e = from(f, f.eyes[i], (i ? 1 : -1) * 15 * Math.min(1, wide[i] / usual), -4);
      c.strokeStyle = ROSE;
      c.lineWidth = f.size * 0.03;
      c.beginPath();
      c.moveTo(e.x, e.y);
      c.lineTo(p.x, p.y);
      c.stroke();
    });
    const [a, b] = [from(f, f.eyes[0], 13 * Math.min(1, wide[0] / usual), -2), from(f, f.eyes[1], -13 * Math.min(1, wide[1] / usual), -2)];
    const up = from(f, between(a, b), 0, -6);
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.quadraticCurveTo(up.x, up.y, b.x, b.y);
    c.stroke();
    f.eyes.forEach((e, i) =>
      at(c, f, from(f, e, 0, 1), () => {
        c.scale(1.72, 1.72);
        c.lineJoin = "round";
        const g = c.createLinearGradient(0, -11, 0, 9);
        g.addColorStop(0, "#D4537E9C");
        g.addColorStop(1, "#F9A8C46A");
        fill(c, HEART, g, "#fff", 3);
        fill(c, HEART, "#0000", ROSE, 1.9);
        c.strokeStyle = "#ffffffd0";
        c.lineWidth = 1.1;
        c.lineCap = "round";
        c.stroke(shape("M-7.500-4C-7.500-6-6.500-7-5-7.500"));
      }, 0, Math.min(1.05, Math.max(0.35, wide[i] / usual)))
    );
  },
  blush(c, f, t) {
    warmCheeks(c, f, "#F0688F", 0.72);
    f.cheeks.forEach((cheek, i) => {
      const away = Math.max(0, (i ? 1 : -1) * f.turn);
      at(c, f, cheek, () => {
        c.lineCap = "round";
        c.strokeStyle = "#E0527EB0";
        c.lineWidth = 1.3;
        for (const x of [-6, 0, 6]) {
          c.beginPath();
          c.moveTo(x + 1.6, -3);
          c.lineTo(x - 1.6, 3);
          c.stroke();
        }
      }, 0, 1 - away * 0.6);
    });
    const p = from(f, f.temples[1], 12, -20 + Math.sin(t * 2) * 1.5);
    at(c, f, p, () => (heart(c, 0, 0, 9, ROSE, 0.25), heart(c, 13, -13, 6, PINK, -0.1), heart(c, 5, -24, 4.200, LILAC, 0.2)));
    kisses(c, f, t);
  },
  halo(c, f, t) {
    at(c, f, onHead(f, 0, -46 + Math.sin(t * 1.6) * 1.6), () => {
      const ring = (wide: number, color: string) => {
        c.strokeStyle = color;
        c.lineWidth = wide;
        c.beginPath();
        c.ellipse(0, 0, 35, 9, 0, 0, 7);
        c.stroke();
      };
      ring(13, "#FFE7A62E");
      ring(8, "#FFE09470");
      ring(4.2, "#FFD983");
      ring(1.5, "#FFF9E6");
    }, f.turn * -0.12);
    warmCheeks(c, f, "#F7A6B8", 0.4);
    [[-52, -34, 5], [54, -26, 6], [-40, -62, 3.500], [44, -58, 4]].forEach(([x, y, r], i) => {
      const p = onHead(f, x, y);
      c.globalAlpha = 0.55 + 0.45 * Math.sin(t * 2.2 + i * 1.7);
      star(c, p.x, p.y, (f.size / 100) * r, i % 2 ? "#FFFFFF" : "#FFE7A6");
    });
    c.globalAlpha = 1;
  },
  crown(c, f, t) {
    at(c, f, onHead(f, 0, -12), () => {
      const g = c.createLinearGradient(-32, -34, 30, 4);
      g.addColorStop(0, "#FFE9AE");
      g.addColorStop(0.5, "#F6BE55");
      g.addColorStop(1, "#E79A2C");
      c.lineJoin = "round";
      fill(c, "M-33 0C-36-12-39-22-42-30-34-26-27-21-22-14-20-24-15-33-11-39-7-31-3-24 0-17 3-24 7-31 11-39 15-33 20-24 22-14 27-21 34-26 42-30 39-22 36-12 33 0 12 6-12 6-33 0Z", g, "#B87517", 1.5);
      c.strokeStyle = "#FFF3D0";
      c.lineWidth = 1.7;
      c.stroke(shape("M-31.500-4.500C-12 1.500 12 1.500 31.500-4.500"));
      [[-42, -31, PINK], [-11, -40.5, LILAC], [11, -40.5, LILAC], [42, -31, PINK]].forEach(([x, y, color]) => {
        c.fillStyle = color as string;
        c.strokeStyle = "#fff";
        c.lineWidth = 0.9;
        c.beginPath();
        c.arc(x as number, y as number, 3.3, 0, 7);
        c.fill();
        c.stroke();
      });
      heart(c, 0, -8, 5.200, ROSE);
      heart(c, -19, -7.500, 3.200, "#fff");
      heart(c, 19, -7.500, 3.200, "#fff");
      c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2.4);
      star(c, -28, -20, 5, "#fff");
    }, f.turn * 0.08, 1 - Math.abs(f.turn) * 0.12);
  },
  butterflies(c, f, t) {
    const flap = (i: number) => 0.76 + 0.24 * Math.sin(t * 5.5 + i * 2) * (Math.sin(t * 0.7 + i) > -0.2 ? 1 : 0.15);
    const drift = (i: number) => Math.sin(t * 1.2 + i * 2) * 2;
    at(c, f, onHead(f, -34, -4), () => (c.scale(1.25, 1.25), butterfly(c, LILAC, "#D9D5FF", flap(0))), -0.45);
    at(c, f, onHead(f, 26, -16 + drift(1)), () => butterfly(c, PINK, "#F9CBD9", flap(1)), 0.4);
    at(c, f, from(f, f.cheeks[1], 8, 3), () => (c.scale(0.62, 0.62), butterfly(c, GOLD, "#FFE9B8", flap(2))), 0.55, 1 - Math.max(0, f.turn) * 0.5);
    at(c, f, onHead(f, 58, -30 + drift(3)), () => (c.scale(0.72, 0.72), butterfly(c, "#F9CBD9", PALE, flap(3))), 0.8);
  },
};

export function putOn(c: Ctx, wear: Wear, faces: readonly Face[], t: number) {
  if (wear === "none") return;
  for (const f of faces) {
    c.save();
    DRAW[wear](c, f, t);
    c.restore();
  }
}
