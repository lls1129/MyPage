// I Ching — the 64 hexagrams. Pinyin + English names follow the
// Wilhelm/Baynes tradition; the one-line guidance is written here,
// intentionally short.

export type Hexagram = {
  number: number;
  pinyin: string;
  name: string;
  meaning: string;
};

export const HEXAGRAMS: Hexagram[] = [
  { number: 1, pinyin: "Qián", name: "The Creative", meaning: "set the direction; pure intention shapes the field." },
  { number: 2, pinyin: "Kūn", name: "The Receptive", meaning: "yield, listen, let what is coming arrive." },
  { number: 3, pinyin: "Zhūn", name: "Difficulty at the Beginning", meaning: "early growth is awkward; persist gently." },
  { number: 4, pinyin: "Méng", name: "Youthful Folly", meaning: "ask the question with humility; teach with patience." },
  { number: 5, pinyin: "Xū", name: "Waiting", meaning: "the way is right; the timing is not yet ripe." },
  { number: 6, pinyin: "Sòng", name: "Conflict", meaning: "step back from the quarrel; you don’t have to win it." },
  { number: 7, pinyin: "Shī", name: "The Army", meaning: "discipline before action; clear command before the march." },
  { number: 8, pinyin: "Bǐ", name: "Holding Together", meaning: "find your people; bind without grasping." },
  { number: 9, pinyin: "Xiǎo Xù", name: "Small Taming", meaning: "small adjustments now spare large ones later." },
  { number: 10, pinyin: "Lǚ", name: "Treading", meaning: "walk carefully through the lion’s territory." },
  { number: 11, pinyin: "Tài", name: "Peace", meaning: "heaven and earth meet; trust the harmony you’re in." },
  { number: 12, pinyin: "Pǐ", name: "Standstill", meaning: "the channels are blocked; preserve your integrity quietly." },
  { number: 13, pinyin: "Tóng Rén", name: "Fellowship", meaning: "open your heart in shared company." },
  { number: 14, pinyin: "Dà Yǒu", name: "Great Possession", meaning: "abundance arrives; meet it with grace, not pride." },
  { number: 15, pinyin: "Qiān", name: "Modesty", meaning: "lower yourself and the world raises you." },
  { number: 16, pinyin: "Yù", name: "Enthusiasm", meaning: "joyful momentum carries others along." },
  { number: 17, pinyin: "Suí", name: "Following", meaning: "let your action follow what is true, not what is loud." },
  { number: 18, pinyin: "Gǔ", name: "Work on the Decayed", meaning: "what was neglected can be restored, but not without honesty." },
  { number: 19, pinyin: "Lín", name: "Approach", meaning: "good times arrive; ride them with care, not arrogance." },
  { number: 20, pinyin: "Guān", name: "Contemplation", meaning: "watch first; understand before you intervene." },
  { number: 21, pinyin: "Shì Hé", name: "Biting Through", meaning: "name the obstacle; clear judgment is mercy too." },
  { number: 22, pinyin: "Bì", name: "Grace", meaning: "form matters, but only when it serves the heart." },
  { number: 23, pinyin: "Bō", name: "Splitting Apart", meaning: "what’s rotten falls away; let it." },
  { number: 24, pinyin: "Fù", name: "Return", meaning: "the smallest light returns; tend it." },
  { number: 25, pinyin: "Wú Wàng", name: "Innocence", meaning: "act without ulterior motive; the unforced thing is right." },
  { number: 26, pinyin: "Dà Xù", name: "Great Taming", meaning: "store your strength now for the work that’s coming." },
  { number: 27, pinyin: "Yí", name: "Nourishment", meaning: "watch what you take in — words, food, company." },
  { number: 28, pinyin: "Dà Guò", name: "Great Excess", meaning: "the load is too much; ask for help or set some down." },
  { number: 29, pinyin: "Kǎn", name: "The Abysmal", meaning: "danger comes; depth answers depth — keep moving." },
  { number: 30, pinyin: "Lí", name: "The Clinging", meaning: "what you depend on is also what shines through you." },
  { number: 31, pinyin: "Xián", name: "Influence", meaning: "be moved without being swept; respond from center." },
  { number: 32, pinyin: "Héng", name: "Duration", meaning: "the steady thing endures; show up again tomorrow." },
  { number: 33, pinyin: "Dùn", name: "Retreat", meaning: "step back without bitterness; this is also strategy." },
  { number: 34, pinyin: "Dà Zhuàng", name: "Great Power", meaning: "strong but not yet wise — pause before pushing." },
  { number: 35, pinyin: "Jìn", name: "Progress", meaning: "the sun rises on your efforts; visibility brings duty." },
  { number: 36, pinyin: "Míng Yí", name: "Darkening of the Light", meaning: "be wise quietly; not every truth is for now." },
  { number: 37, pinyin: "Jiā Rén", name: "The Family", meaning: "tend the inner circle; the outer one rests on it." },
  { number: 38, pinyin: "Kuí", name: "Opposition", meaning: "differences sharpen meaning; argue without contempt." },
  { number: 39, pinyin: "Jiǎn", name: "Obstruction", meaning: "the path is blocked; turn inward, ask for counsel." },
  { number: 40, pinyin: "Xiè", name: "Deliverance", meaning: "the storm passes; release what you held during it." },
  { number: 41, pinyin: "Sǔn", name: "Decrease", meaning: "give up the small; the large becomes possible." },
  { number: 42, pinyin: "Yì", name: "Increase", meaning: "share the surplus; the river is still flowing." },
  { number: 43, pinyin: "Guài", name: "Breakthrough", meaning: "speak the truth in the council; the time is now." },
  { number: 44, pinyin: "Gòu", name: "Coming to Meet", meaning: "an unexpected presence arrives; greet without yielding." },
  { number: 45, pinyin: "Cuì", name: "Gathering Together", meaning: "the people assemble; find your place at the table." },
  { number: 46, pinyin: "Shēng", name: "Pushing Upward", meaning: "growth one inch at a time; don’t break the climb." },
  { number: 47, pinyin: "Kùn", name: "Oppression", meaning: "stuck and tired; speak less, mean more." },
  { number: 48, pinyin: "Jǐng", name: "The Well", meaning: "the source is still there; lower the rope." },
  { number: 49, pinyin: "Gé", name: "Revolution", meaning: "the old skin must go; molt with intention." },
  { number: 50, pinyin: "Dǐng", name: "The Cauldron", meaning: "transform the raw into the offered; cook slowly." },
  { number: 51, pinyin: "Zhèn", name: "The Arousing", meaning: "thunder shakes; let the shock teach what calm could not." },
  { number: 52, pinyin: "Gèn", name: "Keeping Still", meaning: "stillness is action too; sit and let the dust settle." },
  { number: 53, pinyin: "Jiàn", name: "Development", meaning: "the right things grow slowly; step, then step." },
  { number: 54, pinyin: "Guī Mèi", name: "The Marrying Maiden", meaning: "joining without illusion; know your place in the new whole." },
  { number: 55, pinyin: "Fēng", name: "Abundance", meaning: "the noon is bright but brief; share while it lasts." },
  { number: 56, pinyin: "Lǚ", name: "The Wanderer", meaning: "you are passing through; travel light, leave no debts." },
  { number: 57, pinyin: "Xùn", name: "The Gentle", meaning: "the wind shapes stone — repeat with patience." },
  { number: 58, pinyin: "Duì", name: "The Joyous", meaning: "joy multiplies in good company; gather, speak, rest." },
  { number: 59, pinyin: "Huàn", name: "Dispersion", meaning: "what was rigid softens; stiffness ends, flow begins." },
  { number: 60, pinyin: "Jié", name: "Limitation", meaning: "the limit is the form; the form is the freedom." },
  { number: 61, pinyin: "Zhōng Fú", name: "Inner Truth", meaning: "be sincere all the way down; people can feel it." },
  { number: 62, pinyin: "Xiǎo Guò", name: "Small Excess", meaning: "small extras now; avoid the great gesture." },
  { number: 63, pinyin: "Jì Jì", name: "After Completion", meaning: "the goal is reached — and now the harder, quieter work." },
  { number: 64, pinyin: "Wèi Jì", name: "Before Completion", meaning: "almost there; one more careful step, not two quick ones." },
];

