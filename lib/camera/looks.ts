// Everything there is to choose from at /camera. To add a theme: a line in
// LOOKS. A new effect for faces: a line in WEARS and how it's drawn in
// lib/camera/wears.ts.

type Rgb = readonly [number, number, number];

/** What a theme does to the colors. All of it is worked out in lib/camera/gl.ts. */
export type Grade = {
  /** 1 leaves it as it is. */
  light: number;
  contrast: number;
  color: number;
  /** -1 cold … 1 warm. */
  warmth: number;
  /** How much the darkest parts turn milky, like in an old print. */
  fade: number;
  /** A color for the dark parts, one for the light ones, and how much of them. */
  dark: Rgb;
  bright: Rgb;
  tint: number;
  /** Light parts shine into what's beside them. */
  glow: number;
  /** Darker corners. */
  corners: number;
  grain: number;
  /** Brush strokes instead of details. */
  paint: number;
  /** Day turns into night, with stars where there is sky. */
  night: number;
  /** The sky gets the two tint colors. */
  sky: number;
};

const PLAIN: Grade = { light: 1, contrast: 1, color: 1, warmth: 0, fade: 0, dark: [0.5, 0.5, 0.5], bright: [0.5, 0.5, 0.5], tint: 0, glow: 0, corners: 0, grain: 0, paint: 0, night: 0, sky: 0 };

/** What drifts through the picture. */
export type Air = "petals" | "snow" | "rain" | "fireflies" | "hearts" | "bubbles" | "dust" | "sunbeam";

export type Look = { id: string; name: string; grade: Grade; air?: Air };

const look = (id: string, name: string, grade: Partial<Grade>, air?: Air): Look => ({ id, name, grade: { ...PLAIN, ...grade }, air });

export const LOOKS: readonly Look[] = [
  look("plain", "as it is", {}),
  look("peach", "peach", { light: 1.05, color: 1.05, warmth: 0.16, fade: 0.05, dark: [0.62, 0.42, 0.52], bright: [1, 0.86, 0.78], tint: 0.24, glow: 0.22 }),
  look("milk", "milk tea", { light: 1.07, contrast: 0.9, color: 0.8, warmth: 0.14, fade: 0.1, dark: [0.52, 0.42, 0.36], bright: [1, 0.95, 0.86], tint: 0.26, glow: 0.14 }),
  look("golden", "golden hour", { light: 1.02, contrast: 1.05, color: 1.14, warmth: 0.42, dark: [0.46, 0.26, 0.36], bright: [1, 0.82, 0.5], tint: 0.3, glow: 0.3, corners: 0.22, sky: 0.3 }, "sunbeam"),
  look("blossom", "cherry blossom", { light: 1.05, contrast: 0.95, color: 1.02, warmth: 0.04, fade: 0.05, dark: [0.5, 0.36, 0.54], bright: [1, 0.86, 0.92], tint: 0.34, glow: 0.24, sky: 0.22 }, "petals"),
  look("candy", "candy sky", { light: 1.03, contrast: 1, color: 1.12, fade: 0.03, dark: [0.62, 0.56, 0.95], bright: [1, 0.72, 0.84], tint: 0.16, glow: 0.2, sky: 0.85 }),
  look("night", "starry night", { light: 0.94, contrast: 1.06, color: 0.86, warmth: -0.12, dark: [0.09, 0.08, 0.26], bright: [0.55, 0.55, 0.92], tint: 0.2, glow: 0.3, corners: 0.24, night: 1 }),
  look("fireflies", "fireflies", { light: 0.9, contrast: 1.04, color: 0.94, warmth: 0.05, dark: [0.1, 0.2, 0.26], bright: [0.98, 0.85, 0.5], tint: 0.26, glow: 0.36, corners: 0.4, night: 0.45 }, "fireflies"),
  look("snow", "first snow", { light: 1.08, contrast: 0.94, color: 0.68, warmth: -0.24, fade: 0.05, dark: [0.42, 0.48, 0.66], bright: [0.92, 0.96, 1], tint: 0.24, glow: 0.18, sky: 0.25 }, "snow"),
  look("rain", "rainy day", { light: 0.92, contrast: 0.95, color: 0.66, warmth: -0.2, fade: 0.05, dark: [0.26, 0.36, 0.46], bright: [0.78, 0.86, 0.9], tint: 0.26, glow: 0.12, corners: 0.2, sky: 0.2 }, "rain"),
  look("dream", "daydream", { light: 1.05, contrast: 0.86, color: 1.04, fade: 0.07, dark: [0.56, 0.5, 0.86], bright: [1, 0.9, 0.96], tint: 0.26, glow: 0.7, sky: 0.3 }, "bubbles"),
  look("film", "old film", { light: 1.02, contrast: 1.02, color: 0.52, warmth: 0.3, fade: 0.12, dark: [0.4, 0.3, 0.24], bright: [1, 0.92, 0.74], tint: 0.38, glow: 0.08, corners: 0.42, grain: 0.7 }, "dust"),
  look("travel", "old postcard", { light: 1.05, contrast: 1.1, color: 1.24, warmth: 0.18, fade: 0.1, dark: [0.2, 0.42, 0.5], bright: [1, 0.86, 0.66], tint: 0.3, corners: 0.12, grain: 0.3, sky: 0.12 }),
  look("ink", "black and white", { light: 1.03, contrast: 1.14, color: 0, fade: 0.04, glow: 0.1, corners: 0.2, grain: 0.28 }),
  look("neon", "city lights", { light: 0.98, contrast: 1.12, color: 1.24, dark: [0.22, 0.12, 0.62], bright: [1, 0.5, 0.8], tint: 0.4, glow: 0.42, corners: 0.3, night: 0.3 }),
  look("storybook", "storybook", { light: 1.05, contrast: 1.03, color: 1.22, warmth: 0.08, fade: 0.04, dark: [0.46, 0.36, 0.56], bright: [1, 0.93, 0.84], tint: 0.18, glow: 0.1, paint: 1 }),
];

