// Puts a camera picture together, thirty times a second or once for a photo:
// find the faces, work out the colors (gl.ts), draw what's on top.

import { backdrop, drawAir } from "./air";
import { calm, drawMask, faceFinder, faceOf, personFinder, sameFace, type Face, type Spot } from "./face";
import { cardFor, drawFrame } from "./frames";
import { Colors, type Part } from "./gl";
import { LOOKS, lookOf, needsFace, needsPerson, needsSky, NOTHING, touchOf, type Choices, type Look } from "./looks";
import { findSky } from "./sky";
import { putOn } from "./wears";

/** What's being looked at: the camera, or a photo. */
export type Source = { image: HTMLVideoElement | HTMLCanvasElement; live: boolean; mirror: boolean };

/** The longest side while looking, and in the finished photo. */
const LIVE = 960;
const PHOTO = 2560;

// For the finders, times have to go up from one picture to the next. They
// outlive a visit to the page, so their clock does, too.
let clock = 0;
const next = (now: number) => (clock = Math.max(clock + 1, Math.round(now)));

type Finder<T> = { get: () => Promise<T>; it: T | null; asked: boolean };

export class Engine {
  choices: Choices = NOTHING;
  source: Source | null = null;
  /** For whoever prefers little motion. */
  still = false;
  /** Something is being fetched, or couldn't be. */
  onWait: (waiting: boolean, failed: boolean) => void = () => {};
  /** How many faces there are, when somebody wants to know. */
  faces: Face[] = [];

  private colors: Colors;
  private mask = document.createElement("canvas");
  private copy = document.createElement("canvas");
  private person: Part | null = null;
  private sky: Part | null = null;
  private known: Spot[][] = [];
  private face: Finder<Awaited<ReturnType<typeof faceFinder>>> = { get: faceFinder, it: null, asked: false };
  private who: Finder<Awaited<ReturnType<typeof personFinder>>> = { get: personFinder, it: null, asked: false };
  private rest = 0;
  private odd = false;
  private drawn = "";
  private turn = 0;
  private born = performance.now();

  static make(out: HTMLCanvasElement): Engine | null {
    const colors = Colors.make();
    return colors && new Engine(out, colors);
  }
  private constructor(readonly out: HTMLCanvasElement, colors: Colors) {
    this.colors = colors;
  }

  /** The graphics card gave up on us (a phone that went to sleep, say). */
  get lost() {
    return this.colors.gl.isContextLost();
  }

  setSource(source: Source | null) {
    this.source = source;
    this.known = [];
    this.faces = [];
    this.person = this.sky = null;
    this.drawn = "";
  }

  private size(most: number): [number, number] {
    const { image } = this.source!;
    const [w, h] = image instanceof HTMLVideoElement ? [image.videoWidth, image.videoHeight] : [image.width, image.height];
    const k = Math.min(1, most / Math.max(w, h, 1));
    return [Math.round(w * k), Math.round(h * k)];
  }

  private ask<T>(f: Finder<T>) {
    if (f.it || f.asked) return;
    f.asked = true;
    this.onWait(true, false);
    f.get().then(
      (it) => {
        f.it = it;
        this.drawn = "";
        this.onWait([this.face, this.who].some((x) => x.asked && !x.it), false);
      },
      () => {
        f.asked = false;
        this.onWait(false, true);
      }
    );
  }

