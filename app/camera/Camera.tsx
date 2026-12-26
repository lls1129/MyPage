"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { LOUD, QUIET, ROUND, useCalm } from "../games/Frame";
import type { Engine } from "@/lib/camera/engine";
import { leave } from "@/lib/camera/handoff";
import { BEHINDS, FRAMES, LOOKS, needsFace, NOTHING, TOUCHES, WEARS, type Choices } from "@/lib/camera/looks";
import { isHeicFile, isImageFile, isTiffFile, toWebSafeImage } from "@/lib/upload-utils";
import type { Part } from "./Panel";

// (Comes along with the camera, not with the page.)
const choicesPanel = () => import("./Panel").then((m) => m.Panel);
const Panel = dynamic(choicesPanel, { ssr: false });

type Stage = "closed" | "opening" | "live" | "photo";
type Taken = { url: string; file: File };

const WAITS = [0, 3, 10];

/** What went wrong, in words that help. */
function why(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError") return "your browser keeps the camera closed for this page. you can allow it in the browser’s settings for this site, or use a photo.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "there’s no camera here. a photo works just as well.";
  if (name === "NotReadableError" || name === "AbortError") return "another app is using the camera right now. close it there, then try again.";
  return "the camera didn’t open. try again, or use a photo.";
}

