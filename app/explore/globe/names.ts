import { pinPositionAt, type PinPosition } from "@/lib/pin-position";
import type { PinBody } from "@/lib/supabase/pins";
import { MAPS } from "../surfaces";

/**
 * Names on the globe: countries, seas and cities that show up as one comes
 * closer, and the Moon's seas and craters. `from` says how close: how many
 * pixels wide one radian of the ground must be.
 */
type Name = { text: string; at: PinPosition; look: string; wide: number; high: number; from: number; dot: boolean };

const SEA = "font-script text-[17px] leading-none text-[#cfd4ff]/75";
const LAND = "text-[10px] font-bold uppercase leading-none tracking-[0.09em] text-cream/90";
const TOWN = "text-[11px] font-semibold leading-none text-cream/90";

const name = (text: string, lat: number, lon: number, look: string, from: number, dot = false): Name => ({
  text,
  at: pinPositionAt(lat, lon),
  look,
  from,
  dot,
  wide: text.length * (look === LAND ? 7.8 : look === SEA ? 7 : 6.2) + (dot ? 9 : 0),
  high: look === SEA ? 17 : 11,
});

type Places = { countries: [string, number, number, number][]; cities: [string, number, number, number][]; seas: [string, number, number, number][] };
const LAND_FROM = [0, 0, 640, 820, 1150, 1600, 2100];
const TOWN_FROM = [900, 1250, 1650, 2100, 2600];

async function earthNames(): Promise<Name[]> {
  const { countries, cities, seas }: Places = await fetch(MAPS.names).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
  return [
    ...seas.filter((s) => s[3] === 0).map(([text, lat, lon]) => name(text, lat, lon, SEA, 640)),
    ...countries.map(([text, lat, lon, rank]) => name(text, lat, lon, LAND, LAND_FROM[rank])),
    ...seas.filter((s) => s[3] > 0).map(([text, lat, lon]) => name(text, lat, lon, SEA, 1000)),
    ...cities.map(([text, lat, lon, rank]) => name(text, lat, lon, TOWN, TOWN_FROM[rank], true)),
  ];
}

async function moonNames(): Promise<Name[]> {
  const { LUNAR_FEATURES } = await import("@/lib/astronomy/lunar-features");
  return [...LUNAR_FEATURES]
    .sort((a, b) => b.size - a.size)
    .map((f) => {
      const wide = f.type === "mare" || f.type === "basin" || f.type === "mountains";
      const from = f.type === "landing site" ? 900 : f.size > 500 ? 200 : f.size > 220 ? 500 : f.size > 80 ? 800 : 1300;
      return name(f.type === "mare" ? f.name.toLowerCase() : f.name, f.lat, f.lon, wide ? SEA : TOWN, from, !wide);
    });
}

const lists: Partial<Record<PinBody, Promise<Name[]>>> = {};
export const loadNames = (body: PinBody) =>
  (lists[body] ??= (body === "moon" ? moonNames() : earthNames()).catch(() => {
    delete lists[body]; // tried again the next time
    return [];
  }));

type Find = (at: PinPosition) => { x: number; y: number; front: number };
type Box = [left: number, top: number, right: number, bottom: number];
const MOST = 34;

/** Shows the names that have room, without asking React each time. */
export class Names {
  private shown = new Map<Name, HTMLSpanElement>();
  private list: Name[] = [];
  private chosenAt = -Infinity;

  constructor(private box: HTMLElement) {}

  use(list: Name[]) {
    this.list = list;
    this.chosenAt = -Infinity;
  }

  arrange(find: Find, scale: number, width: number, height: number, pins: Box[]) {
    const now = performance.now();
    if (now - this.chosenAt > 220) {
      this.chosenAt = now;
      this.choose(find, scale, width, height, pins);
    }
    for (const [n, node] of this.shown) {
      const { x, y, front } = find(n.at);
      node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      if (front < 0.06) node.style.opacity = "0";
    }
  }

  /** The most important ones first, and none on top of another or of a pin. */
  private choose(find: Find, scale: number, width: number, height: number, pins: Box[]) {
    const taken = [...pins];
    const next = new Set<Name>();
    for (const n of this.list) {
      if (next.size >= MOST) break;
      if (scale < n.from) continue;
      const { x, y, front } = find(n.at);
      if (front < 0.16 || x < 12 || x > width - 12 || y < 12 || y > height - 12) continue;
      const left = n.dot ? x - 3 : x - n.wide / 2;
      const spot: Box = [left - 5, y - n.high / 2 - 4, left + n.wide + 5, y + n.high / 2 + 4];
      if (spot[0] < 0 || spot[2] > width) continue;
      if (taken.some((t) => t[0] < spot[2] && t[2] > spot[0] && t[1] < spot[3] && t[3] > spot[1])) continue;
      taken.push(spot);
      next.add(n);
    }
    for (const [n, node] of this.shown) {
      if (next.has(n)) continue;
      this.shown.delete(n);
      node.style.opacity = "0";
      setTimeout(() => node.remove(), 400);
    }
    for (const n of next) {
      const known = this.shown.get(n);
      if (known) {
        known.style.opacity = "1";
        continue;
      }
      const node = document.createElement("span");
      node.className = "absolute left-0 top-0 whitespace-nowrap transition-opacity duration-300 [text-shadow:0_0_3px_rgba(10,8,38,.95),0_1px_6px_rgba(10,8,38,.8)] " + n.look;
      node.style.opacity = "0";
      const text = document.createElement("span");
      text.className = n.dot ? "absolute left-1.5 -translate-y-1/2" : "absolute -translate-x-1/2 -translate-y-1/2";
      text.textContent = n.text;
      node.append(text);
      if (n.dot) {
        const dot = document.createElement("span");
        dot.className = "absolute -left-0.5 -top-0.5 h-1 w-1 rounded-full bg-cream/90";
        node.append(dot);
      }
      this.box.append(node);
      this.shown.set(n, node);
      requestAnimationFrame(() => (node.style.opacity = "1"));
    }
  }

  clear() {
    for (const node of this.shown.values()) node.remove();
    this.shown.clear();
    this.list = [];
  }
}
