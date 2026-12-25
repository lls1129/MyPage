// The cat with the basket, as lines: for the canvas of the game and for the
// little picture of it. The middle of its feet is at 0, 0; the rim of the
// basket is 98 above.

/** What to draw, fill, line, how thick. */
type Part = [path: string, fill: string | null, line: string | null, width?: number];

const FUR = "#FAC775";
const EDGE = "#D98F1E";

export const TAIL: Part[] = [
  ["M14-7c18 4 26-12 17-24-3-4-9-2-8 3", null, EDGE, 10],
  ["M14-7c18 4 26-12 17-24-3-4-9-2-8 3", null, FUR, 7],
];
export const FOOT: Part = ["M-8 0c-1-5 2-8 6-8s7 3 6 8Z", FUR, EDGE, 1.6];
export const BODY: Part[] = [
  ["M-15-1c-5-14-3-28 5-35h20c8 7 10 21 5 35Z", FUR, EDGE, 1.8],
  ["M-8-2c-2-9 0-18 8-18s10 9 8 18Z", "#FFF6E4", null],
  // Both arms up.
  ["M-12-30C-24-40-29-55-27-74M12-30C24-40 29-55 27-74", null, EDGE, 9],
  ["M-12-30C-24-40-29-55-27-74M12-30C24-40 29-55 27-74", null, FUR, 6],
];
export const HEAD: Part[] = [
  ["M-20-80-6-68C-3-69 3-69 6-68L20-80c2 9 3 19 2.5 28C21.5-40 12-33 0-33S-21.5-40-22.5-52c-.5-9 .5-19 2.5-28Z", FUR, EDGE, 1.8],
  ["M-17-73l6 5-7 6ZM17-73l-6 5 7 6Z", "#ED93B1", null],
  ["M-3-46h6L0-43Z", "#D4537E", null],
  ["M0-43c0 3.5-5 3.5-6 .8M0-43c0 3.5 5 3.5 6 .8", null, "#993556", 1.4],
  ["M-22-47l-8-1.5M-22-43l-8 2M22-47l8-1.5M22-43l8 2", null, EDGE, 1.2],
];
export const EYES: Record<"open" | "happy" | "wet", Part[]> = {
  open: [["M-10-53v3M10-53v3", null, "#72243E", 3.4]],
  happy: [["M-13.5-50q3.5-4.5 7 0M6.5-50q3.5-4.5 7 0", null, "#72243E", 2]],
  wet: [["M-13-54l5 2.5-5 2.5M13-54l-5 2.5 5 2.5", null, "#72243E", 2]],
};
export const BASKET: Part[] = [
  ["M-34-97h68l-6 26a5 5 0 0 1-5 4h-46a5 5 0 0 1-5-4Z", "#D9A066", "#96602C", 1.8],
  ["M-31-87h62M-29-78h58M-20-96l4 28M0-96v28M20-96l-4 28", null, "#B97F45", 1.6],
  ["M-37-100h74a3 3 0 0 1 3 3v2a3 3 0 0 1-3 3h-74a3 3 0 0 1-3-3v-2a3 3 0 0 1 3-3Z", "#EDBE86", "#96602C", 1.8],
];
/** A star of radius 1. */
export const STAR = "M0-1C.09-1 .14-.94.18-.85L.35-.46.78-.4C.96-.37 1.02-.19.89-.06L.58.25.65.68C.68.86.53.97.37.88L0 .68-.37.88C-.53.97-.68.86-.65.68L-.58.25-.89-.06C-1.02-.19-.96-.37-.78-.4L-.35-.46-.18-.85C-.14-.94-.09-1 0-1Z";
export const DROP = "M0-1.25C.35-.6.78-.15.78.35A.78.78 0 0 1-.78.35C-.78-.15-.35-.6 0-1.25Z";
export const HEART = "M0 .95C-1.3 0-1-.95-.45-.95-.15-.95 0-.72 0-.58 0-.72.15-.95.45-.95 1-.95 1.3 0 0 .95Z";