/** A photo as large as we can use it, the right way up. */
async function asCanvas(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(await toWebSafeImage(file));
  try {
    const k = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * k);
    canvas.height = Math.round(bitmap.height * k);
    const c = canvas.getContext("2d")!;
    c.imageSmoothingQuality = "high";
    c.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

export function Camera({ canKeep, drawing }: { canKeep: boolean; drawing: React.ReactNode }) {
  const router = useRouter();
  const calm = useCalm();
  const [stage, setStage] = useState<Stage>("closed");
  const [choices, setChoices] = useState<Choices>(NOTHING);
  const [part, setPart] = useState<Part>("wear");
  const [front, setFront] = useState(true);
  const [two, setTwo] = useState(false);
  const [wait, setWait] = useState(0);
  const [count, setCount] = useState(0);
  const [taken, setTaken] = useState<Taken | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  const [nobody, setNobody] = useState(false);
  /** Goes up when there's a new picture to show the themes on. */
  const [fresh, setFresh] = useState(0);

  const screen = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const engine = useRef<Engine | null>(null);
  const stream = useRef<MediaStream | null>(null);
  /** Goes up with each camera or photo that's asked for: only the last counts. */
  const asked = useRef(0);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  /** The part that draws is only fetched when somebody wants a picture. */
  const ready = useCallback(async () => {
    if (engine.current && !engine.current.lost) return engine.current;
    const [{ Engine }] = await Promise.all([import("@/lib/camera/engine"), choicesPanel()]);
    engine.current ??= Engine.make(screen.current!);
    if (engine.current?.lost) engine.current = Engine.make(screen.current!);
    if (!engine.current) throw new Error("no graphics");
    engine.current.onWait = (waiting, failed) => {
      setFetching(waiting);
      if (failed) setTrouble("the part that finds faces couldn’t be fetched. check the connection and choose it again.");
    };
    return engine.current;
  }, []);

  const open = useCallback(
    async (facing: boolean) => {
      const mine = ++asked.current;
      setTrouble(null);
      setTaken(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setStage("closed");
        return setTrouble("this browser doesn’t hand over the camera. open the page in Safari or Chrome, or use a photo.");
      }
      setStage((s) => (s === "live" ? s : "opening"));
      stop();
      try {
        const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing ? "user" : "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
        const el = video.current;
        if (mine !== asked.current || !el) return got.getTracks().forEach((t) => t.stop());
        stream.current = got;
        el.srcObject = got;
        await el.play();
        const e = await ready();
        if (mine !== asked.current) return;
        const track = got.getVideoTracks()[0];
        // (A laptop's camera doesn't say where it looks. It's the front.)
        const mirror = (track.getSettings().facingMode ?? (facing ? "user" : "environment")) !== "environment";
        e.setSource({ image: el, live: true, mirror });
        track.addEventListener("ended", () => mine === asked.current && (stop(), setStage("closed"), setTrouble("the camera was closed.")));
        setStage("live");
        setTimeout(() => mine === asked.current && setFresh((n) => n + 1), 700);
        navigator.mediaDevices.enumerateDevices().then((all) => setTwo(all.filter((d) => d.kind === "videoinput").length > 1), () => {});
      } catch (e) {
        if (mine !== asked.current) return;
        stop();
        setStage("closed");
        setTrouble(e instanceof Error && e.message === "no graphics" ? "this browser can’t draw the effects. a newer one can." : why(e));
      }
    },
    [ready, stop]
  );

  async function usePhoto(file: File | undefined) {
    if (!file) return;
    const mine = ++asked.current;
    setTrouble(null);
    setTaken(null);
    if (!isImageFile(file)) return setTrouble("that isn’t a photo.");
    const before = stage;
    if (isHeicFile(file) || isTiffFile(file)) setFetching(true);
    try {
      const [canvas, e] = [await asCanvas(file), await ready()];
      if (mine !== asked.current) return;
      stop();
      e.setSource({ image: canvas, live: false, mirror: false });
      setStage("photo");
      setFresh((n) => n + 1);
    } catch {
      if (mine === asked.current) setTrouble(before === "live" ? "that photo couldn’t be opened. the camera is still on." : "that photo couldn’t be opened.");
    } finally {
      setFetching(false);
    }
  }

  // The choices go to whoever draws.
  useEffect(() => {
    if (!engine.current) return;
    engine.current.choices = choices;
    engine.current.still = calm;
  }, [choices, calm, stage]);

  // Drawing, as long as there's something to see.
  const showing = (stage === "live" || stage === "photo") && !taken;
  useEffect(() => {
    if (!showing) return;
    let id = 0;
    let last = 0;
    const step = (now: number) => {
      id = requestAnimationFrame(step);
      if (now - last < 30) return;
      last = now;
      try {
        engine.current?.draw(now);
      } catch (e) {
        console.warn("camera:", e);
      }
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [showing]);

  // Nobody there who could wear it?
  const wants = needsFace(choices) && showing && !fetching;
  useEffect(() => {
    if (!wants) return;
    let empty = 0;
    const t = setInterval(() => {
      empty = engine.current?.faces.length ? 0 : empty + 1;
      setNobody(empty > 4);
    }, 350);
    return () => {
      clearInterval(t);
      setNobody(false);
    };
  }, [wants, choices.wear, choices.touch]);

  // The camera is off when nobody looks at the page, and on again afterwards.
  useEffect(() => {
    if (stage !== "live") return;
    let off = false;
    const look = () => {
      if (document.hidden) {
        off = true;
        stop();
      } else if (off) {
        off = false;
        if (!taken) open(front);
      }
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [stage, front, taken, open, stop]);

  useEffect(
    () => () => {
      asked.current++;
      stop();
      engine.current?.end();
      engine.current = null;
    },
    [stop]
  );
  useEffect(() => () => void (taken && URL.revokeObjectURL(taken.url)), [taken]);

  const shoot = useCallback(async () => {
    const e = engine.current;
    if (!e) return;
    try {
      const blob = await e.shoot(performance.now());
      const now = new Date();
      const two = (n: number) => String(n).padStart(2, "0");
      const name = `my-world-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.jpg`;
      const file = new File([blob], name, { type: "image/jpeg", lastModified: now.getTime() });
      setTaken({ url: URL.createObjectURL(file), file });
    } catch {
      setTrouble("that picture didn’t work out. try once more.");
    }
  }, []);

  // Counting down.
  useEffect(() => {
    if (!count) return;
    const t = setTimeout(() => {
      setCount(count - 1);
      if (count === 1) shoot();
    }, 1000);
    return () => clearTimeout(t);
  }, [count, shoot]);

  const again = () => {
    setTaken(null);
    // (It was switched off if the page was away in the meantime.)
    if (stage === "live" && !stream.current) open(front);
  };

  async function save({ file, url }: Taken) {
    // On a phone the picture goes to the photos through the sheet for sharing.
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
      try {
        return await navigator.share({ files: [file] });
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
  }

  const change = (some: Partial<Choices>) => {
    setTrouble(null);
    setChoices((c) => ({ ...c, ...some }));
  };
  const name = <T extends { id: string; name: string }>(list: readonly T[], id: string) => list.find((x) => x.id === id)!.name;
  const worn = [
    choices.wear !== "none" && name(WEARS, choices.wear),
    choices.touch !== "none" && name(TOUCHES, choices.touch),
    choices.look !== "plain" && name(LOOKS, choices.look),
    choices.behind !== "same" && name(BEHINDS, choices.behind),
    choices.frame !== "none" && name(FRAMES, choices.frame),
  ].filter(Boolean);

  return (
    <section data-camera={taken ? "taken" : stage} className="grid grid-cols-1 gap-x-10 gap-y-4 wide:grid-cols-[minmax(0,1fr)_minmax(260px,340px)] wide:grid-rows-[auto_1fr]">
      {/* On a phone it makes room once there's a picture. */}
      <header className={`wide:col-start-2 ${stage === "live" || stage === "photo" ? "sr-only wide:not-sr-only" : ""}`}>
        <p className="label text-lavender-600">camera ✦</p>
        <h1 className="mt-1 font-script text-[36px] leading-none text-pink-600 wide:text-[44px]">say cheese</h1>
        {stage === "closed" || stage === "opening" ? (
          <p className="mt-2 max-w-prose text-sm text-ink/80">ears for a selfie, softer skin, a starry sky over a castle, a postcard from where you are. for people and for places.</p>
        ) : null}
      </header>

      <div className="flex min-w-0 flex-col items-center gap-3 wide:col-start-1 wide:row-span-2 wide:row-start-1">
        <video ref={video} playsInline muted aria-hidden tabIndex={-1} className="pointer-events-none absolute h-px w-px opacity-0" />
        <input
          ref={picker}
          type="file"
          accept="image/*,.heic,.heif"
          aria-label="choose a photo"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            usePhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <div className={`relative flex w-full items-center justify-center ${stage === "closed" || stage === "opening" ? "" : "min-h-[40svh]"}`}>
          {stage === "closed" || stage === "opening" ? (
            <div className="flex w-full flex-col items-center gap-4 rounded-lg border-2 border-dashed border-pink-200 bg-white px-6 py-8 text-center shadow-soft wide:min-h-[430px] wide:justify-center">
              <div className="w-[170px]">{drawing}</div>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => open(front)} disabled={stage === "opening"} className={`${LOUD} disabled:opacity-60`}>
                  <Icon name="camera" /> {stage === "opening" ? "opening…" : "open the camera"}
                </button>
                <button type="button" onClick={() => picker.current?.click()} className={QUIET}>
                  <Icon name="album" /> use a photo
                </button>
              </div>
              <p className="max-w-[34ch] text-xs leading-relaxed text-ink/70">
                <span aria-hidden>♡</span> only you see this. the pictures stay on your device, and nothing is sent anywhere.
              </p>
            </div>
          ) : null}
          <canvas ref={screen} role="img" aria-label={`${stage === "photo" ? "your photo" : "what the camera sees"}${worn.length ? `, with ${worn.join(", ")}` : ""}`} className={`camera-screen rounded-md shadow-soft ${showing ? "" : "hidden"}`} />
          {taken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={taken.url} alt="the picture you just took" className="camera-screen pop-in rounded-md shadow-soft" />
          ) : null}
          {count ? (
            <span key={count} aria-live="assertive" className="grow-in absolute inset-0 m-auto flex h-28 w-28 items-center justify-center rounded-full bg-white/75 font-script text-[72px] text-pink-600">
              {count}
            </span>
          ) : null}
          {showing && (fetching || nobody) ? (
            <p role="status" className="absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[90%] rounded-pill bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-pink-800 shadow-soft">
              {fetching ? "getting it ready…" : "looking for a face…"}
            </p>
          ) : null}
        </div>

        {trouble ? (
          <p role="alert" className="w-full max-w-prose rounded-md border border-amber-100 bg-white px-4 py-3 text-sm text-ink">
            {trouble}
          </p>
        ) : null}

        {taken ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={() => save(taken)} className={LOUD}>
              ↓ save it
            </button>
            {canKeep ? (
              <button
                type="button"
                className={QUIET}
                onClick={() => {
                  leave(taken.file);
                  router.push("/admin/photos/upload");
                }}
              >
                <Icon name="album" /> to my photos
              </button>
            ) : null}
            <button type="button" onClick={again} className={QUIET}>
              {stage === "photo" ? "← change something" : "↻ another one"}
            </button>
          </div>
        ) : stage === "live" ? (
          <div className="grid w-full max-w-[420px] grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => picker.current?.click()} aria-label="use a photo" title="use a photo" className={ROUND}>
                <Icon name="album" />
              </button>
              <button type="button" onClick={() => setWait(WAITS[(WAITS.indexOf(wait) + 1) % WAITS.length])} aria-label={wait ? `timer: ${wait} seconds` : "timer: off"} title="timer" className={`${ROUND} ${wait ? "gap-0.5 text-xs font-semibold tabular-nums" : ""}`}>
                {wait ? `${wait}s` : <Icon name="timer" />}
              </button>
            </div>
            <button
              type="button"
              aria-label={count ? "stop the timer" : "take a picture"}
              onClick={() => (count ? setCount(0) : wait ? setCount(wait) : shoot())}
              className="flex h-[68px] w-[68px] items-center justify-center rounded-full border-4 border-pink-200 bg-white shadow-soft transition-transform active:scale-90"
            >
              <span aria-hidden className={`block bg-pink-400 transition-all ${count ? "h-6 w-6 rounded-md" : "h-[50px] w-[50px] rounded-full"}`} />
            </button>
            <div className="flex gap-2">
              {two ? (
                <button
                  type="button"
                  onClick={() => {
                    setFront(!front);
                    open(!front);
                  }}
                  aria-label={front ? "look the other way" : "look at me"}
                  title="turn the camera"
                  className={ROUND}
                >
                  <Icon name="turn" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  asked.current++;
                  setCount(0);
                  stop();
                  engine.current?.setSource(null);
                  setStage("closed");
                }}
                aria-label="close the camera"
                title="close the camera"
                className={ROUND}
              >
                ×
              </button>
            </div>
          </div>
        ) : stage === "photo" ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={shoot} className={LOUD}>
              ✓ done
            </button>
            <button type="button" onClick={() => picker.current?.click()} className={QUIET}>
              <Icon name="album" /> another photo
            </button>
            <button type="button" onClick={() => open(front)} className={QUIET}>
              <Icon name="camera" /> camera
            </button>
          </div>
        ) : null}
      </div>

      {showing ? (
        <div className="min-w-0 wide:col-start-2">
          <Panel part={part} onPart={setPart} choices={choices} onChange={change} engine={engine} fresh={fresh} />
        </div>
      ) : null}
    </section>
  );
}
