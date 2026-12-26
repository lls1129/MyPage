// Instruments, made from sums: each gives the samples of one note. Nothing
// here is a recording, so nobody has rights to it.

export const RATE = 44100;
const TAU = Math.PI * 2;

/** The same "chance" every time, so that a tune always comes out the same. */
export function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** "f#4" → 66 */
export function midi(name) {
  const [, letter, sign, octave] = /^([a-g])(#|b)?(\d)$/.exec(name) ?? [];
  if (!letter) throw new Error(`not a note: ${name}`);
  return NAMES[letter] + (sign === "#" ? 1 : sign === "b" ? -1 : 0) + (Number(octave) + 1) * 12;
}
export const hertz = (note) => 440 * 2 ** ((note - 69) / 12);

const room = (seconds) => new Float32Array(Math.ceil(seconds * RATE));

/** Adds a sine that fades by itself. Turning a pointer is much quicker than
 *  asking for a sine 44,100 times a second. */
function ring(out, frequency, volume, fades, { from = 0, phase = 0, attack = 0.002 } = {}) {
  if (frequency > RATE * 0.45 || volume < 1e-5) return;
  const step = (TAU * frequency) / RATE;
  const [cos, sin] = [Math.cos(step), Math.sin(step)];
  let [x, y] = [Math.cos(phase), Math.sin(phase)];
  const shrink = Math.exp(-6.91 / (fades * RATE)); // to a thousandth in `fades` seconds
  let level = volume;
  const rise = Math.max(1, attack * RATE);
  const end = Math.min(out.length, Math.ceil(from * RATE + fades * 1.35 * RATE));
  for (let i = Math.floor(from * RATE), n = 0; i < end; i++, n++) {
    out[i] += y * level * (n < rise ? n / rise : 1);
    [x, y] = [x * cos - y * sin, x * sin + y * cos];
    level *= shrink;
  }
}

/** The end of a note: it's let go after `held` seconds. */
function letGo(out, held, release) {
  const start = Math.floor(held * RATE);
  const over = release * RATE;
  for (let i = start; i < out.length; i++) {
    const t = (i - start) / over;
    out[i] *= t >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * t);
  }
  return out;
}

/** One-pole filters, in place. */
export function lowpass(out, frequency) {
  const a = 1 - Math.exp((-TAU * frequency) / RATE);
  let y = 0;
  for (let i = 0; i < out.length; i++) out[i] = y += a * (out[i] - y);
  return out;
}
export function highpass(out, frequency) {
  const a = 1 - Math.exp((-TAU * frequency) / RATE);
  let y = 0;
  for (let i = 0; i < out.length; i++) out[i] -= y += a * (out[i] - y);
  return out;
}
/** Lets through what lies around one frequency. */
export function bandpass(out, frequency, narrow) {
  const w = (TAU * frequency) / RATE;
  const alpha = Math.sin(w) / (2 * narrow);
  const [b0, a0, a1, a2] = [alpha, 1 + alpha, -2 * Math.cos(w), 1 - alpha];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < out.length; i++) {
    const x = out[i];
    const y = (b0 * (x - x2) - a1 * y1 - a2 * y2) / a0;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    out[i] = y;
  }
  return out;
}

const hush = (seconds, chance) => {
  const out = room(seconds);
  for (let i = 0; i < out.length; i++) out[i] = chance() * 2 - 1;
  return out;
};

/** A short knock at the beginning, like a hammer or a fingertip. */
function knock(out, chance, volume, frequency, fades) {
  const n = lowpass(hush(fades * 1.3, chance), frequency);
  const shrink = Math.exp(-6.91 / (fades * RATE));
  let level = volume;
  for (let i = 0; i < n.length && i < out.length; i++, level *= shrink) out[i] += n[i] * level;
}

/* ---- what they are called in the scores ---------------------------------- */

