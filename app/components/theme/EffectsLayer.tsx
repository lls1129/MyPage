"use client";

// Decorative ambient layer: petals / snow / fireflies / hearts drifting
// over the page. Chosen in the style picker (html[data-effect]). A single
// fixed canvas that never takes pointer input; it pauses while the tab is
// hidden and stays off for visitors who prefer reduced motion.

import { useEffect, useRef, useState } from "react";
import { seasonalEffect, type EffectId } from "@/lib/theme";

type Drawn = Exclude<EffectId, "none" | "seasonal">;

type P = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vr: number;
  phase: number;
  hue: number;
};

const COUNT: Record<Drawn, number> = {
  petals: 26,
  leaves: 20,
  snow: 60,
  fireflies: 22,
  hearts: 16,
};

function readEffect(): Drawn | "none" {
  const v = document.documentElement.dataset.effect;
  if (v === "seasonal") return seasonalEffect(new Date().getMonth());
  return v === "petals" || v === "snow" || v === "leaves" || v === "fireflies" || v === "hearts" ? v : "none";
}

function cssColor(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

export function EffectsLayer() {
  const [effect, setEffect] = useState<Drawn | "none">("none");
  // Colours come from the theme, so restart the scene when it changes.
  const [theme, setTheme] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Follow html[data-effect] (set by the server, changed by the picker).
  useEffect(() => {
    const update = () => {
      setEffect(readEffect());
      setTheme(document.documentElement.dataset.theme ?? "");
    };
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-effect", "data-theme"] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    if (effect === "none") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const pink1 = cssColor("--color-pink-100", "#F4C0D1");
    const pink2 = cssColor("--color-pink-200", "#ED93B1");
    const pink4 = cssColor("--color-pink-400", "#D4537E");
    const lav1 = cssColor("--color-lavender-100", "#CECBF6");
    const amber = cssColor("--color-amber-400", "#EF9F27");
    const LEAF = ["#D9822B", "#C4572A", "#E0A93B", "#A8452A", "#B97A2E"];

    // Fewer particles on small screens.
    const n = Math.round(COUNT[effect] * Math.min(1, Math.max(0.45, w / 1200)));
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const spawn = (initial: boolean): P => {
      const p: P = {
        x: rand(0, w),
        y: initial ? rand(0, h) : -20,
        vx: rand(-0.15, 0.15),
        vy: rand(0.25, 0.7),
        r: rand(4, 8),
        rot: rand(0, Math.PI * 2),
        vr: rand(-0.02, 0.02),
        phase: rand(0, Math.PI * 2),
        hue: Math.random(),
      };
      if (effect === "snow") {
        p.r = rand(1.2, 3.4);
        p.vy = rand(0.3, 0.9) * (p.r / 2.4);
      } else if (effect === "fireflies") {
        p.y = rand(h * 0.25, h);
        p.r = rand(1.5, 2.8);
        p.vx = rand(-0.25, 0.25);
        p.vy = rand(-0.25, 0.25);
      } else if (effect === "leaves") {
        p.r = rand(6, 11);
        p.vy = rand(0.45, 0.95);
        p.vr = rand(-0.035, 0.035);
      } else if (effect === "hearts") {
        p.y = initial ? rand(0, h) : h + 20;
        p.vy = -rand(0.25, 0.55);
        p.r = rand(5, 10);
      }
      return p;
    };
    const ps: P[] = Array.from({ length: n }, () => spawn(true));

    const heart = (x: number, y: number, s: number) => {
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.3);
      ctx.bezierCurveTo(x, y, x - s * 0.5, y - s * 0.1, x - s * 0.5, y + s * 0.25);
      ctx.bezierCurveTo(x - s * 0.5, y + s * 0.55, x, y + s * 0.75, x, y + s);
      ctx.bezierCurveTo(x, y + s * 0.75, x + s * 0.5, y + s * 0.55, x + s * 0.5, y + s * 0.25);
      ctx.bezierCurveTo(x + s * 0.5, y - s * 0.1, x, y, x, y + s * 0.3);
      ctx.fill();
    };

    let raf = 0;
    const frame = () => {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.phase += 0.01;
        if (effect === "fireflies") {
          p.vx += rand(-0.02, 0.02);
          p.vy += rand(-0.02, 0.02);
          p.vx = Math.max(-0.4, Math.min(0.4, p.vx));
          p.vy = Math.max(-0.4, Math.min(0.4, p.vy));
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < -10) p.x = w + 10;
          if (p.x > w + 10) p.x = -10;
          if (p.y < -10) p.y = h + 10;
          if (p.y > h + 10) p.y = -10;
          const a = 0.35 + 0.65 * Math.max(0, Math.sin(p.phase * 2.2 + i));
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 6);
          g.addColorStop(0, amber);
          g.addColorStop(1, "transparent");
          ctx.globalAlpha = a * 0.55;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = a;
          ctx.fillStyle = "#FFF6D8";
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 0.7, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        p.x += p.vx + Math.sin(p.phase + i) * (effect === "snow" ? 0.25 : 0.5);
        p.y += p.vy;
        p.rot += p.vr;
        const out = effect === "hearts" ? p.y < -30 : p.y > h + 30;
        if (out || p.x < -40 || p.x > w + 40) {
          ps[i] = spawn(false);
          continue;
        }
        if (effect === "petals") {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, 0.55 + 0.35 * Math.sin(p.phase * 3 + i)); // tumbling
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = p.hue < 0.5 ? pink1 : pink2;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r, p.r * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = pink4;
          ctx.beginPath();
          ctx.ellipse(-p.r * 0.35, 0, p.r * 0.35, p.r * 0.18, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (effect === "leaves") {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(0.6 + 0.4 * Math.abs(Math.sin(p.phase * 2 + i)), 1); // flutter
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = LEAF[Math.floor(p.hue * LEAF.length)];
          ctx.beginPath();
          ctx.moveTo(0, -p.r);
          ctx.quadraticCurveTo(p.r * 0.75, -p.r * 0.2, 0, p.r);
          ctx.quadraticCurveTo(-p.r * 0.75, -p.r * 0.2, 0, -p.r);
          ctx.fill();
          ctx.globalAlpha = 0.45;
          ctx.strokeStyle = "#6B3A1A";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(0, -p.r * 0.85);
          ctx.lineTo(0, p.r * 1.15);
          ctx.stroke();
          ctx.restore();
        } else if (effect === "snow") {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = "#FFFFFF";
          ctx.strokeStyle = lav1;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          const fade = Math.min(1, Math.max(0, p.y / (h * 0.5)));
          ctx.globalAlpha = 0.25 + 0.5 * fade;
          ctx.fillStyle = p.hue < 0.5 ? pink2 : pink4;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.sin(p.phase + i) * 0.3);
          heart(0, -p.r / 2, p.r);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    document.addEventListener("visibilitychange", onVis);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      ctx.clearRect(0, 0, w, h);
    };
  }, [effect, theme]);

  if (effect === "none") return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-testid="effects-layer"
      className="pointer-events-none fixed inset-0 z-[60] w-screen h-screen"
    />
  );
}
