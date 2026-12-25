"use client";

// The editor's canvas. Draws with the same renderer as the finished
// picture (lib/compose/render.ts) and maps every pointer event through
// the inverse of the SAME matrices — so the thing you drag is exactly
// the thing that gets saved. No CSS transforms, no measured boxes.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  newOverlayId,
  OVERLAY_LIMIT,
  type CoverOverlay,
  type OverlayColor,
  type StrokeSegment,
} from "../cover-overlays";
import {
  apply,
  applyVec,
  hitTest,
  inv,
  mul,
  overlayCenter,
  overlayMatrix,
  overlayQuad,
  outputDeltaToFrame,
  outputToCanonical,
  outputToFrame,
  rotationToward,
  type Fonts,
  type Layout,
  type Rect,
} from "@/lib/compose/geometry";
import { renderBase, renderToCanvas } from "@/lib/compose/render";
import { measureText } from "@/lib/compose/load";
import type { CropRect, RenderSpec } from "@/lib/compose/spec";

export type Tool = "select" | "draw" | "erase" | "crop";

type Gesture =
  | { kind: "move"; id: string; start: { x: number; y: number }; orig: CoverOverlay }
  | { kind: "rotate"; id: string }
  | { kind: "scale"; id: string; startDist: number; startScale: number }
  | { kind: "draw"; id: string }
  | { kind: "crop-move"; start: { x: number; y: number }; orig: Rect }
  /** `off`: from where it was grabbed to the corner itself. */
  | { kind: "crop-corner"; anchor: { x: number; y: number }; off: { x: number; y: number } };

const HANDLE_R = 9; // css px
const ROTATE_OFFSET = 26; // css px above the selection box
const MIN_SCALE = 0.1;
const MAX_SCALE = 5;

