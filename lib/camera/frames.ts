// What goes around a picture, with a few words of one's own.

import type { FrameId } from "./looks";
import { heart, star } from "./wears";

type Ctx = CanvasRenderingContext2D;

/** The whole card, and where in it the picture is. */
export type Card = { w: number; h: number; x: number; y: number; pw: number; ph: number; u: number };

export function cardFor(frame: FrameId, pw: number, ph: number): Card {
  const u = Math.min(pw, ph) / 100;
  const pad = (left: number, top: number, bottom = top): Card => ({ w: Math.round(pw + left * 2 * u), h: Math.round(ph + (top + bottom) * u), x: Math.round(left * u), y: Math.round(top * u), pw, ph, u });
  switch (frame) {
    case "instant":
      return pad(6, 6, 22);
    case "postcard":
      return pad(5, 5);
    case "film":
      return pw >= ph ? pad(0, 13) : pad(13, 0);
    case "ribbon":
      return pad(7, 9, 9);
    default:
      return pad(0, 0);
  }
}

/** The script font of the site. Its real name is made up when it's built. */
function script(): string {
  return (typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--font-caveat").trim()) || "cursive";
}

/** As large as it fits. */
function write(c: Ctx, text: string, x: number, y: number, size: number, room: number, color: string, outline?: string) {
  const family = script();
  c.font = `600 ${size}px ${family}`;
  const wide = c.measureText(text).width;
  if (wide > room) c.font = `600 ${(size * room) / wide}px ${family}`;
  if (outline) {
    c.lineJoin = "round";
    c.lineWidth = size * 0.2;
    c.strokeStyle = outline;
    c.strokeText(text, x, y);
  }
  c.fillStyle = color;
  c.fillText(text, x, y);
}

const today = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }).toLowerCase();

function around(c: Ctx, k: Card, color: string | CanvasGradient) {
  c.fillStyle = color;
  c.beginPath();
  c.rect(0, 0, k.w, k.h);
  c.rect(k.x, k.y, k.pw, k.ph);
  c.fill("evenodd");
}

