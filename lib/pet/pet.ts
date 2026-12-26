// The virtual pet: how it gets hungry, tired and happy. It never dies and
// never runs away. Whoever was gone for long finds it a little hungry and
// very glad.

import { below, type Random } from "../games/random";
import { FINDS, FOODS, FURS, KINDS, MARKS, thingOf, type Find, type Food, type Fur, type Kind, type Mark, type Slot, type ThingId } from "./things";

export type Needs = { tummy: number; fun: number; fresh: number; energy: number };
export type Page = { at: number; what: string };
export type Pet = Needs & {
  name: string;
  kind: Kind;
  fur: Fur;
  mark: Mark;
  /** Its favourite food. One has to find out. */
  likes: Food;
  born: number;
  /** Up to when its life has been worked out. */
  at: number;
  asleep: boolean;
  /** Grows with everything one does for it, and never gets less. */
  love: number;
  petals: number;
  owns: ThingId[];
  has: Partial<Record<Slot, ThingId>>;
  found: Find[];
  /** The day of the last visit's present, and when it was stroked last. */
  gift: string;
  stroked: number;
  /** For how many rounds of games it got petals on that day. */
  rounds: { day: string; n: number };
  /** When a bath and a game with the ball last brought petals. */
  paid: { bath: number; ball: number };
  diary: Page[];
};

export const MAX_NAME = 14;
const MINUTE = 60_000;
const STEP = 10 * MINUTE;
const HOUR = 60 * MINUTE;
/** Nothing falls below this: it's never really bad. */
const LEAST = 8;
const MAX_DIARY = 40;
const ROUNDS_A_DAY = 10;
/** A second after a bath it isn't quite as clean any more. That mustn't be
 *  worth another three petals. */
const PAID_EVERY = 2 * HOUR;

export const NEEDS = [
  { id: "tummy", name: "tummy" },
  { id: "fun", name: "fun" },
  { id: "fresh", name: "fresh" },
  { id: "energy", name: "energy" },
] as const;

/** What it needs to grow. */
export const STAGES = [
  { name: "tiny", love: 0 },
  { name: "little", love: 40 },
  { name: "grown", love: 150 },
] as const;
export const stageOf = (pet: Pet) => STAGES.findLastIndex((s) => pet.love >= s.love);

export const dayOf = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** The first day is day 1. */
export const daysOld = (pet: Pet, now: number) => {
  const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);
  return Math.max(1, Math.round((midnight(now) - midnight(pet.born)) / (24 * HOUR)) + 1);
};

export const cleanName = (v: string) => Array.from(v.replace(/\s+/g, " ").trim()).slice(0, MAX_NAME).join("");

export function adopt(who: { name: string; kind: Kind; fur: Fur; mark: Mark }, now: number, random: Random = Math.random): Pet {
  return {
    ...who,
    name: cleanName(who.name) || "mochi",
    likes: FOODS[below(FOODS.length, random)].id,
    born: now, at: now, asleep: false, love: 0, petals: 15,
    tummy: 55, fun: 60, fresh: 80, energy: 85,
    owns: [], has: {}, found: [], gift: dayOf(now), stroked: 0, rounds: { day: "", n: 0 }, paid: { bath: 0, ball: 0 },
    diary: [{ at: now, what: "home" }],
  };
}

const clamp = (n: number) => Math.min(100, Math.max(LEAST, n));
const wrote = (pet: Pet, at: number, what: string): Pet => ({ ...pet, diary: [...pet.diary, { at, what }].slice(-MAX_DIARY) });
/** More love; and now and then that means that it grows. */
function loved(pet: Pet, more: number, now: number): Pet {
  const next = { ...pet, love: pet.love + more };
  return stageOf(next) > stageOf(pet) ? wrote({ ...next, petals: next.petals + 20 }, now, `grew:${stageOf(next)}`) : next;
}

/** What has happened up to now. `alone`: nobody was there to see to the lamp,
 *  so it goes to bed and gets up by itself. */
export function pass(pet: Pet, now: number, hour: (at: number) => number = (at) => new Date(at).getHours()): Pet {
  // (A clock that was set back doesn't undo anything.)
  if (now <= pet.at) return now < pet.at - HOUR ? { ...pet, at: now } : pet;
  const alone = now - pet.at > 30 * MINUTE;
  // After a month nothing changes any more.
  let at = Math.max(pet.at, now - 30 * 24 * HOUR);
  let { tummy, fun, fresh, energy, asleep } = pet;
  while (at < now) {
    const part = Math.min(STEP, now - at) / STEP;
    at += STEP;
    if (alone) {
      const h = hour(at);
      const night = h >= 22 || h < 7;
      if (!asleep && (energy < 15 || night)) asleep = true;
      else if (asleep && energy >= 99 && !night) asleep = false;
    }
    if (asleep) {
      energy += 2.2 * part;
      tummy -= 0.35 * part;
      fresh -= 0.1 * part;
    } else {
      energy -= 1 * part;
      tummy -= 0.85 * part;
      fun -= 0.95 * part;
      fresh -= 0.45 * part;
    }
    [tummy, fun, fresh, energy] = [tummy, fun, fresh, energy].map(clamp);
  }
  return { ...pet, tummy, fun, fresh, energy, asleep, at: now };
}

