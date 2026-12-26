"use client";

// Photos for the card game that nobody can mix up. Some are on the site more
// than once, or in several versions: only one of those may be in a game.

import { optimizedSrc } from "@/lib/image-url";
import type { GamePhoto } from "@/lib/games/photos";

export type Look = {
  /** 8 × 8 dots of red, green and blue. */
  colours: number[];
  /** Where it gets brighter from left to right. */
  shape: boolean[];
};

/** Whether two pictures look the same, or nearly. */
export function alike(a: Look, b: Look): boolean {
  const colours = a.colours.reduce((sum, c, i) => sum + Math.abs(c - b.colours[i]), 0) / a.colours.length;
  const shape = a.shape.filter((s, i) => s !== b.shape[i]).length;
  return colours < 13 || (colours < 45 && shape <= 6);
}

function lookOf(img: HTMLImageElement): Look {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [9, 8];
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  // The same middle square that the card shows.
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  c.imageSmoothingQuality = "high";
  c.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 9, 8);
  const dots = c.getImageData(0, 0, 9, 8).data;
  const light = (i: number) => dots[i * 4] * 0.3 + dots[i * 4 + 1] * 0.6 + dots[i * 4 + 2] * 0.1;
  return {
    colours: [...dots].filter((_, i) => i % 4 !== 3),
    shape: Array.from({ length: 64 }, (_, i) => light(Math.floor(i / 8) * 9 + (i % 8)) < light(Math.floor(i / 8) * 9 + (i % 8) + 1)),
  };
}

const PATIENCE = 9000;
const load = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
    setTimeout(() => done(null), PATIENCE);
  });

export type CardPhoto = { src: string; name: string };

/** Up to `count` photos that look different, as small pictures that are
 *  loaded already. Fewer when there aren't enough. */
export async function differentPhotos(photos: GamePhoto[], count: number, width: number): Promise<CardPhoto[]> {
  const found: (CardPhoto & { look: Look })[] = [];
  for (let from = 0; from < photos.length && found.length < count; ) {
    const some = photos.slice(from, from + Math.max(4, count - found.length));
    from += some.length;
    const began = Date.now();
    const loaded = await Promise.all(some.map(async (p) => ({ photo: p, img: await load(optimizedSrc(p.src, width)) })));
    for (const { photo, img } of loaded) {
      if (!img || found.length === count) continue;
      try {
        const look = lookOf(img);
        if (!found.some((f) => alike(f.look, look))) found.push({ src: img.src, name: photo.name, look });
      } catch {
        // A picture that can't be looked at isn't used.
      }
    }
    // Hardly any connection: better to begin with drawings than to wait on.
    if (Date.now() - began > PATIENCE - 500) break;
  }
  return found.map(({ src, name }) => ({ src, name }));
}