/** On top of the picture, which is there already. */
export function drawFrame(c: Ctx, frame: FrameId, k: Card, words: string, day: Date) {
  const { u, w, h, x, y, pw, ph } = k;
  const said = words.trim();
  c.save();
  if (frame === "instant") {
    around(c, k, "#FFFDFA");
    c.strokeStyle = "#4B152814";
    c.lineWidth = Math.max(1, u * 0.25);
    c.strokeRect(x, y, pw, ph);
    c.textAlign = "center";
    c.textBaseline = "middle";
    write(c, said || today(day), w / 2, y + ph + u * 11.5, u * 11, pw * 0.94, "#72243E");
  }
  if (frame === "postcard") {
    around(c, k, "#FFF7EA");
    c.strokeStyle = "#ED93B1";
    c.lineWidth = u * 0.5;
    c.strokeRect(x - u * 1.6, y - u * 1.6, pw + u * 3.2, ph + u * 3.2);
    // A stamp.
    const [sw, sh] = [u * 15, u * 18];
    c.save();
    c.translate(x + pw - sw - u * 4, y + u * 4);
    c.rotate(0.05);
    c.fillStyle = "#FFFDFA";
    c.beginPath();
    c.rect(0, 0, sw, sh);
    for (let i = 0; i <= 7; i++) for (const [cx, cy] of [[(i * sw) / 7, 0], [(i * sw) / 7, sh]]) c.moveTo(cx + u * 0.75, cy), c.arc(cx, cy, u * 0.75, 0, 7);
    for (let i = 0; i <= 8; i++) for (const [cx, cy] of [[0, (i * sh) / 8], [sw, (i * sh) / 8]]) c.moveTo(cx + u * 0.75, cy), c.arc(cx, cy, u * 0.75, 0, 7);
    c.fill();
    c.fillStyle = "#CECBF6";
    c.fillRect(u * 1.6, u * 1.6, sw - u * 3.2, sh - u * 3.2);
    c.fillStyle = "#FAC775";
    c.beginPath();
    c.arc(sw * 0.66, sh * 0.32, u * 2, 0, 7);
    c.fill();
    c.fillStyle = "#ED93B1";
    c.beginPath();
    c.moveTo(u * 1.6, sh - u * 1.6);
    c.lineTo(sw * 0.38, sh * 0.46);
    c.lineTo(sw * 0.6, sh * 0.7);
    c.lineTo(sw * 0.74, sh * 0.56);
    c.lineTo(sw - u * 1.6, sh * 0.8);
    c.lineTo(sw - u * 1.6, sh - u * 1.6);
    c.fill();
    c.restore();
    // And its postmark.
    c.save();
    c.translate(x + pw - sw - u * 7, y + u * 17);
    c.rotate(-0.2);
    // (Light below and dark on top, so that it shows on any photo.)
    for (const [color, wide] of [["#FFFDFA9C", 1.25], ["#4B1528", 0.42]] as const) {
      c.strokeStyle = color;
      c.lineWidth = u * wide;
      for (const r of [7.4, 5.2]) {
        c.beginPath();
        c.arc(0, 0, r * u, 0, 7);
        c.stroke();
      }
      for (let i = -1; i <= 1; i++) {
        c.beginPath();
        c.moveTo(u * 7.6, i * u * 2.3);
        c.bezierCurveTo(u * 11, i * u * 2.3 - u * 1.6, u * 14, i * u * 2.3 + u * 1.6, u * 18, i * u * 2.3);
        c.stroke();
      }
    }
    c.fillStyle = "#FFFDFA9C";
    c.beginPath();
    c.arc(0, 0, 4.9 * u, 0, 7);
    c.fill();
    c.fillStyle = "#4B1528";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `700 ${u * 2.5}px ui-sans-serif, system-ui, sans-serif`;
    c.fillText(day.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase(), 0, -u * 1.3);
    c.fillText(String(day.getFullYear()), 0, u * 1.7);
    c.restore();
    c.textAlign = "left";
    c.textBaseline = "alphabetic";
    write(c, "greetings from", x + u * 6, y + ph - u * 18, u * 7.5, pw * 0.8, "#FFFDFA", "#72243E");
    write(c, said || "a lovely place", x + u * 6, y + ph - u * 6.5, u * 14.5, pw * 0.88, "#FFFDFA", "#D4537E");
  }
  if (frame === "film") {
    around(c, k, "#1F1A2B");
    const lying = pw >= ph;
    const long = lying ? w : h;
    const many = Math.round(long / (u * 9));
    const step = long / many;
    c.fillStyle = "#FBEAF0";
    for (let i = 0; i < many; i++)
      for (const side of [0, 1]) {
        const along = (i + 0.5) * step;
        const across = side ? (lying ? h : w) - u * 5 : u * 5;
        const [cx, cy, a, b] = lying ? [along, across, u * 4.6, u * 3.6] : [across, along, u * 3.6, u * 4.6];
        c.beginPath();
        c.roundRect(cx - a / 2, cy - b / 2, a, b, u);
        c.fill();
      }
    c.textBaseline = "alphabetic";
    c.textAlign = "right";
    write(c, said || today(day), x + pw - u * 4, y + ph - u * 5, u * 8, pw * 0.86, "#FFD98F", "#1F1A2BB0");
  }
  if (frame === "ribbon") {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#FBEAF0");
    g.addColorStop(1, "#EEEDFE");
    // (With round corners.)
    c.fillStyle = g;
    c.beginPath();
    c.rect(0, 0, w, h);
    c.roundRect(x, y, pw, ph, u * 6);
    c.fill("evenodd");
    c.strokeStyle = "#ED93B1";
    c.lineWidth = u * 0.7;
    c.setLineDash([0.01, u * 2.6]);
    c.lineCap = "round";
    c.beginPath();
    c.roundRect(x - u * 2.6, y - u * 2.6, pw + u * 5.2, ph + u * 5.2, u * 8);
    c.stroke();
    c.setLineDash([]);
    // The bow.
    c.save();
    c.translate(w / 2, y - u * 1.4);
    c.scale(u * 0.62, u * 0.62);
    c.strokeStyle = "#D4537E";
    c.lineWidth = 0.9;
    c.lineJoin = "round";
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      c.fillStyle = "#ED93B1";
      c.beginPath();
      c.moveTo(2, 1);
      c.bezierCurveTo(8, 8, 12, 15, 11, 21);
      c.lineTo(17, 17);
      c.bezierCurveTo(16, 10, 9, 3, 2, 0);
      c.fill();
      c.stroke();
      c.fillStyle = "#F4C0D1";
      c.beginPath();
      c.moveTo(1, 0);
      c.bezierCurveTo(8, -13, 22, -13, 22, -3);
      c.bezierCurveTo(22, 8, 9, 7, 1, 0);
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(3, -0.5);
      c.quadraticCurveTo(10, -4, 16, -4);
      c.stroke();
      c.restore();
    }
    c.fillStyle = "#ED93B1";
    c.beginPath();
    c.roundRect(-3.6, -3.8, 7.2, 7.8, 3);
    c.fill();
    c.stroke();
    c.restore();
    for (const [cx, cy, kind] of [[3.2, 3.6, 0], [-3.2, 3.6, 1], [3.2, -3.6, 1], [-3.2, -3.6, 0]]) {
      const [px, py] = [cx > 0 ? cx * u : w + cx * u, cy > 0 ? cy * u : h + cy * u];
      if (kind) star(c, px, py, u * 2, "#EF9F27");
      else heart(c, px, py, u * 1.7, "#D4537E");
    }
    if (said) {
      c.font = `600 ${u * 9}px ${script()}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const wide = Math.min(pw * 0.86, c.measureText(said).width + u * 10);
      c.fillStyle = "#FFFDFAF0";
      c.beginPath();
      c.roundRect(w / 2 - wide / 2, y + ph - u * 17, wide, u * 12.5, u * 6.2);
      c.fill();
      write(c, said, w / 2, y + ph - u * 10.6, u * 9, wide - u * 7, "#993556");
    }
  }
  c.restore();
}