// LineValue follows the classical three-coin casting:
//   6 = old yin (changing → yang)
//   7 = young yang (stable)
//   8 = young yin (stable)
//   9 = old yang (changing → yin)
// Lines are listed bottom-to-top (line 1 is the floor of the hexagram).
export type LineValue = 6 | 7 | 8 | 9;

export function isYang(v: LineValue): boolean {
  return v === 7 || v === 9;
}

export function isMoving(v: LineValue): boolean {
  return v === 6 || v === 9;
}

export function tossOneLine(): LineValue {
  // Three coins, heads = 3, tails = 2, sum is one of {6,7,8,9}.
  const sum =
    (Math.random() < 0.5 ? 2 : 3) +
    (Math.random() < 0.5 ? 2 : 3) +
    (Math.random() < 0.5 ? 2 : 3);
  return sum as LineValue;
}

export function castSixLines(): LineValue[] {
  return Array.from({ length: 6 }, tossOneLine);
}

// Which hexagram six lines make: by the lower three and the upper three,
// each counted as a number (its bottom line 1, middle 2, top 4 when solid).
const HEAVEN = 7, LAKE = 3, FIRE = 5, THUNDER = 1, WIND = 6, WATER = 2, MOUNTAIN = 4, EARTH = 0;
const UPPER = [HEAVEN, THUNDER, WATER, MOUNTAIN, EARTH, WIND, FIRE, LAKE];
const NUMBERS: Record<number, number[]> = {
  [HEAVEN]: [1, 34, 5, 26, 11, 9, 14, 43],
  [THUNDER]: [25, 51, 3, 27, 24, 42, 21, 17],
  [WATER]: [6, 40, 29, 4, 7, 59, 64, 47],
  [MOUNTAIN]: [33, 62, 39, 52, 15, 53, 56, 31],
  [EARTH]: [12, 16, 8, 23, 2, 20, 35, 45],
  [WIND]: [44, 32, 48, 18, 46, 57, 50, 28],
  [FIRE]: [13, 55, 63, 22, 36, 37, 30, 49],
  [LAKE]: [10, 54, 60, 41, 19, 61, 38, 58],
};
const three = (solid: boolean[]) => solid.reduce((n, s, i) => n + (s ? 1 << i : 0), 0);

/** The hexagram of six lines, from the bottom up: solid or broken. */
export function hexagramOf(solid: boolean[]): Hexagram {
  const number = NUMBERS[three(solid.slice(0, 3))][UPPER.indexOf(three(solid.slice(3)))];
  return HEXAGRAMS[number - 1];
}

const PART_NAMES: Record<number, string> = { [HEAVEN]: "heaven", [LAKE]: "lake", [FIRE]: "fire", [THUNDER]: "thunder", [WIND]: "wind", [WATER]: "water", [MOUNTAIN]: "mountain", [EARTH]: "earth" };
/** The names of its two halves, the upper one first: "water", "fire". */
export const partsOf = (solid: boolean[]): string[] => [solid.slice(3), solid.slice(0, 3)].map((half) => PART_NAMES[three(half)]);

/** What it turns into when its moving lines change. */
export const changed = (lines: LineValue[]): boolean[] => lines.map((v) => isYang(v) !== isMoving(v));