/** (frequency, seconds held, how hard 0–1, chance) → samples */
export const INSTRUMENTS = {
  /** A music box: a clear tone, and bright ones that are gone at once. */
  box(f, held, hard, chance) {
    const out = room(3.2);
    const long = 2.6 * (523 / f) ** 0.45;
    ring(out, f, 0.62 * hard, long);
    ring(out, f * 2.001, 0.13 * hard, long * 0.5);
    ring(out, f * 3.01, 0.11 * hard * hard, long * 0.3);
    ring(out, f * 5.42, 0.07 * hard * hard, 0.22);
    ring(out, f * 8.9, 0.03 * hard * hard, 0.09);
    knock(out, chance, 0.05 * hard, 5200, 0.012);
    return out;
  },
  /** A thumb piano: round, with a small thump. */
  kalimba(f, held, hard, chance) {
    const out = room(2.4);
    const long = 1.7 * (440 / f) ** 0.4;
    ring(out, f, 0.72 * hard, long, { attack: 0.004 });
    ring(out, f * 2.002, 0.08 * hard, long * 0.45);
    ring(out, f * 5.9, 0.06 * hard * hard, 0.12);
    ring(out, f / 2, 0.06 * hard, 0.1, { attack: 0.004 });
    knock(out, chance, 0.09 * hard, 1400, 0.03);
    return out;
  },
  /** A piano with felt between hammer and strings. */
  piano(f, held, hard, chance) {
    const long = Math.min(9, 6.5 * (262 / f) ** 0.62);
    const out = room(Math.min(long * 1.3, held + 0.9));
    for (let n = 1; n <= 12; n++) {
      const at = f * n * Math.sqrt(1 + 0.00035 * n * n);
      const volume = (0.5 * hard * Math.exp((-at + f) / (1100 + 1500 * hard))) / n ** 0.75;
      const fades = long / (1 + 0.45 * (n - 1));
      // Two strings per note, not quite the same: it lives a little.
      ring(out, at * 0.9997, volume * 0.55, fades, { phase: chance() * 0.6, attack: 0.006 });
      ring(out, at * 1.0004, volume * 0.35, fades * 1.5, { phase: chance() * 0.6, attack: 0.006 });
    }
    knock(out, chance, 0.1 * hard, 700, 0.05);
    return letGo(out, held, 0.5);
  },
  /** An electric piano with small bells in it. */
  rhodes(f, held, hard, chance) {
    const out = room(held + 0.5);
    const start = chance() * TAU;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      const bend = (0.22 + 1.05 * hard * Math.exp(-t * 3.2)) * Math.min(1, 700 / f);
      const bell = 0.11 * hard * Math.exp(-t * 13) * Math.sin(TAU * f * 13.98 * t);
      const rise = Math.min(1, t / 0.005);
      out[i] = 0.42 * hard * rise * Math.exp(-t * (0.75 + f / 1100)) * Math.sin(TAU * f * t + bend * Math.sin(TAU * f * 1.0007 * t + start) + bell);
    }
    return letGo(out, held, 0.35);
  },
  /** Many soft strings that come and go slowly. */
  pad(f, held, hard, chance) {
    const slow = Math.min(1.6, held * 0.35);
    const out = room(held + 2.4);
    for (const tune of [0.9968, 1, 1.0035]) {
      for (let n = 1; n <= 9; n++) {
        const at = f * tune * n;
        if (at > 3600) break;
        const step = (TAU * at) / RATE;
        const [cos, sin] = [Math.cos(step), Math.sin(step)];
        const a = chance() * TAU;
        let [x, y] = [Math.cos(a), Math.sin(a)];
        const volume = (0.17 * hard * Math.exp(-at / 780)) / n ** 0.6;
        for (let i = 0; i < out.length; i++) {
          out[i] += y * volume;
          [x, y] = [x * cos - y * sin, x * sin + y * cos];
        }
      }
    }
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      if (t < slow) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * t) / slow);
    }
    return letGo(out, held, 2.3);
  },
  /** A wooden flute, with a little breath. */
  flute(f, held, hard, chance) {
    const out = room(held + 0.3);
    const breath = bandpass(hush(held + 0.3, chance), f * 1.5, 1.2);
    let turn = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      const sway = Math.min(1, Math.max(0, (t - 0.3) / 0.6));
      turn += (TAU * f * (1 + 0.0042 * sway * Math.sin(TAU * 4.9 * t) - 0.012 * Math.exp(-t * 28))) / RATE;
      const swell = Math.min(1, t / 0.075) * (0.86 + 0.14 * sway * Math.sin(TAU * 4.9 * t + 0.8));
      out[i] = hard * swell * (0.4 * Math.sin(turn) + 0.075 * Math.sin(2 * turn + 0.4) + 0.03 * Math.sin(3 * turn) + 0.1 * breath[i]);
    }
    return letGo(out, held, 0.18);
  },
  /** A plucked nylon string (Karplus and Strong's way). */
  uke(f, held, hard, chance) {
    const out = room(Math.min(held + 0.35, 2.6));
    const wait = RATE / f - 0.5;
    const size = Math.floor(wait);
    const part = wait - size;
    const line = lowpass(Float32Array.from({ length: size + 2 }, () => chance() * 2 - 1), 1500 + 2600 * hard);
    let average = 0;
    for (const v of line) average += v / line.length;
    const keeps = 0.996 - Math.min(0.012, f / 90000);
    let [at, last] = [0, 0];
    for (let i = 0; i < out.length; i++) {
      const [a, b] = [line[at], line[(at + 1) % line.length]];
      const now = a + (b - a) * (1 - part);
      const next = keeps * (0.5 * now + 0.5 * last);
      last = now;
      line[at] = next;
      at = (at + 1) % (size + 1);
      out[i] = (now - average * Math.exp(-i / 900)) * hard * 1.15 * Math.min(1, i / 60);
    }
    // The wooden body.
    const body = bandpass(Float32Array.from(out), 390, 1.4);
    for (let i = 0; i < out.length; i++) out[i] = out[i] * 0.75 + body[i] * 0.9;
    return letGo(highpass(out, 110), held, 0.3);
  },
  /** Metal bars, struck gently. */
  bells(f, held, hard, chance) {
    const out = room(3.4);
    const long = 2.4 * (880 / f) ** 0.4;
    ring(out, f, 0.55 * hard, long, { attack: 0.003 });
    ring(out, f * 1.0016, 0.18 * hard, long * 1.2, { attack: 0.003 });
    ring(out, f * 2.756, 0.12 * hard * hard, long * 0.34);
    ring(out, f * 5.404, 0.05 * hard * hard, 0.3);
    knock(out, chance, 0.025 * hard, 6000, 0.008);
    return out;
  },
  /** Something to stand on. Its second tone is what a phone can play. */
  bass(f, held, hard) {
    const out = room(held + 0.15);
    ring(out, f, 0.62 * hard, 3.2, { attack: 0.012 });
    ring(out, f * 2, 0.24 * hard, 1.5, { attack: 0.01 });
    ring(out, f * 3, 0.09 * hard, 0.7, { attack: 0.008 });
    ring(out, f * 4, 0.03 * hard, 0.4, { attack: 0.006 });
    return letGo(out, held, 0.12);
  },
  /** An old game console, heard through a pillow. */
  blip(f, held, hard) {
    const out = room(held + 0.12);
    for (let n = 1; n <= 15; n++) {
      const at = f * n;
      if (at > 6500) break;
      const volume = (0.34 * hard * Math.sin(Math.PI * n * 0.32)) / n;
      const step = (TAU * at) / RATE;
      for (let i = 0; i < out.length; i++) out[i] += Math.sin(step * i) * volume * Math.exp(-at / 3000);
    }
    for (let i = 0; i < out.length; i++) out[i] *= Math.min(1, i / 130) * (0.42 + 0.58 * Math.exp(-i / (RATE * 0.13)));
    return letGo(out, held, 0.07);
  },
};

