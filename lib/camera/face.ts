// Where faces and people are in a picture. Everything is worked out on the
// device of whoever is using the camera: the finders are files of this site
// (public/face/1), and no picture is sent anywhere.

export const FILES = "/face/1";

export type Spot = { x: number; y: number };
type Point = Spot & { z: number };
type Found = { faceLandmarks: Point[][] };
type Mask = { getAsUint8Array(): Uint8Array; width: number; height: number; close(): void };
type FaceFinder = { detectForVideo(source: TexImageSource, time: number): Found; close(): void };
type PersonFinder = { segmentForVideo(source: TexImageSource, time: number, then: (r: { confidenceMasks?: Mask[] }) => void): void; close(): void };
type Vision = {
  FaceLandmarker: { createFromOptions(files: object, options: object): Promise<FaceFinder> };
  ImageSegmenter: { createFromOptions(files: object, options: object): Promise<PersonFinder> };
};

/** How many faces at once. */
export const MANY = 4;

const files = { wasmLoaderPath: `${FILES}/vision_wasm_internal.js`, wasmBinaryPath: `${FILES}/vision_wasm_internal.wasm` };
// (A file of its own and not a package: later versions of that library report
// to their maker how they are used. This one, 0.10.35, doesn't.)
const vision = () => import(/* turbopackIgnore: true */ /* webpackIgnore: true */ `${location.origin}${FILES}/vision.mjs`) as Promise<Vision>;

// Fetched once, when something first needs them. After a failure (no
// connection, say) the next time tries again.
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let it: Promise<T> | null = null;
  return () => (it ??= load().catch((e) => ((it = null), Promise.reject(e))));
}

export const faceFinder = once(async () =>
  (await vision()).FaceLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: `${FILES}/face.task`, delegate: "CPU" },
    runningMode: "VIDEO",
    numFaces: MANY,
  })
);

export const personFinder = once(async () =>
  (await vision()).ImageSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetPath: `${FILES}/person.tflite`, delegate: "CPU" },
    runningMode: "VIDEO",
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  })
);

// ---- a face, the way it is shown -------------------------------------

