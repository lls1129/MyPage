import { useEffect, useMemo, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { pinPositionAt } from "@/lib/pin-position";
import { MAPS } from "../surfaces";
import { approach } from "./pictures";

const END = -32768; // between two lines in the file

/** Lines on the ball, from pairs of numbers (180ths of a degree). */
function linesFrom(numbers: Int16Array): THREE.BufferGeometry {
  const points: number[] = [];
  let before: [number, number] | null = null;
  for (let i = 0; i < numbers.length; i += 2) {
    if (numbers[i] === END) {
      before = null;
      continue;
    }
    const here: [number, number] = [numbers[i] / 180, numbers[i + 1] / 180];
    if (before) {
      // Long lines in short steps, or they would dip below the ground.
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(here[0] - before[0]), Math.abs(here[1] - before[1])) / 2));
      for (let s = 0; s < steps; s++) {
        for (const t of [s / steps, (s + 1) / steps]) {
          points.push(...pinPositionAt(before[1] + (here[1] - before[1]) * t, before[0] + (here[0] - before[0]) * t).map((v) => v * 1.0012));
        }
      }
    }
    before = here;
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
}

/** Country borders, faintly, once one is close enough to wonder. */
export function Borders({ distance, close }: { distance: { current: number }; close: number }) {
  const [near, setNear] = useState(false);
  const [lines, setLines] = useState<[THREE.BufferGeometry, THREE.BufferGeometry] | null>(null);
  const [clear, unclear] = useMemo(() => [0, 0].map(() => new THREE.LineBasicMaterial({ color: "#E9E4FF", transparent: true, opacity: 0, depthWrite: false })), []);
  const shown = useMemo(() => ({ value: 0 }), []);
  useFrame((_, seconds) => {
    const wanted = distance.current < close + 0.1;
    if (wanted && !near) setNear(true);
    approach(shown, wanted && lines ? 1 : 0, Math.min(seconds, 0.2));
    clear.opacity = shown.value * 0.34;
    unclear.opacity = shown.value * 0.14; // disputed, or nobody has drawn it exactly
  });
  useEffect(() => {
    if (!near) return;
    let stopped = false;
    fetch(MAPS.borders)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((data) => {
        if (stopped) return;
        const all = new Int16Array(data);
        const until = 2 + (all[0] + all[1] * 32768) * 2;
        setLines([linesFrom(all.subarray(2, until)), linesFrom(all.subarray(until))]);
      })
      .catch(() => {}); // it is a globe without borders, then
    return () => {
      stopped = true;
    };
  }, [near]);
  if (!lines) return null;
  return (
    <>
      <lineSegments geometry={lines[0]} material={clear} raycast={() => null} renderOrder={1} />
      <lineSegments geometry={lines[1]} material={unclear} raycast={() => null} renderOrder={1} />
    </>
  );
}