/** (how hard, chance) → samples */
export const DRUMS = {
  kick(hard) {
    const out = room(0.32);
    let turn = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      turn += (TAU * (50 + 85 * Math.exp(-t * 42))) / RATE;
      out[i] = 0.85 * hard * Math.sin(turn) * Math.exp(-t * 13) * Math.min(1, i / 40);
    }
    return out;
  },
  snare(hard, chance) {
    const out = bandpass(hush(0.24, chance), 1700, 0.55);
    for (let i = 0; i < out.length; i++) out[i] *= 0.62 * hard * Math.exp((-i / RATE) * 24) * Math.min(1, i / 50);
    ring(out, 186, 0.22 * hard, 0.12);
    return out;
  },
  /** A knuckle on wood. */
  rim(hard, chance) {
    const out = room(0.12);
    ring(out, 820, 0.26 * hard, 0.05);
    ring(out, 1730, 0.13 * hard, 0.03);
    knock(out, chance, 0.12 * hard, 3000, 0.012);
    return out;
  },
  hat(hard, chance) {
    const out = highpass(highpass(hush(0.09, chance), 6500), 6500);
    for (let i = 0; i < out.length; i++) out[i] *= 0.2 * hard * Math.exp((-i / RATE) * 75);
    return out;
  },
  shaker(hard, chance) {
    const out = bandpass(hush(0.13, chance), 6200, 0.9);
    for (let i = 0; i < out.length; i++) {
      const t = i / out.length;
      out[i] *= 0.34 * hard * Math.sin(Math.PI * Math.min(1, t * 1.6)) ** 2 * (1 - t);
    }
    return out;
  },
};

