// What the bio page says. Kept in app_settings under "bio"; the texts below
// are shown until the admin saves their own (/admin/bio).

export type BioFact = { label: string; text: string };
export type BioLink = {
  label: string;
  /** Empty: not filled in yet, so visitors don't see it. */
  href: string;
};

export type Bio = {
  greeting: string;
  /** Round picture; null shows the flower. */
  picture: string | null;
  facts: BioFact[];
  links: BioLink[];
  /** Markdown. */
  text: string;
  /** Little words on the home page tile. */
  chips: string[];
};

export const BIO_KEY = "bio";
export const MAX_FACTS = 8;
export const MAX_LINKS = 12;
const MAX_BIO_TEXT = 20_000;

export const DEFAULT_BIO: Bio = {
  greeting: "hi, i'm here",
  picture: null,
  facts: [
    { label: "writes about", text: "soft systems & quiet skies" },
    { label: "currently", text: "santa clara, pacific time" },
    { label: "loving", text: "milk-tea afternoons & long walks" },
  ],
  links: [
    { label: "github", href: "" },
    { label: "letterboxd", href: "" },
    { label: "email", href: "" },
  ],
  text: [
    "this is a small corner of the internet that i made for myself — part scrapbook, part observatory, part kitchen. i grew up somewhere between long bus rides and the kind of skies that make you want to keep looking up.",
    "by day i write code. by evening i collect things: receipts from tiny restaurants, the names of constellations i can't quite remember, photos of the same flowers in different lights. this site is where those collections live.",
    "> if a place is worth remembering, it's worth a pin and a sentence.",
    "you'll find a 3d earth and moon you can drop pins on, an album of photos that keeps getting longer, a tiny astronomy hub for figuring out what to look for tonight, and a meal picker for the days when deciding feels like work.",
    "thanks for visiting ✿ stay as long as you like.",
  ].join("\n\n"),
  chips: ["coffee ☕", "skies ✦", "soft things"],
};

/**
 * Turn what somebody types into an address a link can have:
 * "github.com/me" → https://github.com/me, "me@home.net" → mailto:me@home.net.
 * "" for nothing typed, null for something that isn't an address.
 */
export function linkAddress(typed: string): string | null {
  const t = typed.trim();
  if (!t) return "";
  const email = /^(mailto:)?([^\s@/:]+@[^\s@/:]+\.[^\s@/:]+)$/i.exec(t);
  if (email) return `mailto:${email[2]}`;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[^/]+\.[a-z]+:\d/i.test(t) ? t : `https://${t}`);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "object" && x !== null) : []) as Record<string, unknown>[];

/** Whatever is stored (or sent), as a Bio that's safe to show. Parts that
 *  were never saved keep the text that came with the site. */
export function readBio(value: unknown): Bio {
  if (typeof value !== "object" || value === null) return DEFAULT_BIO;
  const v = value as Record<string, unknown>;
  return {
    greeting: text(v.greeting, 80) || DEFAULT_BIO.greeting,
    picture: typeof v.picture === "string" && /^https?:\/\//.test(v.picture) ? v.picture : null,
    facts: Array.isArray(v.facts)
      ? list(v.facts)
          .map((f) => ({ label: text(f.label, 40), text: text(f.text, 160) }))
          .filter((f) => f.label || f.text)
          .slice(0, MAX_FACTS)
      : DEFAULT_BIO.facts,
    links: Array.isArray(v.links)
      ? list(v.links)
          .map((l) => ({ label: text(l.label, 40), href: linkAddress(text(l.href, 500)) ?? "" }))
          .filter((l) => l.label)
          .slice(0, MAX_LINKS)
      : DEFAULT_BIO.links,
    text: typeof v.text === "string" ? v.text.replace(/\r\n?/g, "\n").slice(0, MAX_BIO_TEXT) : DEFAULT_BIO.text,
    chips: Array.isArray(v.chips)
      ? v.chips.filter((c): c is string => typeof c === "string").map((c) => c.trim().slice(0, 30)).filter(Boolean).slice(0, 6)
      : DEFAULT_BIO.chips,
  };
}
