// Line icons for buttons and lists, in the colour of the text around them.
// (Emoji look different on every system, and don't follow the theme.)

/** In a square of 24: what's softly filled, what's only drawn, and dots. */
const ICONS = {
  palette: ["M12 3a9 9 0 1 0 0 18c1.5 0 2.3-1.1 1.8-2.4-.6-1.6.4-2.8 2-2.8H18a3 3 0 0 0 3-3C21 7 17 3 12 3Z", "", "M7.4 12.5h.01M9 8.2h.01M13.5 7.2h.01M17 10h.01"],
  dice: ["M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z", "", "M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01"],
  place: ["M12 21c-4.5-5-6.5-8-6.5-11a6.5 6.5 0 0 1 13 0c0 3-2 6-6.5 11Z", "M12 8a2.2 2.2 0 1 1 0 4.4A2.2 2.2 0 0 1 12 8Z", ""],
  earth: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M4.5 7.5c3-.5 3.5 2 5.5 2s1.5 3.5-.5 4.2.5 4-1 6.3M14 3.3c-1.2 2 .3 3.2 2.3 3.2s1 2.7 4 2.5M20.8 13.5c-2.5-1-5-.3-5.3 1.7s1 2.8-.6 5.2", ""],
  moon: ["M19.8 14.3A8.2 8.2 0 0 1 9.7 4.2a8.2 8.2 0 1 0 10.1 10.1Z", "", ""],
  sun: ["M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z", "M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4", ""],
  trash: ["M6 7.5h12l-.9 11.6a1.5 1.5 0 0 1-1.5 1.4H8.4a1.5 1.5 0 0 1-1.5-1.4Z", "M4 7.5h16M9.3 7.5V5a1 1 0 0 1 1-1h3.4a1 1 0 0 1 1 1v2.5M10 11.5v5M14 11.5v5", ""],
  calendar: ["M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z", "M4 10h16M8.5 3v4M15.5 3v4", "M8.5 14h.01M12 14h.01M15.5 14h.01"],
  bowl: ["M3.5 11.5h17c0 5-3.5 8-8.5 8s-8.5-3-8.5-8Z", "M8.5 8c-1-1.5 1-2.5 0-4M12.5 8c-1-1.5 1-2.5 0-4M16.5 8.5l3-5", ""],
  paw: ["M12 12c2.8 0 5 2.6 5 4.9 0 2-2 2.6-5 2.6s-5-.6-5-2.6C7 14.6 9.2 12 12 12Z", "", "M5 11.2v.6M9.2 6.7v.6M14.8 6.7v.6M19 11.2v.6"],
  history: ["", "M4.7 13A7.5 7.5 0 1 0 7 6.5L4.5 9M4.5 4.5V9H9M12 8.5V13l3 1.8", ""],
  plaster: ["M4.9 14.8 14.8 4.9a3.050 3.050 0 0 1 4.3 4.3L9.2 19.1a3.050 3.050 0 0 1-4.3-4.3Z", "M8.9 10.8l4.3 4.3M10.8 8.9l4.3 4.3", ""],
  snow: ["", "M12 3.5v17M4.6 7.8l14.8 8.4M4.6 16.2l14.8-8.4M9.7 5.2 12 7.3l2.3-2.1M9.7 18.8l2.3-2.1 2.3 2.1", ""],
  leaf: ["M5 19C4 11 9 5 20 4.5 20.5 15 14 20 5 19Z", "M3.5 21c3-6 6-9 10.5-11.5", ""],
  globe: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M3.5 12h17M12 3c-4.8 5-4.8 13 0 18M12 3c4.8 5 4.8 13 0 18", ""],
  heart: ["M12 19.8C6 15.6 3.5 12.4 3.5 9.1A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 8.5 1.7c0 3.3-2.5 6.5-8.5 10.7Z", "", ""],
  film: ["M5 5.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z", "M10.2 9.2v5.6l4.8-2.8Z", ""],
  album: ["M7 7.5h11a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V9.5a2 2 0 0 1 2-2Z", "M7.5 4.5h10M5.5 17l4.2-4.2 3.3 3.3 2-2 4.5 4.5", "M15.7 11.4h.01"],
  pencil: ["M4.5 19.5l1-4.2L16 4.8a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.7 18.5Z", "M14 7l3 3", ""],
  pointer: ["M6 3.8 18.6 12l-5.4 1.2 2.9 5.5-2.5 1.4-3-5.6L6 18Z", "", ""],
  sound: ["M4 9.5h3.2L12 5.5v13l-4.8-4H4Z", "M15.3 9.2a4 4 0 0 1 0 5.6M17.9 6.6a7.6 7.6 0 0 1 0 10.8", ""],
  quiet: ["M4 9.5h3.2L12 5.5v13l-4.8-4H4Z", "M16 9.8l4.4 4.4M20.4 9.8 16 14.2", ""],
  game: ["M7.5 7.5h9a5 5 0 0 1 5 5.2c-.1 2.4-.7 4.8-2.5 4.8-1.7 0-2.2-2.3-4-2.3H9c-1.8 0-2.3 2.3-4 2.3-1.8 0-2.4-2.4-2.5-4.8a5 5 0 0 1 5-5.2Z", "M8.5 9.7v3.6M6.7 11.5h3.6", "M15 12.7h.01M17.3 10.3h.01"],
  lock: ["M7 10.5h10a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5.5a2 2 0 0 1 2-2Z", "M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2", ""],
} satisfies Record<string, [string, string, string]>;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = "1.2em", className = "" }: { name: IconName; size?: number | string; className?: string }) {
  const [shape, lines, dots] = ICONS[name];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className={`inline-block shrink-0 align-[-0.24em] ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {shape ? <path d={shape} fill="currentColor" fillOpacity=".16" /> : null}
      {lines ? <path d={lines} /> : null}
      {dots ? <path d={dots} strokeWidth="2.7" /> : null}
    </svg>
  );
}