export type Present = { petals: number; find: Find | null };

/** The first visit of a day: petals, and sometimes something it has found. */
export function present(pet: Pet, now: number, random: Random = Math.random): { pet: Pet; present: Present | null } {
  const today = dayOf(now);
  if (pet.gift === today || now < pet.born) return { pet, present: null };
  const left = FINDS.filter((f) => !pet.found.includes(f.id));
  const find = left.length ? left[below(left.length, random)].id : null;
  const petals = 10;
  let next = loved({ ...pet, gift: today, petals: pet.petals + petals, found: find ? [...pet.found, find] : pet.found }, 5, now);
  if (find) next = wrote(next, now, `found:${find}`);
  return { pet: next, present: { petals, find } };
}

/** What came of it. `why`: it didn't want to. `all`: now it's clean, or happy. */
export type Done = { pet: Pet; why?: "asleep" | "full" | "petals" | "clean" | "tired"; favourite?: boolean; all?: boolean; petals?: number };

/** Clean all over, or as happy as can be: three petals, every now and then. */
function rewarded(pet: Pet, what: keyof Pet["paid"], now: number): Done {
  if (Math.abs(now - pet.paid[what]) < PAID_EVERY) return { pet, all: true };
  return { pet: loved({ ...pet, petals: pet.petals + 3, paid: { ...pet.paid, [what]: now } }, 3, now), all: true, petals: 3 };
}

export function feed(pet: Pet, id: Food, now: number): Done {
  const food = FOODS.find((f) => f.id === id)!;
  if (pet.asleep) return { pet, why: "asleep" };
  if (pet.tummy > 92) return { pet, why: "full" };
  if (pet.petals < food.price) return { pet, why: "petals" };
  const favourite = pet.likes === id;
  // The first time one finds out, it's written down.
  const news = favourite && !pet.diary.some((d) => d.what.startsWith("likes:"));
  let next = loved({ ...pet, petals: pet.petals - food.price, tummy: clamp(pet.tummy + food.fills), fun: clamp(pet.fun + (favourite ? 15 : 3)) }, favourite ? 5 : 2, now);
  if (news) next = wrote(next, now, `likes:${id}`);
  return { pet: next, favourite };
}

/** `much`: how far the sponge went, 100 for a whole bath. */
export function wash(pet: Pet, much: number, now: number): Done {
  if (pet.asleep) return { pet, why: "asleep" };
  if (pet.fresh > 99) return { pet, why: "clean" };
  const next = { ...pet, fresh: clamp(pet.fresh + much) };
  return next.fresh < 100 ? { pet: next } : rewarded(next, "bath", now);
}
/** One catch of the toy. */
export function caught(pet: Pet, now: number): Done {
  if (pet.asleep) return { pet, why: "asleep" };
  if (pet.energy <= 14) return { pet, why: "tired" };
  const next = { ...pet, fun: clamp(pet.fun + 7), energy: clamp(pet.energy - 1.5) };
  return next.fun < 100 || pet.fun > 99 ? { pet: next } : rewarded(next, "ball", now);
}
/** A hand on its head. It counts every ten minutes, but it's always nice. */
export function stroke(pet: Pet, now: number): Pet {
  // (Also when a clock has been set back since.)
  if (Math.abs(now - pet.stroked) < 10 * MINUTE) return pet;
  return loved({ ...pet, stroked: now, fun: clamp(pet.fun + 4) }, 1, now);
}
export const lamp = (pet: Pet): Pet => ({ ...pet, asleep: !pet.asleep });

export function buy(pet: Pet, id: ThingId, now: number): Done {
  const thing = thingOf(id)!;
  if (pet.owns.includes(id)) return { pet: use(pet, id) };
  if (pet.petals < thing.price) return { pet, why: "petals" };
  const next = use({ ...pet, petals: pet.petals - thing.price, owns: [...pet.owns, id] }, id, true);
  return { pet: pet.owns.length ? next : wrote(next, now, `got:${id}`) };
}
/** Puts something on, or away again. */
export function use(pet: Pet, id: ThingId, on = pet.has[thingOf(id)!.slot] !== id): Pet {
  if (!pet.owns.includes(id)) return pet;
  const has = { ...pet.has };
  if (on) has[thingOf(id)!.slot] = id;
  else delete has[thingOf(id)!.slot];
  return { ...pet, has };
}