/** What goes on behind a tune: (seconds, chance) → [left, right] */
export const AIR = {
  /** An old record. */
  record(seconds, chance) {
    const sides = [room(seconds), room(seconds)];
    for (const side of sides) {
      for (let i = 0; i < side.length; i++) side[i] = (chance() * 2 - 1) * 0.02;
      lowpass(side, 2600);
    }
    for (let t = 0; t < seconds; t += -Math.log(1 - chance()) / 7) {
      const [at, volume, where] = [Math.floor(t * RATE), 0.05 * chance() ** 3 + 0.006, chance()];
      for (let i = 0; i < 70 && at + i < sides[0].length; i++) {
        const v = (chance() * 2 - 1) * volume * Math.exp(-i / 11);
        sides[0][at + i] += v * (1 - where * 0.7);
        sides[1][at + i] += v * (0.3 + where * 0.7);
      }
    }
    return sides;
  },
  rain(seconds, chance) {
    const sides = [room(seconds), room(seconds)];
    sides.forEach((side, s) => {
      const near = bandpass(hush(seconds, chance), 1500, 0.35);
      const far = lowpass(hush(seconds, chance), 420);
      for (let i = 0; i < side.length; i++) {
        const t = i / RATE;
        side[i] = near[i] * 0.05 * (0.8 + 0.2 * Math.sin(t * 0.37 + s)) + far[i] * 0.07;
      }
    });
    // Single drops on the glass.
    for (let t = 0; t < seconds; t += -Math.log(1 - chance()) / 11) {
      const drop = room(0.05);
      ring(drop, 1100 + 2600 * chance(), 0.012 + 0.03 * chance() ** 3, 0.016 + 0.02 * chance(), { attack: 0.0008 });
      const [at, where] = [Math.floor(t * RATE), chance()];
      for (let i = 0; i < drop.length && at + i < sides[0].length; i++) {
        sides[0][at + i] += drop[i] * Math.cos((where * Math.PI) / 2);
        sides[1][at + i] += drop[i] * Math.sin((where * Math.PI) / 2);
      }
    }
    return sides;
  },
  /** A summer night: a few crickets, far away. */
  night(seconds, chance) {
    const sides = [room(seconds), room(seconds)];
    for (const [pitch, pause, where, volume] of [[4150, 1.9, 0.2, 0.0085], [4480, 2.7, 0.85, 0.006], [3900, 3.4, 0.6, 0.005]]) {
      for (let t = chance() * pause; t < seconds; t += pause * (0.75 + 0.6 * chance())) {
        for (let n = 0; n < 3; n++) {
          const from = Math.floor((t + n * 0.052) * RATE);
          for (let i = 0; i < 0.034 * RATE && from + i < sides[0].length; i++) {
            const v = volume * Math.sin((TAU * pitch * i) / RATE) * Math.sin((Math.PI * i) / (0.034 * RATE)) ** 2;
            sides[0][from + i] += v * Math.cos((where * Math.PI) / 2);
            sides[1][from + i] += v * Math.sin((where * Math.PI) / 2);
          }
        }
      }
    }
    return sides;
  },
};
