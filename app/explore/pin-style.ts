import type { PinType } from "@/lib/supabase/pins";

export const TYPE_COLORS: Record<PinType, string> = {
  travel: "#D4537E",
  diary: "#7F77DD",
  astronomy: "#EF9F27",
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
