// Filter presets applied as explicit pixel math instead of
// `ctx.filter` / CSS `filter`, so the finished picture is identical in
// every browser (Safari's canvas filter support has lagged for years).
//
// Every preset is a chain of CSS filter functions (sepia, saturate,
// hue-rotate, grayscale, brightness, contrast). Each is a linear color
// transform; per the Filter Effects spec each function is its own
// primitive with its result clamped to 0..1 before the next — we do
// the same, operating in sRGB like browsers do for these shorthands.

import { filterCssFor } from "@/app/components/cover-decorations";

/** 3×4 matrix: rows r,g,b → [cr, cg, cb, offset(0..1)]. */
type Mat = number[];

function grayscale(a: number): Mat {
  const k = 1 - Math.min(1, Math.max(0, a));
  return [
    0.2126 + 0.7874 * k, 0.7152 - 0.7152 * k, 0.0722 - 0.0722 * k, 0,
    0.2126 - 0.2126 * k, 0.7152 + 0.2848 * k, 0.0722 - 0.0722 * k, 0,
    0.2126 - 0.2126 * k, 0.7152 - 0.7152 * k, 0.0722 + 0.9278 * k, 0,
  ];
}

function sepia(a: number): Mat {
  const k = 1 - Math.min(1, Math.max(0, a));
  return [
    0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0,
    0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0,
    0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0,
  ];
}

function saturate(s: number): Mat {
  return [
    0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0,
  ];
}

function hueRotate(deg: number): Mat {
  const t = (deg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0,
  ];
}

function brightness(b: number): Mat {
  return [b, 0, 0, 0, 0, b, 0, 0, 0, 0, b, 0];
}

function contrast(c: number): Mat {
  const o = 0.5 - 0.5 * c;
  return [c, 0, 0, o, 0, c, 0, o, 0, 0, c, o];
}

/** Parse "sepia(0.45) saturate(1.15) hue-rotate(-15deg)" → matrices. */
export function parseFilterChain(css: string): Mat[] {
  const out: Mat[] = [];
  const re = /([a-z-]+)\(\s*(-?[\d.]+)\s*(deg|%)?\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    let v = parseFloat(m[2]);
    if (m[3] === "%") v /= 100;
    switch (m[1]) {
      case "grayscale": out.push(grayscale(v)); break;
      case "sepia": out.push(sepia(v)); break;
      case "saturate": out.push(saturate(v)); break;
      case "hue-rotate": out.push(hueRotate(v)); break;
      case "brightness": out.push(brightness(v)); break;
      case "contrast": out.push(contrast(v)); break;
      default: break; // unknown function: ignore rather than fail
    }
  }
  return out;
}

/** Apply a preset to RGBA pixels in place (alpha untouched). */
export function applyFilterPreset(data: Uint8ClampedArray, presetId: string | null): void {
  if (!presetId) return;
  const chain = parseFilterChain(filterCssFor(presetId));
  if (chain.length === 0) return;
  // Pre-scale offsets to 0..255 space.
  const mats = chain.map((m) => {
    const c = m.slice();
    c[3] *= 255;
    c[7] *= 255;
    c[11] *= 255;
    return c;
  });
  const n = data.length;
  for (let i = 0; i < n; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];
    for (let k = 0; k < mats.length; k++) {
      const m = mats[k];
      let nr = m[0] * r + m[1] * g + m[2] * b + m[3];
      let ng = m[4] * r + m[5] * g + m[6] * b + m[7];
      let nb = m[8] * r + m[9] * g + m[10] * b + m[11];
      // clamp between primitives, like the spec
      nr = nr < 0 ? 0 : nr > 255 ? 255 : nr;
      ng = ng < 0 ? 0 : ng > 255 ? 255 : ng;
      nb = nb < 0 ? 0 : nb > 255 ? 255 : nb;
      r = nr;
      g = ng;
      b = nb;
    }
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}