/** A round of a game: its share of the petals, up to ten times a day. */
export function played(pet: Pet, now: number): { pet: Pet; petals: number } {
  const day = dayOf(now);
  const n = pet.rounds.day === day ? pet.rounds.n : 0;
  if (n >= ROUNDS_A_DAY) return { pet, petals: 0 };
  return { pet: { ...pet, petals: pet.petals + 3, rounds: { day, n: n + 1 } }, petals: 3 };
}

export type Mood = "asleep" | "hungry" | "tired" | "grubby" | "bored" | "glad" | "fine";
export function moodOf(pet: Pet): Mood {
  if (pet.asleep) return "asleep";
  const low = ([["hungry", pet.tummy], ["tired", pet.energy], ["grubby", pet.fresh], ["bored", pet.fun]] as const).toSorted((a, b) => a[1] - b[1])[0];
  if (low[1] < 34) return low[0];
  return pet.tummy + pet.fun + pet.fresh + pet.energy > 300 ? "glad" : "fine";
}

/* ---- keeping it, and taking it along ---- */

const oneOf = <T extends string>(list: readonly { id: T }[], v: unknown): v is T => list.some((x) => x.id === v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Whatever was kept → a pet one can rely on, or none. */
export function readPet(v: unknown, now: number): Pet | null {
  const p = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const name = typeof p.name === "string" ? cleanName(p.name) : "";
  if (!name || !oneOf(KINDS, p.kind) || !oneOf(FURS, p.fur) || !finite(p.born)) return null;
  const need = (x: unknown) => clamp(finite(x) ? x : 60);
  const whole = (x: unknown, most = 1e6) => Math.min(most, Math.max(0, Math.floor(finite(x) ? x : 0)));
  const rows = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
  const born = Math.min(p.born, now);
  const owns = [...new Set(rows(p.owns).filter((id): id is ThingId => typeof id === "string" && !!thingOf(id)))];
  const has: Pet["has"] = {};
  for (const id of Object.values((p.has ?? {}) as Record<string, unknown>)) if (owns.includes(id as ThingId)) has[thingOf(id as string)!.slot] = id as ThingId;
  const rounds = (p.rounds ?? {}) as Record<string, unknown>;
  const paid = (p.paid ?? {}) as Record<string, unknown>;
  return {
    name, kind: p.kind, fur: p.fur, born, owns, has,
    mark: oneOf(MARKS, p.mark) ? p.mark : "plain",
    likes: oneOf(FOODS, p.likes) ? p.likes : "strawberry",
    at: finite(p.at) ? Math.max(born, Math.min(p.at, now)) : now,
    tummy: need(p.tummy), fun: need(p.fun), fresh: need(p.fresh), energy: need(p.energy),
    asleep: p.asleep === true,
    love: whole(p.love), petals: whole(p.petals, 9999),
    found: [...new Set(rows(p.found).filter((id): id is Find => oneOf(FINDS, id)))],
    gift: typeof p.gift === "string" ? p.gift.slice(0, 10) : "",
    stroked: finite(p.stroked) ? p.stroked : 0,
    rounds: { day: typeof rounds.day === "string" ? rounds.day.slice(0, 10) : "", n: whole(rounds.n, 99) },
    paid: { bath: finite(paid.bath) ? paid.bath : 0, ball: finite(paid.ball) ? paid.ball : 0 },
    diary: rows(p.diary)
      .flatMap((d) => {
        const page = (d ?? {}) as Record<string, unknown>;
        return finite(page.at) && typeof page.what === "string" && lineOf(page.what, "") ? [{ at: page.at, what: page.what }] : [];
      })
      .slice(-MAX_DIARY),
  };
}

/** The diary, in words. Empty for something that isn't known. */
export function lineOf(what: string, name: string): string {
  const [kind, id] = what.split(":");
  if (kind === "home") return `${name} moved in.`;
  if (kind === "grew") return id === "1" ? `${name} isn’t tiny any more.` : id === "2" ? `${name} is all grown up.` : "";
  if (kind === "likes") return FOODS.some((f) => f.id === id) ? `it’s official: ${name}’s favorite is ${FOODS.find((f) => f.id === id)!.name}.` : "";
  if (kind === "found") return FINDS.some((f) => f.id === id) ? `${name} came home with ${FINDS.find((f) => f.id === id)!.name}.` : "";
  if (kind === "got") return thingOf(id) ? `the first present: ${thingOf(id)!.name}.` : "";
  return "";
}

/** For a link that takes it to another phone or computer. All of it is in the
 *  part after "#", which no server ever gets to see. */
export function pack(pet: Pet): string {
  const bytes = new TextEncoder().encode(JSON.stringify({ ...pet, diary: pet.diary.slice(-20) }));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
export function unpack(text: string, now: number): Pet | null {
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    return readPet(JSON.parse(new TextDecoder().decode(bytes)), now);
  } catch {
    return null;
  }
}
