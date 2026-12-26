// The colors of a camera picture, worked out on the graphics card: soft skin,
// blush and lips, what's behind a person, and the themes. What's drawn on top
// (ears, petals, frames) is in wears.ts, air.ts and frames.ts.

import type { Grade, Touch } from "./looks";

const VERTEX = `#version 300 es
in vec2 at; out vec2 uv;
void main() { uv = at * .5 + .5; gl_Position = vec4(at, 0., 1.); }`;

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; out vec4 color;
const vec3 LUMA = vec3(.2126, .7152, .0722);
`;

const COPY = `${HEAD}
uniform sampler2D src; uniform float mirror;
void main() { color = vec4(texture(src, vec2(mirror > .5 ? 1. - uv.x : uv.x, 1. - uv.y)).rgb, 1.); }`;

const BLUR = `${HEAD}
uniform sampler2D src; uniform vec2 step_;
void main() {
  vec4 sum = texture(src, uv) * .227027;
  sum += (texture(src, uv + step_ * 1.3846) + texture(src, uv - step_ * 1.3846)) * .316216;
  sum += (texture(src, uv + step_ * 3.2308) + texture(src, uv - step_ * 3.2308)) * .070270;
  color = sum;
}`;

// Neighbours count the more the closer their color is, so edges stay sharp.
const SKIN = `${HEAD}
uniform sampler2D src, mask; uniform vec2 reach;
void main() {
  vec3 c = texture(src, uv).rgb;
  if (texture(mask, uv).r < .01) { color = vec4(c, 1.); return; }
  vec3 sum = c; float all = 1.;
  for (int i = 1; i <= 36; i++) {
    float r = sqrt(float(i) / 36.), a = float(i) * 2.39996;
    vec3 n = texture(src, uv + vec2(cos(a), sin(a)) * r * reach).rgb;
    vec3 d = n - c;
    float w = exp(-dot(d, d) * 90.) * (1. - r * .55);
    sum += n * w; all += w;
  }
  color = vec4(sum / all, 1.);
}`;

// Only a part of the picture, so that blurring it doesn't mix in the rest.
const CUT = `${HEAD}
uniform sampler2D src, part; uniform float rest;
void main() {
  float p = texture(part, vec2(uv.x, 1. - uv.y)).r;
  p = mix(p, 1. - smoothstep(.15, .5, p), rest);
  color = vec4(texture(src, uv).rgb * p, p);
}`;

const FINAL = `${HEAD}
uniform sampler2D src, soft, skin, mask, person, behind, far, heaven;
uniform vec2 size; uniform float time, seed;
uniform float smooth_, shine, cheeks, lips; uniform vec3 blush, lip;
uniform int backdrop; // 0 as it is, 1 blurred, 2 painted
uniform float light, contrast, colorful, warmth, fade, tint, glow, corners, grain, paint, night, sky, much;
uniform vec3 dark, bright;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float luma(vec3 c) { return dot(c, LUMA); }
vec3 screen(vec3 a, vec3 b) { return 1. - (1. - a) * (1. - b); }

// Brush strokes: of the four corners around a point, the one with the least
// going on gives its color.
vec3 painted(sampler2D t, vec2 at) {
  vec2 px = 1. / size * max(1., min(size.x, size.y) / 330.);
  vec3 best = vec3(0.); float least = 1e9;
  for (int k = 0; k < 4; k++) {
    vec2 way = vec2(k % 2 == 0 ? -1. : 1., k < 2 ? -1. : 1.);
    vec3 m = vec3(0.), s = vec3(0.);
    for (int i = 0; i < 5; i++) for (int j = 0; j < 5; j++) {
      vec3 c = texture(t, at + vec2(i, j) * way * px).rgb; m += c; s += c * c;
    }
    m /= 25.; s = abs(s / 25. - m * m);
    float v = s.r + s.g + s.b;
    if (v < least) { least = v; best = m; }
  }
  return best;
}

// Is there sky? Close to an edge it's asked whether the color is rather that
// of the sky or that of what's in front of it.
float isSky(vec3 c, float who) {
  vec4 there = texture(heaven, uv);
  if (there.a < .02) return 0.;
  vec3 s = there.rgb / there.a, n = (texture(soft, uv).rgb - there.rgb) / max(.02, 1. - there.a);
  float rather = smoothstep(-.05, .06, distance(c, n) - distance(c, s));
  return mix(rather * smoothstep(.02, .2, there.a), 1., smoothstep(.86, .99, there.a)) * (1. - who);
}

