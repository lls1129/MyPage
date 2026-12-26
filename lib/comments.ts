// Small rules about comments under blog posts, shared by the server and the
// form. A comment is plain text: nothing in it becomes a link or a picture,
// which leaves little reason to send advertisements.

export type Comment = {
  id: string;
  postId: string;
  name: string;
  body: string;
  /** Visitors see it. */
  shown: boolean;
  /** Written by the admin. */
  byAdmin: boolean;
  createdAt: string;
};

export const MAX_NAME = 60;
export const MAX_COMMENT = 2000;

/** Control signs, and the ones that turn the direction of writing around. */
const ODD = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;
/** (Counted the way the database does: a flower is one letter, not two.) */
const cut = (s: string, max: number) => Array.from(s).slice(0, max).join("").trim();
const letters = (s: string) => Array.from(s).length;

export function cleanName(typed: string): string {
  return cut(typed.replace(ODD, " ").replace(/\s+/g, " ").trim(), MAX_NAME);
}

export function cleanComment(typed: string): string {
  return typed
    .replace(/\r\n?/g, "\n")
    .replace(ODD, "")
    .replace(/[^\S\n]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** What's wrong with it, in words for whoever wrote it. */
export function commentProblem(name: string, body: string): string | null {
  // (Signs nobody can see don't count as a name.)
  if (!/[\p{L}\p{N}\p{S}\p{P}]/u.test(name)) return "what shall we call you?";
  if (!/[\p{L}\p{N}\p{S}\p{P}]/u.test(body)) return "there’s nothing written yet.";
  if (letters(body) > MAX_COMMENT) return `that’s ${letters(body) - MAX_COMMENT} letters more than fit.`;
  return null;
}

/** "1 comment", "3 comments" */
export const howMany = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
