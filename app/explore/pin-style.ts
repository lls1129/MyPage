import type { PinType } from "@/lib/supabase/pins";

export const TYPE_COLORS: Record<PinType, string> = {
  travel: "#D4537E",
  diary: "#7F77DD",
  astronomy: "#EF9F27",
};

/** Dark enough to be read on a light tint of the same colour. */
export const TYPE_INKS: Record<PinType, string> = {
  travel: "#993556",
  diary: "#534AB7",
  astronomy: "#854F0B",
};

export const TYPE_LABELS: Record<PinType, string> = {
  travel: "✈ travel",
  diary: "✿ diary",
  astronomy: "✦ astronomy",
};

export const TYPE_GLYPHS: Record<PinType, string> = {
  travel: "✈",
  diary: "✿",
  astronomy: "✦",
};
