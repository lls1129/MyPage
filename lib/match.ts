function plain(s: string): string {
  // (Phones write ’ where a keyboard has '.)
  return s.toLowerCase().replace(/[‘’´`]/g, "'").normalize("NFKD").replace(/[̀-ͯ]/g, "");
}

/**
 * Says whether every word of `question` appears somewhere in the given texts.
 * Upper and lower case, accents and the kind of apostrophe don't matter. No words match nothing.
 */
export function matcher(question: string) {
  const words = plain(question).split(/\s+/).filter(Boolean);
  return (...texts: (string | null | undefined | string[])[]) => {
    const hay = plain(texts.flat().filter((t): t is string => typeof t === "string").join(" \u0001 "));
    return words.length > 0 && words.every((w) => hay.includes(w));
  };
}