const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const MOUTH = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const EYES = [
  [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
  [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466],
];
const BROWS = [
  [70, 63, 105, 66, 107, 55, 65, 52, 53, 46],
  [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
];
const FOREHEAD = [127, 162, 21, 54, 103, 67, 109, 10, 338, 297, 332, 284, 251, 389, 356];
/** Under the eyes and across the nose, for a dusting of stars. */
const DUST = [
  [117, 101, 36, 205, 50, 123],
  [346, 330, 266, 425, 280, 352],
];
const LIDS = [
  [160, 159, 158],
  [387, 386, 385],
];

export type Side<T> = [left: T, right: T];

/** In pixels of the picture. "Left" is what's on the left in the picture. */
export type Face = {
  points: Spot[];
  eyes: Side<Spot>;
  temples: Side<Spot>;
  cheeks: Side<Spot>;
  dust: Side<Spot[]>;
  lids: Side<Spot[]>;
  /** From temple to temple along the hair. */
  forehead: Spot[];
  top: Spot;
  middle: Spot;
  bridge: Spot;
  nose: Spot;
  mouth: Spot;
  chin: Spot;
  /** Leaning, in radians. */
  tilt: number;
  /** Looking to the left (-1) or the right (1). */
  turn: number;
  /** How wide it is, seen from the front. */
  size: number;
  /** How far the mouth is open: 0–1. */
  open: number;
};

export const between = (a: Spot, b: Spot, part = 0.5): Spot => ({ x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part });
export const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** `points`: 478 of them, found in the picture the way it is shown (also when
 *  that's a mirrored one: the first eye is always the one on the left). */
export function faceOf(points: Spot[]): Face {
  const at = (i: number) => points[i];
  const eyes: Side<Spot> = [between(at(33), at(133)), between(at(263), at(362))];
  const [left, right] = [at(234), at(454)];
  const tilt = Math.atan2(eyes[1].y - eyes[0].y, eyes[1].x - eyes[0].x);
  const wide = apart(left, right);
  const nose = at(1);
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const middle = between(left, right);
  const aside = ((nose.x - middle.x) * cos + (nose.y - middle.y) * sin) / (wide / 2 || 1);
  return {
    points,
    eyes,
    temples: [at(127), at(356)],
    cheeks: [between(at(50), at(205), 0.35), between(at(280), at(425), 0.35)],
    dust: [DUST[0].map(at), DUST[1].map(at)],
    lids: [LIDS[0].map(at), LIDS[1].map(at)],
    forehead: FOREHEAD.map(at),
    top: at(10),
    middle: at(151),
    bridge: at(168),
    nose,
    mouth: between(at(13), at(14)),
    chin: at(152),
    tilt,
    turn: Math.max(-1, Math.min(1, aside)),
    // (Turned to the side a face gets narrower, but not shorter.)
    size: Math.max(wide, apart(at(10), at(152)) * 0.8),
    open: Math.max(0, Math.min(1, (apart(at(13), at(14)) / (apart(at(78), at(308)) || 1) - 0.12) / 0.45)),
  };
}

/** Points tremble a little from picture to picture. Small moves are smoothed,
 *  large ones followed at once. */
export function calm(before: Spot[] | undefined, now: Spot[]): Spot[] {
  if (!before) return now;
  const size = apart(now[234], now[454]) || 1;
  const moved = apart(before[1], now[1]) / size;
  if (moved > 0.6) return now;
  const k = Math.min(1, 0.4 + moved * 9);
  return now.map((p, i) => between(before[i], p, k));
}

/** The face from before that is this one. */
export function sameFace(before: readonly Spot[][], now: Spot[]): Spot[] | undefined {
  const size = apart(now[234], now[454]);
  return before.filter((b) => apart(b[1], now[1]) < size * 0.6).sort((a, b) => apart(a[1], now[1]) - apart(b[1], now[1]))[0];
}

/** Where the skin (red), the lips (green) and the cheeks (blue) are. */
export function drawMask(canvas: HTMLCanvasElement, faces: readonly Face[], w: number, h: number) {
  const k = 256 / Math.max(w, h);
  const [mw, mh] = [Math.round(w * k), Math.round(h * k)];
  if (canvas.width !== mw || canvas.height !== mh) {
    canvas.width = mw;
    canvas.height = mh;
  }
  const c = canvas.getContext("2d")!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-over";
  c.fillStyle = "#000";
  c.fillRect(0, 0, mw, mh);
  c.setTransform(k, 0, 0, k, 0, 0);
  const path = (points: Spot[], ...parts: number[][]) => {
    c.beginPath();
    for (const part of parts) {
      part.forEach((i, n) => (n ? c.lineTo(points[i].x, points[i].y) : c.moveTo(points[i].x, points[i].y)));
      c.closePath();
    }
  };
  for (const f of faces) {
    c.fillStyle = "#f00";
    path(f.points, OVAL);
    c.fill();
    c.globalCompositeOperation = "lighter";
    f.cheeks.forEach((cheek, i) => {
      // The one that's turned away is narrower.
      const far = 1 - Math.max(0, (i ? 1 : -1) * f.turn) * 0.7;
      const r = f.size * 0.2;
      c.save();
      c.translate(cheek.x, cheek.y);
      c.rotate(f.tilt + (i ? -0.35 : 0.35));
      c.scale(far, 0.72);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, "#00f");
      g.addColorStop(0.45, "#0000a0");
      g.addColorStop(1, "#000");
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r, 0, 7);
      c.fill();
      c.restore();
    });
    c.globalCompositeOperation = "source-over";
    c.fillStyle = c.strokeStyle = "#000";
    c.lineJoin = "round";
    c.lineWidth = f.size * 0.035;
    path(f.points, ...EYES, ...BROWS, LIPS);
    c.fill();
    c.stroke();
    c.fillStyle = "#0f0";
    path(f.points, LIPS, MOUTH);
    c.fill("evenodd");
  }
}
