import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { earthOverMoon, moonOverEarth, starTurn, type Overhead } from "@/lib/astronomy/overhead";
import { pinPositionAt } from "@/lib/pin-position";
import type { PinBody } from "@/lib/supabase/pins";
import { MAPS, SURFACES } from "../surfaces";
import type { Light } from "./bodies";
import { DARK, approach, useSharper } from "./pictures";
import { BALL, FAR_BALL, SKY, SKY_BALL, STAR, STAR_POINT } from "./shaders";

export const toward = ({ lat, lon }: Overhead) => new THREE.Vector3(...pinPositionAt(lat, lon));

/** How the stars stand over a globe right now. */
export function starsOver(body: PinBody, at: Date): THREE.Quaternion {
  const { tilt, turn } = starTurn(body, at);
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, 0, "YXZ"));
}

/** The real sky behind the globe: 2,900 stars in their places, the Milky Way
 *  and the Sun. `turn` says how the stars stand over the globe. */
export function Sky({ light, turn, calm }: { light: Light; turn: { current: THREE.Quaternion }; calm: boolean }) {
  const milky = useSharper([MAPS.milkyWay], "values");
  const stars = useStars();
  const points = useRef<THREE.Points>(null);
  const sky = useMemo(
    () => ({ milky: { value: DARK as THREE.Texture }, milkyAmount: { value: 0 }, toStars: { value: new THREE.Matrix3() }, ...light }),
    [light]
  );
  const shine = useMemo(() => ({ dots: { value: 1 }, time: { value: 0 }, twinkle: { value: 0 } }), []);
  useEffect(() => {
    if (!milky) return;
    milky.generateMipmaps = false; // or there is a seam where the map begins
    milky.minFilter = THREE.LinearFilter;
    milky.needsUpdate = true;
    sky.milky.value = milky;
  }, [milky, sky]);

  useFrame(({ viewport }, seconds) => {
    approach(sky.milkyAmount, milky ? 1 : 0, Math.min(seconds, 0.2), 1.5);
    MATRIX.makeRotationFromQuaternion(BACK.copy(turn.current).invert());
    sky.toStars.value.setFromMatrix4(MATRIX);
    points.current?.quaternion.copy(turn.current);
    shine.dots.value = viewport.dpr;
    shine.twinkle.value = calm ? 0 : 1;
    if (!calm) shine.time.value += Math.min(seconds, 0.2);
  });
  return (
    <>
      <mesh raycast={() => null} renderOrder={-3} frustumCulled={false}>
        <sphereGeometry args={[10, 32, 16]} />
        <shaderMaterial args={[{ uniforms: sky, vertexShader: SKY_BALL, fragmentShader: SKY }]} side={THREE.BackSide} depthWrite={false} depthTest={false} />
      </mesh>
      {stars ? (
        <points ref={points} geometry={stars} raycast={() => null} renderOrder={-2} frustumCulled={false}>
          <shaderMaterial
            args={[{ uniforms: shine, vertexShader: STAR_POINT, fragmentShader: STAR }]}
            blending={THREE.AdditiveBlending}
            transparent
            depthWrite={false}
          />
        </points>
      ) : null}
    </>
  );
}
const MATRIX = new THREE.Matrix4();
const BACK = new THREE.Quaternion();

// Colours of stars, from hot to cool (their "B−V").
const TINTS: [number, number, number, number][] = [
  [-0.4, 0.62, 0.72, 1],
  [0, 0.8, 0.86, 1],
  [0.5, 1, 0.96, 0.93],
  [1, 1, 0.83, 0.68],
  [1.6, 1, 0.68, 0.5],
];
function tintOf(bv: number): [number, number, number] {
  const i = Math.max(1, TINTS.findIndex(([at]) => at >= bv));
  const [a, b] = [TINTS[i - 1], TINTS[i]];
  const t = Math.max(0, Math.min(1, (bv - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t) as [number, number, number];
}

/** The file has six bytes per star: right ascension, declination, brightness, colour. */
function useStars(): THREE.BufferGeometry | null {
  const [geometry, setGeometry] = useState<THREE.BufferGeometry | null>(null);
  useEffect(() => {
    let stopped = false;
    let mine: THREE.BufferGeometry | null = null;
    fetch(MAPS.stars)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((data) => {
        if (stopped) return;
        const view = new DataView(data);
        const n = Math.floor(data.byteLength / 6);
        const [places, magnitudes, tints] = [new Float32Array(n * 3), new Float32Array(n), new Float32Array(n * 3)];
        for (let i = 0; i < n; i++) {
          const ra = (view.getUint16(i * 6, true) / 65535) * 360;
          const dec = (view.getInt16(i * 6 + 2, true) / 32767) * 90;
          places.set(pinPositionAt(dec, ra).map((v) => v * 9), i * 3);
          magnitudes[i] = view.getUint8(i * 6 + 4) / 30 - 2;
          tints.set(tintOf(view.getUint8(i * 6 + 5) / 100 - 0.4), i * 3);
        }
        mine = new THREE.BufferGeometry();
        mine.setAttribute("position", new THREE.BufferAttribute(places, 3));
        mine.setAttribute("magnitude", new THREE.BufferAttribute(magnitudes, 1));
        mine.setAttribute("tint", new THREE.BufferAttribute(tints, 3));
        setGeometry(mine);
      })
      .catch(() => {}); // then it is a night without stars
    return () => {
      stopped = true;
      mine?.dispose();
    };
  }, []);
  return geometry;
}

/** The Moon in the Earth's sky and the Earth in the Moon's: where they really
 *  are, about twice as big as they really look. */
export function Companion({ of: body, light }: { of: PinBody; light: Light }) {
  const map = useSharper([SURFACES[body === "earth" ? "moon" : "earth"][0]], "picture");
  const at = useMemo(() => {
    const now = new Date();
    return toward(body === "earth" ? moonOverEarth(now) : earthOverMoon(now)).multiplyScalar(30);
  }, [body]);
  const uniforms = useMemo(() => ({ map: { value: DARK as THREE.Texture }, ...light }), [light]);
  useEffect(() => {
    if (map) uniforms.map.value = map;
  }, [map, uniforms]);
  if (!map) return null;
  return (
    <mesh position={at} scale={body === "earth" ? 0.32 : 0.95} raycast={() => null} renderOrder={-1}>
      <sphereGeometry args={[1, 32, 24]} />
      <shaderMaterial args={[{ uniforms, vertexShader: BALL, fragmentShader: FAR_BALL }]} />
    </mesh>
  );
}