export function ComposerStage({
  img,
  spec,
  fonts,
  tool,
  selectedId,
  onSelect,
  onOverlays,
  onCrop,
  onGestureStart,
  onGestureEnd,
  brush,
  squareCrop,
  maxHeight = 560,
}: {
  img: HTMLImageElement;
  spec: RenderSpec;
  fonts: Fonts;
  tool: Tool;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Live update (every pointer move). */
  onOverlays: (next: CoverOverlay[]) => void;
  /** Live crop update, in source fractions. */
  onCrop: (c: CropRect) => void;
  /** Snapshot point for undo — called once when a gesture begins. */
  onGestureStart: () => void;
  /** Gesture finished (commit point). */
  onGestureEnd: () => void;
  brush: { color: OverlayColor; width: number };
  /** Album covers: crop window stays square. */
  squareCrop?: boolean;
  maxHeight?: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);
  const baseKeyRef = useRef<string>("");
  const layoutRef = useRef<Layout | null>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const drawSessionRef = useRef<string | null>(null);
  const [cssW, setCssW] = useState(0);

  // Latest props for event handlers (pointer events fire between renders).
  const live = useRef({ spec, selectedId, tool, brush });
  live.current = { spec, selectedId, tool, brush };

  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const rot = spec.rotation % 180 !== 0;
  const aspect = rot ? H / W : W / H; // displayed (full view) w/h

  // Fit the stage: full container width, but never taller than maxHeight.
  // (Measured before the first picture is shown, or it starts too small.)
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => setCssW(Math.max(120, Math.min(el.clientWidth, Math.round(maxHeight * aspect))));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect, maxHeight]);

  // A new drawing session starts whenever the draw tool is (re)entered.
  useEffect(() => {
    if (tool !== "draw") drawSessionRef.current = null;
  }, [tool]);

  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const outW = Math.round(cssW * dpr);

  // Selection / crop chrome, drawn in output px.
  const decorate = useMemo(() => {
    return (ctx: CanvasRenderingContext2D, L: Layout) => {
      const s = live.current;
      if (s.tool === "crop") {
        drawCropHandles(ctx, L, dpr);
        return;
      }
      if (s.tool !== "select" || !s.selectedId) return;
      const o = s.spec.overlays.find((x) => x.id === s.selectedId);
      if (!o) return;
      const q = overlayQuad(L, o, fonts, measureText, 4 * dpr);
      ctx.beginPath();
      q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.lineWidth = 1.5 * dpr;
      ctx.setLineDash([5 * dpr, 3 * dpr]);
      ctx.strokeStyle = "#D4537E";
      ctx.stroke();
      ctx.setLineDash([]);
      const h = handles(L, o, fonts, dpr);
      ctx.beginPath();
      ctx.moveTo(h.topMid.x, h.topMid.y);
      ctx.lineTo(h.rotate.x, h.rotate.y);
      ctx.lineWidth = 1 * dpr;
      ctx.stroke();
      dot(ctx, h.rotate, HANDLE_R * dpr, "#ffffff", "#D4537E", dpr);
      dot(ctx, h.scale, HANDLE_R * dpr * 0.85, "#D4537E", "#ffffff", dpr);
    };
  }, [fonts, dpr]);

  // Redraw whenever anything visible changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || outW <= 0) return;
    const mode = { kind: "full" as const, width: outW };
    // The photo + filter layer only changes with orientation / filter /
    // size; cache it so drags don't re-run the filter every frame.
    const baseKey = [img.src, outW, spec.rotation, spec.flipped, spec.filter].join("|");
    if (baseKeyRef.current !== baseKey) {
      if (!baseRef.current) baseRef.current = document.createElement("canvas");
      renderBase(baseRef.current, img, spec, mode);
      baseKeyRef.current = baseKey;
    }
    const L = renderToCanvas(canvas, img, spec, {
      mode,
      fonts,
      base: baseRef.current,
      showCropWindow: true,
      clipOverlays: false,
      decorate,
    });
    layoutRef.current = L;
    if (process.env.NODE_ENV !== "production") {
      // Dev-only: handle positions as fractions of the canvas box, for
      // real-input tests (they add the canvas's current client rect).
      const toCss = (p: { x: number; y: number }) => ({ x: p.x / L.outW, y: p.y / L.outH });
      const o = spec.overlays.find((x) => x.id === selectedId);
      (window as unknown as { __stage?: unknown }).__stage = {
        handles: o ? { rotate: toCss(handles(L, o, fonts, dpr).rotate), scale: toCss(handles(L, o, fonts, dpr).scale), center: toCss(centerOut(L, o)) } : null,
        crop: cropCornersOut(L).map(toCss),
      };
    }
  }, [img, spec, fonts, outW, decorate, tool, selectedId, dpr]);

  // ---- pointer helpers -------------------------------------------------

  function toOutput(e: React.PointerEvent): { x: number; y: number } {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
    };
  }

  // Pointer events can outrun React renders, so every update builds on
  // (and immediately records) the latest overlays, not the last render.
  function emit(next: CoverOverlay[]) {
    live.current = { ...live.current, spec: { ...live.current.spec, overlays: next } };
    onOverlays(next);
  }

  function updateOverlay(id: string, fn: (o: CoverOverlay) => CoverOverlay) {
    emit(live.current.spec.overlays.map((o) => (o.id === id ? fn(o) : o)));
  }

  // ---- pointer down ----------------------------------------------------

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const L = layoutRef.current;
    if (!L || e.button > 0) return;
    const p = toOutput(e);
    const { spec: s, tool: t } = live.current;
    const startCapture = () => e.currentTarget.setPointerCapture(e.pointerId);

    if (t === "crop") {
      const corners = cropCornersOut(L);
      const away = corners.map((c) => Math.min(...[c, gripOf(c, L, dpr)].map((q) => Math.hypot(q.x - p.x, q.y - p.y))));
      const near = away.indexOf(Math.min(...away));
      // A finger is wider than the mouse. (In a small window there must be room to move it, too.)
      const small = Math.min(dist(corners[0], corners[1]), dist(corners[1], corners[2])) / 3;
      const reach = Math.max(10 * dpr, Math.min((e.pointerType === "touch" ? 26 : 18) * dpr, small));
      if (away[near] < reach) {
        const c = corners[near];
        gestureRef.current = { kind: "crop-corner", anchor: cropCornersCanon(L)[(near + 2) % 4], off: { x: c.x - p.x, y: c.y - p.y } };
      } else if (pointInQuad(p, corners)) {
        gestureRef.current = { kind: "crop-move", start: outputToCanonical(L, p.x, p.y), orig: { ...L.crop } };
      } else return;
      onGestureStart();
      startCapture();
      return;
    }

    if (t === "draw") {
      const f = outputToFrame(L, p.x, p.y);
      const pt: [number, number] = [clamp01(f.x), clamp01(f.y)];
      const seg: StrokeSegment = { points: [pt], color: live.current.brush.color, width: live.current.brush.width };
      const session = drawSessionRef.current
        ? s.overlays.find((o) => o.id === drawSessionRef.current && o.type === "stroke")
        : null;
      onGestureStart();
      if (session && session.type === "stroke") {
        emit(s.overlays.map((o) => (o.id === session.id && o.type === "stroke" ? { ...o, segments: [...o.segments, seg] } : o)));
        gestureRef.current = { kind: "draw", id: session.id };
      } else {
        if (s.overlays.length >= OVERLAY_LIMIT) return;
        const id = newOverlayId();
        drawSessionRef.current = id;
        emit([...s.overlays, { id, type: "stroke", x: 0.5, y: 0.5, scale: 1, rotation: 0, segments: [seg] }]);
        gestureRef.current = { kind: "draw", id };
      }
      startCapture();
      return;
    }

    // select / erase: handles of the current selection win first.
    if (t === "select" && live.current.selectedId) {
      const o = s.overlays.find((x) => x.id === live.current.selectedId);
      if (o) {
        const h = handles(L, o, fonts, dpr);
        if (Math.hypot(h.rotate.x - p.x, h.rotate.y - p.y) < (HANDLE_R + 6) * dpr) {
          onGestureStart();
          gestureRef.current = { kind: "rotate", id: o.id };
          startCapture();
          return;
        }
        if (Math.hypot(h.scale.x - p.x, h.scale.y - p.y) < (HANDLE_R + 6) * dpr) {
          const c = centerOut(L, o);
          onGestureStart();
          gestureRef.current = {
            kind: "scale",
            id: o.id,
            startDist: Math.max(1, Math.hypot(p.x - c.x, p.y - c.y)),
            startScale: o.scale,
          };
          startCapture();
          return;
        }
      }
    }
    const hit = hitTest(L, s.overlays, p.x, p.y, fonts, measureText, 6 * dpr);
    if (t === "erase") {
      if (hit) {
        onGestureStart();
        emit(s.overlays.filter((o) => o.id !== hit.id));
        onGestureEnd();
      }
      return;
    }
    if (!hit) {
      onSelect(null);
      return;
    }
    onSelect(hit.id);
    onGestureStart();
    gestureRef.current = { kind: "move", id: hit.id, start: p, orig: hit };
    startCapture();
  }

  // ---- pointer move ----------------------------------------------------

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    const L = layoutRef.current;
    if (!g || !L) return;
    const p = toOutput(e);
    switch (g.kind) {
      case "move": {
        const d = outputDeltaToFrame(L, p.x - g.start.x, p.y - g.start.y);
        const o = g.orig;
        if (o.type === "stroke") {
          let minX = 1, minY = 1, maxX = 0, maxY = 0;
          for (const s of o.segments) for (const [x, y] of s.points) {
            minX = Math.min(minX, x); minY = Math.min(minY, y);
            maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
          }
          // Clamp the offset (not each point) so the doodle keeps its shape.
          const dx = Math.max(-minX, Math.min(1 - maxX, d.dx));
          const dy = Math.max(-minY, Math.min(1 - maxY, d.dy));
          updateOverlay(g.id, () => ({
            ...o,
            segments: o.segments.map((s) => ({ ...s, points: s.points.map(([x, y]) => [x + dx, y + dy] as [number, number]) })),
          }));
        } else {
          updateOverlay(g.id, () => ({ ...o, x: clamp01(o.x + d.dx), y: clamp01(o.y + d.dy) }) as CoverOverlay);
        }
        break;
      }
      case "rotate": {
        updateOverlay(g.id, (o) => ({ ...o, rotation: Math.round(rotationToward(L, o, p.x, p.y) * 10) / 10 }) as CoverOverlay);
        break;
      }
      case "scale": {
        const o = live.current.spec.overlays.find((x) => x.id === g.id);
        if (!o) break;
        const c = centerOut(L, o);
        const dist = Math.hypot(p.x - c.x, p.y - c.y);
        const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, (g.startScale * dist) / g.startDist));
        updateOverlay(g.id, (x) => ({ ...x, scale: Math.round(scale * 100) / 100 }) as CoverOverlay);
        break;
      }
      case "draw": {
        const f = outputToFrame(L, p.x, p.y);
        const pt: [number, number] = [clamp01(f.x), clamp01(f.y)];
        updateOverlay(g.id, (o) => {
          if (o.type !== "stroke") return o;
          const segs = o.segments.slice();
          const last = segs[segs.length - 1];
          const prev = last.points[last.points.length - 1];
          // ~0.4% of the frame between samples keeps paths light.
          if (prev && Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 0.004) return o;
          segs[segs.length - 1] = { ...last, points: [...last.points, pt] };
          return { ...o, segments: segs };
        });
        break;
      }
      case "crop-move": {
        const c = outputToCanonical(L, p.x, p.y);
        const r = g.orig;
        const x = Math.max(0, Math.min(L.W - r.w, r.x + (c.x - g.start.x)));
        const y = Math.max(0, Math.min(L.H - r.h, r.y + (c.y - g.start.y)));
        onCrop({ x: x / L.W, y: y / L.H, w: r.w / L.W, h: r.h / L.H });
        break;
      }
      case "crop-corner": {
        const c = outputToCanonical(L, p.x + g.off.x, p.y + g.off.y);
        const a = g.anchor;
        const min = 0.05 * Math.min(L.W, L.H);
        let cx = Math.max(0, Math.min(L.W, c.x));
        let cy = Math.max(0, Math.min(L.H, c.y));
        if (squareCrop) {
          const sx = Math.sign(cx - a.x) || 1;
          const sy = Math.sign(cy - a.y) || 1;
          const room = Math.min(sx > 0 ? L.W - a.x : a.x, sy > 0 ? L.H - a.y : a.y);
          const side = Math.max(min, Math.min(room, Math.max(Math.abs(cx - a.x), Math.abs(cy - a.y))));
          cx = a.x + sx * side;
          cy = a.y + sy * side;
        } else {
          if (Math.abs(cx - a.x) < min) cx = a.x + (cx >= a.x ? min : -min);
          if (Math.abs(cy - a.y) < min) cy = a.y + (cy >= a.y ? min : -min);
          cx = Math.max(0, Math.min(L.W, cx));
          cy = Math.max(0, Math.min(L.H, cy));
        }
        const x0 = Math.min(a.x, cx), y0 = Math.min(a.y, cy);
        onCrop({ x: x0 / L.W, y: y0 / L.H, w: Math.abs(cx - a.x) / L.W, h: Math.abs(cy - a.y) / L.H });
        break;
      }
    }
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g) return;
    gestureRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    if (g.kind === "draw") {
      // Drop a tap that never moved (no visible stroke).
      const o = live.current.spec.overlays.find((x) => x.id === g.id);
      if (o && o.type === "stroke") {
        const last = o.segments[o.segments.length - 1];
        if (last && last.points.length < 2) {
          const segs = o.segments.slice(0, -1);
          if (segs.length === 0) {
            emit(live.current.spec.overlays.filter((x) => x.id !== g.id));
            drawSessionRef.current = null;
          } else {
            emit(live.current.spec.overlays.map((x) => (x.id === g.id ? { ...o, segments: segs } : x)));
          }
        }
      }
    }
    onGestureEnd();
  }

  return (
    <div ref={wrapRef} className="w-full flex justify-center">
      {/* Pointer input is taken on a padded frame around the canvas, so
          crop corners and handles sitting on the very edge stay easy to
          grab (rounded canvas corners aren't hit-testable). */}
      <div
        className={
          "p-3 -m-3 select-none " +
          (tool === "draw" || tool === "crop" ? "cursor-crosshair" : tool === "erase" ? "cursor-pointer" : "cursor-default")
        }
        // The stage owns every touch inside it (drag / draw / crop); the
        // page scrolls from the panels around it.
        style={{ touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <canvas
          ref={canvasRef}
          data-testid="composer-stage"
          className="block rounded-md shadow-soft bg-pink-50"
          style={{ width: cssW || "100%", aspectRatio: String(aspect) }}
        />
      </div>
    </div>
  );
}

// ---- helpers --------------------------------------------------------------

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

function centerOut(L: Layout, o: CoverOverlay) {
  const c = overlayCenter(o, L.frame);
  return apply(L.M, c.x, c.y);
}

/** Rotate handle (above the top edge, along the overlay's own "up")
 *  and scale handle (bottom-right corner), in output px. */
function handles(L: Layout, o: CoverOverlay, fonts: Fonts, dpr: number) {
  const q = overlayQuad(L, o, fonts, measureText, 4 * dpr);
  const topMid = { x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 };
  const full = mul(L.M, overlayMatrix(o, L.frame));
  const up = applyVec(full, 0, -1);
  const n = Math.hypot(up.x, up.y) || 1;
  return {
    topMid,
    rotate: { x: topMid.x + (up.x / n) * ROTATE_OFFSET * dpr, y: topMid.y + (up.y / n) * ROTATE_OFFSET * dpr },
    scale: q[2],
  };
}

function dot(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, r: number, fill: string, stroke: string, dpr: number) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2 * dpr;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function cropCornersCanon(L: Layout) {
  const c = L.crop;
  return [
    { x: c.x, y: c.y },
    { x: c.x + c.w, y: c.y },
    { x: c.x + c.w, y: c.y + c.h },
    { x: c.x, y: c.y + c.h },
  ];
}

function cropCornersOut(L: Layout) {
  return cropCornersCanon(L).map((p) => apply(L.M, p.x, p.y));
}

function drawCropHandles(ctx: CanvasRenderingContext2D, L: Layout, dpr: number) {
  // The dim surround + dashed window come from the renderer; add grab
  // corners and a rule-of-thirds grid.
  const q = cropCornersOut(L);
  ctx.strokeStyle = "rgba(255,250,243,0.55)";
  ctx.lineWidth = 1 * dpr;
  for (const t of [1 / 3, 2 / 3]) {
    ctx.beginPath();
    ctx.moveTo(lerp(q[0], q[1], t).x, lerp(q[0], q[1], t).y);
    ctx.lineTo(lerp(q[3], q[2], t).x, lerp(q[3], q[2], t).y);
    ctx.moveTo(lerp(q[0], q[3], t).x, lerp(q[0], q[3], t).y);
    ctx.lineTo(lerp(q[1], q[2], t).x, lerp(q[1], q[2], t).y);
    ctx.stroke();
  }
  for (const p of q) dot(ctx, gripOf(p, L, dpr), 8 * dpr, "#ffffff", "#D4537E", dpr);
}

/** The dot to pull a corner by: at the edge of the picture a little further
 *  in, or the picture's round corner would cut it off. */
function gripOf(corner: { x: number; y: number }, L: Layout, dpr: number) {
  const inside = (n: number, size: number) => Math.max(13 * dpr, Math.min(size - 13 * dpr, n));
  return { x: inside(corner.x, L.outW), y: inside(corner.y, L.outH) };
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

function lerp(a: { x: number; y: number }, b: { x: number; y: number }, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function pointInQuad(p: { x: number; y: number }, q: { x: number; y: number }[]) {
  // Convex quad: same sign of cross product for every edge.
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (cross !== 0) {
      if (sign === 0) sign = Math.sign(cross);
      else if (Math.sign(cross) !== sign) return false;
    }
  }
  return true;
}

// Re-exported for tests.
export const __test = { inv, pointInQuad };