void main() {
  vec3 c = texture(src, uv).rgb;
  vec3 m = texture(mask, uv).rgb;
  float who = backdrop > 0 ? smoothstep(.32, .68, texture(person, vec2(uv.x, 1. - uv.y)).r) : 0.;

  // A face.
  if (smooth_ + shine + cheeks + lips > 0.) {
    vec3 even = texture(skin, uv).rgb;
    c = mix(c, even + (c - even) * .3, m.r * smooth_);
    float y = luma(c);
    c += c * (1. - c) * smoothstep(.25, .9, y / max(.2, luma(texture(soft, uv).rgb))) * m.r * shine * .34;
    c += (blush - luma(blush)) * m.b * cheeks * .42;
    vec3 rouge = lip * (y * .85 + .24);
    c = mix(c, rouge + max(0., y - .62) * .6, m.g * lips * .72);
  }

  // What's behind.
  if (backdrop == 1) { vec4 b = texture(far, uv); c = mix(b.rgb / max(.004, b.a), c, who); }
  if (backdrop == 2) {
    vec3 b = texture(behind, vec2(uv.x, 1. - uv.y)).rgb;
    float edge = who * (1. - who) * 4.;
    c = mix(b, mix(c, c * .75 + b * .35, edge * .5), who);
  }
  vec3 plain = c;

  // The theme.
  if (paint > 0. && backdrop == 0) {
    vec3 p = painted(src, uv);
    // Slightly fewer colors, and a soft line where dark meets light.
    p = mix(p, floor(p * 9. + .5) / 9., .16);
    float line = smoothstep(.05, .3, luma(texture(soft, uv).rgb) - luma(p));
    c = mix(c, p * (1. - line * .38), paint);
  }
  float up = isSky(c, who);
  if (sky > 0.) {
    vec3 air = mix(bright, dark, smoothstep(.35, 1., uv.y));
    c = mix(c, mix(air, c, .28) * (.55 + .5 * luma(c)) + .06, up * sky);
  }
  if (night > 0.) {
    float y = luma(c);
    vec3 dusk = pow(c, vec3(1.35)) * vec3(.55, .58, .92) + vec3(.014, .014, .055);
    // Lights stay on: what's bright and warm keeps its color.
    float lamp = smoothstep(.62, .95, y) * smoothstep(.06, .3, c.r - c.b) * (1. - up);
    dusk = mix(dusk, c * vec3(1.06, .92, .66), lamp * .85);
    vec3 heaven = mix(vec3(.21, .17, .42), vec3(.045, .04, .15), smoothstep(.3, 1., uv.y));
    dusk = mix(dusk, heaven, up * .94);
    float unit = min(size.x, size.y);
    for (int k = 0; k < 2; k++) {
      vec2 grid = uv * size / unit * (k == 0 ? 26. : 13.);
      vec2 cell = floor(grid), at = fract(grid) - .5;
      float h = hash(cell + float(k) * 71. + 3.);
      vec2 off = (vec2(hash(cell + 9.), hash(cell + 17.)) - .5) * .7;
      float r = length(at - off), big = mix(.03, .075, hash(cell + 5.));
      float star = smoothstep(big, 0., r) + .22 * smoothstep(big * 4.5, 0., r);
      dusk += vec3(1., .96, .88) * star * step(.68, h) * up * (.72 + .28 * sin(time * (1. + h * 2.) + h * 40.));
    }
    c = mix(c, dusk, night);
  }
  if (glow > 0.) {
    vec3 s = texture(soft, uv).rgb;
    if (night > 0.) s = mix(s, s * s * vec3(.4, .4, .6), night);
    c = mix(c, screen(c, s * s * .75), glow);
  }
  c = (c * light - .5) * contrast + .5;
  c += warmth * vec3(.09, .012, -.1) * (1. - abs(luma(c) - .5));
  float y = clamp(luma(c), 0., 1.);
  c = mix(vec3(y), c, colorful);
  vec3 tone = mix(dark, bright, smoothstep(0., 1., y));
  c = mix(c, mix(c * (tone + .5), tone * (.35 + y * .8), .45), tint);
  c = c * (1. - fade) + fade * .75 * mix(vec3(.9, .8, .85), bright, .5) * (1. - y * .6);
  vec2 far = (uv - .5) * vec2(1., size.y / size.x > 1. ? 1. : size.y / size.x + .3);
  c *= 1. - corners * smoothstep(.32, .86, length(far) * 1.15);
  c += (hash(floor(uv * size / max(1., min(size.x, size.y) / 700.)) + seed) - .5) * grain * .16;
  color = vec4(mix(plain, clamp(c, 0., 1.), much), 1.);
}`;

type Program = { it: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };
type Picture = { tex: WebGLTexture; frame: WebGLFramebuffer; w: number; h: number };

/** A part of the picture, found in a small copy of it. `turn`: which one it is. */
export type Part = { data: Uint8Array<ArrayBuffer>; w: number; h: number; turn: number };

export type Paint = {
  source: TexImageSource;
  w: number;
  h: number;
  mirror: boolean;
  grade: Grade;
  much: number;
  touch: Touch | null;
  touchMuch: number;
  /** Where the skin (red), the lips (green) and the cheeks (blue) are. */
  mask: HTMLCanvasElement | null;
  /** How large a face is, as a part of the picture's width. */
  faceSize: number;
  person: Part | null;
  sky: Part | null;
  behind: "same" | "blur" | HTMLCanvasElement;
  time: number;
};

export class Colors {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  private programs: Record<"copy" | "blur" | "skin" | "cut" | "final", Program>;
  private pictures = new Map<string, Picture>();
  private raw: WebGLTexture;
  private sent = new Map<string, unknown>();
  private uploads = new Map<string, WebGLTexture>();
  private bound = 0;

  /** (null when this browser or device can't.) */
  static make(): Colors | null {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    try {
      return gl && new Colors(canvas, gl);
    } catch (e) {
      console.warn("camera:", e);
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    const program = (fragment: string): Program => {
      const it = gl.createProgram()!;
      for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
        gl.attachShader(it, shader);
      }
      gl.bindAttribLocation(it, 0, "at");
      gl.linkProgram(it);
      if (!gl.getProgramParameter(it, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(it) ?? "program");
      const places = new Map<string, WebGLUniformLocation | null>();
      return { it, at: (name) => places.get(name) ?? places.set(name, gl.getUniformLocation(it, name)).get(name)! };
    };
    this.programs = { copy: program(COPY), blur: program(BLUR), skin: program(SKIN), cut: program(CUT), final: program(FINAL) };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.raw = this.texture();
  }

  private texture() {
    const { gl } = this;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  /** Something to paint into, kept for the next time. */
  private room(name: string, w: number, h: number): Picture {
    const { gl } = this;
    const old = this.pictures.get(name);
    if (old && old.w === w && old.h === h) return old;
    if (old) {
      gl.deleteTexture(old.tex);
      gl.deleteFramebuffer(old.frame);
    }
    const tex = this.texture();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const frame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const made = { tex, frame, w, h };
    this.pictures.set(name, made);
    return made;
  }

  /** Hands something over, unless it is there already. */
  private upload(name: string, key: unknown, send: () => void): WebGLTexture {
    let tex = this.uploads.get(name);
    if (!tex) this.uploads.set(name, (tex = this.texture()));
    if (this.sent.get(name) !== key) {
      this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
      send();
      this.sent.set(name, key);
    }
    return tex;
  }

  private use(p: Program, into: Picture | null, w: number, h: number) {
    const { gl } = this;
    gl.useProgram(p.it);
    gl.bindFramebuffer(gl.FRAMEBUFFER, into?.frame ?? null);
    gl.viewport(0, 0, w, h);
    this.bound = 0;
  }

  private give(p: Program, name: string, tex: WebGLTexture) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + this.bound);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.at(name), this.bound++);
    gl.activeTexture(gl.TEXTURE0);
  }

  private go() {
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  /** Blurs, back and forth between two pictures of the same size. */
  private blur(from: WebGLTexture, name: string, w: number, h: number, rounds: number): Picture {
    const { gl } = this;
    const p = this.programs.blur;
    let source = from;
    let last!: Picture;
    for (let i = 0; i < rounds; i++) {
      const wide = 1 + i * 0.9;
      for (const [part, x, y] of [["a", wide / w, 0], ["b", 0, wide / h]] as const) {
        const into = this.room(name + part, w, h);
        this.use(p, into, w, h);
        this.give(p, "src", source);
        gl.uniform2f(p.at("step_"), x, y);
        this.go();
        source = into.tex;
        last = into;
      }
    }
    return last;
  }

  /** The finished colors are in `canvas` afterwards. */
  paint(o: Paint) {
    const { gl, programs } = this;
    const { w, h } = o;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.raw);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.source);
    const src = this.room("src", w, h);
    this.use(programs.copy, src, w, h);
    this.give(programs.copy, "src", this.raw);
    gl.uniform1f(programs.copy.at("mirror"), o.mirror ? 1 : 0);
    this.go();

    const small = 200 / Math.min(w, h);
    const [sw, sh] = [Math.round(w * small), Math.round(h * small)];
    const soft = this.blur(src.tex, "soft", sw, sh, 3);

    const nothing = this.upload("nothing", 1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])));
    let mask = nothing;
    let skin = src.tex;
    const touch = o.mask && o.touch && o.touchMuch > 0 ? o.touch : null;
    if (touch && o.mask) {
      const { mask: drawn } = o;
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      const sharp = this.upload("mask", {}, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, drawn));
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      mask = this.blur(sharp, "mask", drawn.width, drawn.height, 1).tex;
      const [kw, kh] = [Math.round(w * 0.75), Math.round(h * 0.75)];
      const even = this.room("skin", kw, kh);
      this.use(programs.skin, even, kw, kh);
      this.give(programs.skin, "src", src.tex);
      this.give(programs.skin, "mask", mask);
      const reach = Math.min(0.05, o.faceSize * 0.055);
      gl.uniform2f(programs.skin.at("reach"), reach, (reach * w) / h);
      this.go();
      skin = even.tex;
    }

    const f = programs.final;
    const { person, behind, sky } = o;
    const empty = this.upload("empty", 1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)));
    const part = (name: string, p: Part) => this.upload(name, p.turn, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, p.w, p.h, 0, gl.RED, gl.UNSIGNED_BYTE, p.data));
    /** One part of the picture, or all but it, blurred. */
    const blurred = (name: string, of: WebGLTexture, rest: boolean, rounds: number) => {
      const cut = this.room(name, sw, sh);
      this.use(programs.cut, cut, sw, sh);
      this.give(programs.cut, "src", src.tex);
      this.give(programs.cut, "part", of);
      gl.uniform1f(programs.cut.at("rest"), rest ? 1 : 0);
      this.go();
      return this.blur(cut.tex, name, sw, sh, rounds).tex;
    };
    let who = nothing;
    let back = nothing;
    let far = empty;
    if (person && behind !== "same") {
      who = part("person", person);
      if (behind === "blur") far = blurred("far", who, true, 4);
    }
    const heaven = sky && (o.grade.sky || o.grade.night) ? blurred("heaven", part("sky", sky), false, 2) : empty;
    if (typeof behind !== "string") back = this.upload("behind", behind, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, behind));
    this.use(f, null, w, h);
    this.give(f, "src", src.tex);
    this.give(f, "soft", soft.tex);
    this.give(f, "skin", skin);
    this.give(f, "mask", mask);
    this.give(f, "person", who);
    this.give(f, "behind", back);
    this.give(f, "far", far);
    this.give(f, "heaven", heaven);
    const set = (values: Record<string, number>) => Object.entries(values).forEach(([name, v]) => gl.uniform1f(f.at(name), v));
    const k = touch ? o.touchMuch : 0;
    set({ smooth_: (touch?.smooth ?? 0) * k, shine: (touch?.shine ?? 0) * k, cheeks: (touch?.cheeks ?? 0) * k, lips: (touch?.lips ?? 0) * k });
    gl.uniform3fv(f.at("blush"), touch?.blush ?? [0, 0, 0]);
    gl.uniform3fv(f.at("lip"), touch?.lip ?? [0, 0, 0]);
    gl.uniform1i(f.at("backdrop"), !person || behind === "same" ? 0 : behind === "blur" ? 1 : 2);
    gl.uniform2f(f.at("size"), w, h);
    const { dark, bright, color, ...rest } = o.grade;
    set({ ...rest, colorful: color, much: o.much, time: o.time, seed: rest.grain ? Math.floor(o.time * 12) % 97 : 0 });
    gl.uniform3fv(f.at("dark"), dark);
    gl.uniform3fv(f.at("bright"), bright);
    this.go();
  }

  end() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