  /** A small copy, the way it is shown, for the finders. */
  private small(most: number, mirror: boolean) {
    const [w, h] = this.size(most);
    const c = this.copy;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? w : 0, 0);
    // (Skipping most of the pixels would leave gaps in thin edges.)
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(this.source!.image, 0, 0, w, h);
    return c;
  }

  /** `share`: when both the face and the person are looked for, they take turns. */
  private find(now: number, times = 1, share = false) {
    const { choices, source } = this;
    const live = source!.live;
    const both = share && needsFace(choices) && needsPerson(choices) && !!this.face.it && !!this.who.it;
    this.odd = !this.odd;
    if (needsSky(lookOf(choices.look))) this.findSky();
    if (needsFace(choices) && !(both && this.odd)) {
      this.ask(this.face);
      if (this.face.it) {
        const seen = this.small(live ? 512 : 1024, source!.mirror);
        let found: Spot[][] = [];
        for (let i = 0; i < times; i++) found = this.face.it.detectForVideo(seen, next(now)).faceLandmarks;
        this.known = found.map((points) => (live ? calm(sameFace(this.known, points), points) : points));
      }
    }
    if (needsPerson(choices) && !(both && !this.odd)) {
      this.ask(this.who);
      if (this.who.it) {
        const seen = this.small(live ? 256 : 512, source!.mirror);
        for (let i = 0; i < times; i++)
          this.who.it.segmentForVideo(seen, next(now), ({ confidenceMasks: [m] = [] }) => {
            if (!m) return;
            const data = m.getAsUint8Array();
            const old = this.person?.data;
            // (Half of the last one: edges tremble less.)
            if (live && old?.length === data.length) for (let k = 0; k < data.length; k++) data[k] = (data[k] * 3 + old[k] * 2) / 5;
            this.person = { data: new Uint8Array(data), w: m.width, h: m.height, turn: ++this.turn };
          });
      }
    }
  }

  private findSky() {
    const { width: w, height: h } = this.small(160, this.source!.mirror);
    const data = findSky(this.copy.getContext("2d")!.getImageData(0, 0, w, h).data, w, h);
    const old = this.sky?.data;
    if (this.source!.live && old?.length === data.length) for (let k = 0; k < data.length; k++) data[k] = (data[k] + old[k] * 2) / 3;
    this.sky = { data, w, h, turn: ++this.turn };
  }

  private compose(out: HTMLCanvasElement, most: number, t: number, look: Look = lookOf(this.choices.look), bare = false) {
    const { choices, source } = this;
    const [w, h] = this.size(most);
    // Points are kept as parts of the picture, faces in its pixels.
    const faces = needsFace(choices) ? this.known.map((points) => faceOf(points.map((p) => ({ x: p.x * w, y: p.y * h })))) : [];
    if (!bare) this.faces = faces;
    const touch = touchOf(choices.touch);
    const touched = faces.length > 0 && choices.touch !== "none";
    if (touched) drawMask(this.mask, faces, w, h);
    const { behind } = choices;
    this.colors.paint({
      source: source!.image,
      w,
      h,
      mirror: source!.mirror,
      grade: look.grade,
      much: look.id === "plain" ? 1 : choices.much,
      touch: touched ? touch : null,
      touchMuch: choices.touchMuch,
      mask: touched ? this.mask : null,
      faceSize: Math.max(0, ...faces.map((f) => f.size)) / w,
      person: needsPerson(choices) ? this.person : null,
      sky: this.sky,
      behind: behind === "same" || behind === "blur" ? behind : backdrop(behind, w, h),
      time: t,
    });
    const frame = bare ? "none" : choices.frame;
    const card = cardFor(frame, w, h);
    if (out.width !== card.w || out.height !== card.h) {
      out.width = card.w;
      out.height = card.h;
    }
    const c = out.getContext("2d")!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    c.save();
    c.beginPath();
    c.rect(card.x, card.y, w, h);
    c.clip();
    c.translate(card.x, card.y);
    c.drawImage(this.colors.canvas, 0, 0);
    if (!bare) putOn(c, choices.wear, faces, t);
    drawAir(c, look.air, w, h, t);
    c.restore();
    drawFrame(c, frame, card, choices.words, new Date());
  }

  private time(now: number) {
    return this.still ? 7 : (now - this.born) / 1000 + 7;
  }

  /** One picture for the screen. */
  draw(now: number) {
    const { source, choices } = this;
    if (!source || !this.size(LIVE)[0] || this.lost) return;
    const moves = !this.still && (!!lookOf(choices.look).air || lookOf(choices.look).grade.night > 0 || lookOf(choices.look).grade.grain > 0 || choices.wear !== "none");
    // A photo that stays the same needs no second look.
    const wish = JSON.stringify(choices);
    if (!source.live) {
      if (this.drawn === wish && !moves) return;
      if (this.drawn !== wish) this.find(now, 3);
    } else if (now >= this.rest) {
      const from = performance.now();
      this.find(now, 1, true);
      // A slow phone looks for faces less often, so that the picture still moves.
      const took = performance.now() - from;
      this.rest = now + (took < 25 ? 0 : Math.min(260, took * 3));
    }
    this.drawn = wish;
    this.compose(this.out, LIVE, this.time(now));
  }

  /** The finished photo, as large as the camera or the file gives it. */
  async shoot(now: number): Promise<Blob> {
    if (this.source?.live) this.find(now);
    const canvas = document.createElement("canvas");
    this.compose(canvas, Math.min(PHOTO, this.colors.gl.getParameter(this.colors.gl.MAX_TEXTURE_SIZE)), this.time(now));
    this.drawn = "";
    return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/jpeg", 0.92));
  }

  /** What each theme would look like, as small pictures. */
  samples(into: (id: string) => HTMLCanvasElement | null) {
    if (!this.source || !this.size(LIVE)[0] || this.lost) return;
    this.findSky();
    for (const look of LOOKS) {
      const out = into(look.id);
      if (out) this.compose(out, 150, 9, look, true);
    }
    this.drawn = "";
  }

  end() {
    this.source = null;
    this.colors.end();
  }
}