/** What a face can put on. */
export const WEARS = [
  { id: "none", name: "nothing" },
  { id: "kitten", name: "kitten" },
  { id: "bunny", name: "bunny" },
  { id: "bear", name: "bear" },
  { id: "flowers", name: "flower crown" },
  { id: "stars", name: "star dust" },
  { id: "glasses", name: "heart glasses" },
  { id: "blush", name: "shy" },
  { id: "halo", name: "little angel" },
  { id: "crown", name: "crown" },
  { id: "butterflies", name: "butterflies" },
] as const;
export type Wear = (typeof WEARS)[number]["id"];

/** Touch-ups. They don't change the shape of a face, and don't lighten skin.
 *  smooth, shine, cheeks and lips: 0–1. */
export type Touch = { id: string; name: string; smooth: number; shine: number; cheeks: number; lips: number; blush: Rgb; lip: Rgb };
export const TOUCHES: readonly Touch[] = [
  { id: "none", name: "as I am", smooth: 0, shine: 0, cheeks: 0, lips: 0, blush: [0, 0, 0], lip: [0, 0, 0] },
  { id: "soft", name: "soft", smooth: 0.75, shine: 0.3, cheeks: 0.16, lips: 0.12, blush: [0.93, 0.45, 0.5], lip: [0.86, 0.36, 0.42] },
  { id: "fresh", name: "fresh", smooth: 0.6, shine: 0.65, cheeks: 0.42, lips: 0.34, blush: [0.98, 0.5, 0.42], lip: [0.94, 0.42, 0.38] },
  { id: "rosy", name: "rosy", smooth: 0.7, shine: 0.45, cheeks: 0.72, lips: 0.5, blush: [0.95, 0.38, 0.56], lip: [0.88, 0.24, 0.44] },
  { id: "evening", name: "evening", smooth: 0.85, shine: 0.55, cheeks: 0.4, lips: 0.9, blush: [0.82, 0.36, 0.46], lip: [0.7, 0.08, 0.24] },
];

/** What's behind a person. */
export const BEHINDS = [
  { id: "same", name: "as it is" },
  { id: "blur", name: "soft blur" },
  { id: "stars", name: "night sky" },
  { id: "clouds", name: "pink clouds" },
  { id: "meadow", name: "meadow" },
  { id: "hearts", name: "paper hearts" },
] as const;
export type Behind = (typeof BEHINDS)[number]["id"];

export const FRAMES = [
  { id: "none", name: "no frame" },
  { id: "instant", name: "instant photo" },
  { id: "postcard", name: "postcard" },
  { id: "film", name: "film strip" },
  { id: "ribbon", name: "ribbon" },
] as const;
export type FrameId = (typeof FRAMES)[number]["id"];

/** All that was chosen. */
export type Choices = {
  look: string;
  /** How much of the theme: 0–1. */
  much: number;
  touch: string;
  touchMuch: number;
  wear: Wear;
  behind: Behind;
  frame: FrameId;
  words: string;
};
export const NOTHING: Choices = { look: "plain", much: 1, touch: "none", touchMuch: 0.7, wear: "none", behind: "same", frame: "none", words: "" };

export const lookOf = (id: string): Look => LOOKS.find((l) => l.id === id) ?? LOOKS[0];
export const touchOf = (id: string): Touch => TOUCHES.find((t) => t.id === id) ?? TOUCHES[0];

/** Which finders these choices need (they are only fetched then). */
export const needsFace = (c: Choices) => c.wear !== "none" || (c.touch !== "none" && c.touchMuch > 0);
export const needsPerson = (c: Choices) => c.behind !== "same";
export const needsSky = (l: Look) => l.grade.sky > 0 || l.grade.night > 0;
