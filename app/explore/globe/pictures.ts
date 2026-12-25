import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

/** Maps are either pictures, or one value per point (clouds, city lights…). */
export type Kind = "picture" | "values";

/** The finest filter makes the edges of the globe crisp. Computers that have to
 *  draw without a graphics chip are better off without it. */
export const FILTER = { finest: 8 };

async function load(src: string, kind: Kind): Promise<THREE.Texture> {
  const image = new Image();
  image.src = src;
  await image.decode(); // off the main thread, so the page doesn't stutter
  const texture = new THREE.Texture(image);
  if (kind === "picture") texture.colorSpace = THREE.SRGBColorSpace;
  else texture.format = THREE.RedFormat; // a quarter of the memory
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = FILTER.finest;
  texture.needsUpdate = true;
  return texture;
}

function onePoint(colour: [number, number, number], kind: Kind): THREE.DataTexture {
  const texture = new THREE.DataTexture(Uint8Array.from([...colour, 255]), 1, 1);
  if (kind === "picture") texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
/** What a map is before its picture has come. */
export const DARK = onePoint([0, 0, 0], "values");
export const EVEN = onePoint([128, 128, 128], "values");
/** What a globe is before its picture has come: water everywhere, or dust. */
export const SEA = onePoint([48, 66, 146], "picture");
export const DUST = onePoint([153, 151, 145], "picture");

const wait = (seconds: number) => new Promise((r) => setTimeout(r, seconds * 1000));

/**
 * Loads pictures of the same thing one after another, each sharper than the
 * one before, and gives back the best one so far. Each is tried a few times
 * because a phone's connection comes and goes. Nothing is loaded while
 * `wanted` is false, and nothing is loaded twice.
 */
export function useSharper(steps: string[], kind: Kind, wanted = true): THREE.Texture | null {
  const [best, setBest] = useState<THREE.Texture | null>(null);
  const done = useRef(0);
  const all = steps.join("\n");
  useEffect(() => {
    if (!wanted) return;
    let stopped = false;
    (async () => {
      for (const [i, src] of all.split("\n").entries()) {
        if (i < done.current) continue;
        for (const seconds of [0, 5, 30]) {
          await wait(seconds);
          if (stopped) return;
          const texture = await load(src, kind).catch(() => null);
          if (stopped) return texture?.dispose();
          if (!texture) continue;
          done.current = i + 1;
          setBest((before) => {
            // The one before fades out first.
            if (before) setTimeout(() => before.dispose(), 1500);
            return texture;
          });
          break;
        }
      }
    })();
    return () => {
      stopped = true;
    };
  }, [all, kind, wanted]);
  return best;
}

type Uniform<T> = { value: T };

/** Two pictures in a shader, of which the new one fades in over the old one. */
export class Fading {
  before: Uniform<THREE.Texture>;
  now: Uniform<THREE.Texture>;
  fade: Uniform<number> = { value: 1 };
  constructor(first: THREE.Texture) {
    this.before = { value: first };
    this.now = { value: first };
  }
  show(texture: THREE.Texture) {
    if (texture === this.now.value) return;
    this.before.value = this.now.value;
    this.now.value = texture;
    this.fade.value = 0;
  }
  step(seconds: number) {
    if (this.fade.value < 1) this.fade.value = Math.min(1, this.fade.value + seconds * 2);
  }
}

/** Moves a value toward another, about as fast at any frame rate. */
export function approach(uniform: Uniform<number>, to: number, seconds: number, pace = 3) {
  const step = 1 - Math.exp(-pace * seconds);
  uniform.value = Math.abs(to - uniform.value) < 0.002 ? to : uniform.value + (to - uniform.value) * step;
}
