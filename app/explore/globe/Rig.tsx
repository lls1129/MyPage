import { useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { PinPosition } from "@/lib/pin-position";
import { FILTER } from "./pictures";
import type { Stage } from "./stage";

/** Whether there is no graphics chip, so that the processor does its work. */
function drawsByItself(gl: THREE.WebGLRenderer): boolean {
  const context = gl.getContext();
  const names = context.getExtension("WEBGL_debug_renderer_info");
  return /swiftshader|llvmpipe|software|basic render/i.test(String(context.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : context.RENDERER)));
}

/** Moves the camera: by hand, in flight, and slowly by itself. */
export function Rig({
  stage,
  start,
  turning,
  speed,
  onCoarser,
}: {
  stage: Stage;
  start: PinPosition;
  turning: boolean;
  speed: number;
  /** How many pixels per point this device can manage. */
  onCoarser: (dpr: number) => void;
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);

  useEffect(() => {
    const canvas = gl.domElement;
    stage.camera = camera;
    stage.canvas = canvas;
    camera.position.set(start[0], start[1], start[2]).multiplyScalar(stage.fit);
    camera.lookAt(0, 0, 0);
    const controls = new OrbitControls(camera, canvas);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.zoomSpeed = 0.7;
    controls.autoRotateSpeed = 0.35;
    stage.controls = controls;
    const grab = () => stage.grab();
    controls.addEventListener("start", grab);
    return () => {
      controls.removeEventListener("start", grab);
      controls.dispose();
      stage.controls = null;
      stage.camera = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, camera, gl]);

  useEffect(() => {
    stage.resize(size.width, size.height);
    stage.ready();
  }, [stage, size.width, size.height]);

  // A device that can't keep up gets a coarser picture rather than a stutter.
  useEffect(() => {
    let [frames, began, busy] = [0, performance.now(), 0];
    let dpr = gl.getPixelRatio();
    if (drawsByItself(gl)) {
      FILTER.finest = 1;
      onCoarser((dpr = 0.6));
    }
    const timer = setInterval(() => {
      const now = performance.now();
      const drawn = gl.info.render.frame - frames;
      const pace = (now - began) / Math.max(1, drawn);
      [frames, began] = [gl.info.render.frame, now];
      busy = drawn > 0 && pace > 45 && !document.hidden ? busy + 1 : 0;
      if (busy < 2 || dpr <= 0.75) return;
      busy = 0;
      dpr = Math.max(0.75, dpr * 0.7);
      onCoarser(dpr);
    }, 1200);
    return () => clearInterval(timer);
  }, [gl, onCoarser]);

  useFrame((_, seconds) => {
    const controls = stage.controls;
    if (!controls) return;
    const now = performance.now();
    if (stage.flight) {
      stage.move(now);
    } else {
      const above = stage.distance.current - 1;
      controls.minDistance = stage.nearest;
      controls.maxDistance = stage.farthest;
      // As fast over the ground up close as from far away.
      controls.rotateSpeed = speed * Math.max(0.05, Math.min(1, above / (stage.fit - 1)));
      // No gliding on for somebody who prefers less motion. It lasts a number
      // of frames, which takes many seconds on a slow device.
      controls.enableDamping = !stage.calm;
      controls.autoRotate = turning && !stage.calm && now - stage.touched > 2500 && above > (stage.fit - 1) * 0.6;
      controls.update(Math.min(seconds, 0.1));
    }
    stage.arrange();
  }, -1);
  return null;
}
