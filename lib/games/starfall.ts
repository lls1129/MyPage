// "starfall": a cat with a basket under a sky full of falling stars. All
// sizes are in units of a stage that is 400 wide and 500 high, whatever the
// screen; the picture is drawn in app/games/starfall/paint.ts.

import type { Random } from "./random";

export const WIDTH = 400;
export const HEIGHT = 500;
export const GROUND = 470;
/** Where the basket's rim is, and how far it reaches to either side. */
export const RIM = 372;
export const REACH = 37;
export const HEARTS = 3;

export type Kind = "star" | "bright" | "heart" | "rain";
export type Falling = { id: number; kind: Kind; x: number; y: number; speed: number; spin: number };
/** Something to show and to hear. */
export type Happening = { what: "caught" | "bright" | "heart" | "wet" | "missed" | "over"; x: number; y: number; points: number };

export type Fall = {
  cat: number;
  /** How fast the cat is walking, which way. */
  going: number;
  things: Falling[];
  time: number;
  score: number;
  hearts: number;
  /** Stars caught without letting one fall. */
  streak: number;
  /** Time until the next thing falls. */
  next: number;
  /** For a moment after the rain nothing can hurt. */
  safe: number;
  lastId: number;
  over: boolean;
};

export const startFall = (): Fall => ({ cat: WIDTH / 2, going: 0, things: [], time: 0, score: 0, hearts: HEARTS, streak: 0, next: 0.5, safe: 0, lastId: 0, over: false });

/** Every ten stars in a row count for more. */
export const timesFor = (streak: number) => Math.min(4, 1 + Math.floor(streak / 10));

/** It gets harder for a minute and a half, and then stays like that. */
const hardness = (time: number) => Math.min(1, time / 90);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** What a player wants: to be somewhere (finger, mouse), or to walk (keys). */
export type Wish = { to: number | null; walk: -1 | 0 | 1 };

const WALK = 430; // units per second
const RUN = 1500;

/** Moves everything on by a moment. Changes `fall`, and says what happened. */
export function step(fall: Fall, seconds: number, wish: Wish, random: Random = Math.random): Happening[] {
  if (fall.over) return [];
  const happened: Happening[] = [];
  fall.time += seconds;
  fall.safe = Math.max(0, fall.safe - seconds);

  const before = fall.cat;
  if (wish.walk) fall.cat += wish.walk * WALK * seconds;
  else if (wish.to !== null) fall.cat += Math.max(-RUN * seconds, Math.min(RUN * seconds, wish.to - fall.cat));
  fall.cat = Math.max(REACH, Math.min(WIDTH - REACH, fall.cat));
  fall.going = seconds ? (fall.cat - before) / seconds : 0;

  const h = hardness(fall.time);
  fall.next -= seconds;
  if (fall.next <= 0) {
    fall.next += mix(0.92, 0.36, h) * mix(0.75, 1.25, random());
    const luck = random();
    // (Nothing but stars at first, so that one can get to know the cat.)
    const rain = fall.time < 6 ? 0 : mix(0.14, 0.38, h);
    const kind: Kind = luck < rain ? "rain" : luck > 0.985 && fall.hearts < HEARTS ? "heart" : luck > 0.9 ? "bright" : "star";
    fall.things.push({
      id: ++fall.lastId,
      kind,
      x: mix(24, WIDTH - 24, random()),
      y: -24,
      speed: mix(125, 290, h) * mix(0.85, 1.15, random()) * (kind === "bright" ? 1.35 : kind === "rain" ? 1.1 : 1),
      spin: random() * 2 - 1,
    });
  }

  fall.things = fall.things.filter((t) => {
    const y = t.y;
    t.y += t.speed * seconds;
    if (y < RIM + 10 && t.y >= RIM && Math.abs(t.x - fall.cat) < REACH + 9) {
      if (t.kind === "rain") {
        if (fall.safe > 0) return false;
        fall.hearts -= 1;
        fall.streak = 0;
        fall.safe = 1.1;
        happened.push({ what: "wet", x: t.x, y: RIM, points: 0 });
        if (fall.hearts <= 0) {
          fall.over = true;
          happened.push({ what: "over", x: fall.cat, y: RIM, points: 0 });
        }
        return false;
      }
      if (t.kind === "heart") {
        fall.hearts = Math.min(HEARTS, fall.hearts + 1);
        happened.push({ what: "heart", x: t.x, y: RIM, points: 0 });
        return false;
      }
      fall.streak += 1;
      const points = (t.kind === "bright" ? 5 : 1) * timesFor(fall.streak);
      fall.score += points;
      happened.push({ what: t.kind === "bright" ? "bright" : "caught", x: t.x, y: RIM, points });
      return false;
    }
    if (t.y < GROUND) return true;
    if (t.kind === "star" || t.kind === "bright") {
      if (fall.streak >= 10) happened.push({ what: "missed", x: t.x, y: GROUND, points: 0 });
      fall.streak = 0;
    }
    return false;
  });
  return happened;
}
