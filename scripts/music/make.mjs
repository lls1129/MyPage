// Plays the tunes in tunes.mjs into public/music/1/*.m4a (needs a Mac, for
// `afconvert`):  node scripts/music/make.mjs [name …] [--wav=folder]
//
// Browsers keep these files for a year. After a change, use a new folder (2)
// here and in lib/music.ts.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AIR, dice, DRUMS, hertz, highpass, INSTRUMENTS, lowpass, midi, RATE } from "./instruments.mjs";
import { TUNES } from "./tunes.mjs";

const TO = "public/music/1";
/** How loud they are, as a square mean: they stay in the background. */
const LEVEL = 0.085;

/** A room: eight long echoes that feed each other (Jot's network). */
function hall([left, right], size) {
  const waits = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797].map((n) => Math.round(n * (0.75 + 0.55 * size)));
  const lines = waits.map((n) => new Float32Array(n));
  const keep = waits.map((n) => 10 ** ((-3 * n) / RATE / (1.1 + 2.2 * size)));
  const dull = new Float64Array(8);
  const at = new Int32Array(8);
  const out = [new Float32Array(left.length), new Float32Array(left.length)];
  const early = Math.round(0.018 * RATE);
  const got = new Float64Array(8);
  for (let i = 0; i < left.length; i++) {
    const [l, r] = i < early ? [0, 0] : [left[i - early], right[i - early]];
    let sum = 0;
    for (let k = 0; k < 8; k++) {
      // High tones die sooner, as they do in a room with curtains.
      dull[k] += 0.42 * (lines[k][at[k]] - dull[k]);
      got[k] = dull[k] * keep[k];
      sum += got[k];
    }
    sum *= 0.25;
    for (let k = 0; k < 8; k++) {
      lines[k][at[k]] = got[k] - sum + (k % 2 ? r : l) * 0.5;
      if (++at[k] === waits[k]) at[k] = 0;
    }
    out[0][i] = 0.5 * (got[0] - got[2] + got[4] - got[6] + 0.4 * (got[1] - got[5]));
    out[1][i] = 0.5 * (got[1] - got[3] + got[5] - got[7] + 0.4 * (got[0] - got[4]));
  }
  return out;
}

/** An old tape: the pitch breathes a little. */
function tape(side, much, phase) {
  const out = new Float32Array(side.length);
  for (let i = 0; i < side.length; i++) {
    const t = i / RATE;
    const behind = RATE * (0.004 + much * (0.0011 * Math.sin(Math.PI * 2 * 0.43 * t + phase) + 0.00006 * Math.sin(Math.PI * 2 * 5.7 * t)));
    const from = i - behind;
    const a = Math.floor(from);
    if (a >= 0) out[i] = side[a] + (side[a + 1] - side[a]) * (from - a);
  }
  return out;
}

export function render(tune) {
  const chance = dice(tune.seed);
  const beat = 60 / tune.bpm;
  const seconds = tune.bars * tune.beats * beat + 3.5;
  const size = Math.ceil(seconds * RATE);
  const two = () => [new Float32Array(size), new Float32Array(size)];
  const [dry, wet] = [two(), two()];

  /** When a beat is really played: off-beats come late, and nobody is exact. */
  const when = (at) => {
    const half = at * 2;
    const late = tune.swing && Math.abs(half - Math.round(half)) < 1e-6 && Math.round(half) % 2 ? tune.swing : 0;
    // (With quarter beats, the second and fourth of them swing.)
    const quarter = tune.swing && !late && Math.abs(half - Math.round(half)) > 0.4 ? tune.swing * 0.5 : 0;
    return (at + late + quarter) * beat;
  };
  const add = (sound, at, volume, side, room) => {
    const from = Math.round(at * RATE);
    const angle = ((side + 1) * Math.PI) / 4;
    const [l, r] = [Math.cos(angle) * 1.414 * volume, Math.sin(angle) * 1.414 * volume];
    for (let i = Math.max(0, -from); i < sound.length && from + i < size; i++) {
      dry[0][from + i] += sound[i] * l;
      dry[1][from + i] += sound[i] * r;
      wet[0][from + i] += sound[i] * l * room;
      wet[1][from + i] += sound[i] * r * room;
    }
  };

  for (const part of tune.parts) {
    const { side = 0, hall: room = 0.2, echo = 0, strum = 0, pedal = 0, late = 0, sway = 0 } = part;
    const list = part.tied ? part.tied.map((n) => ({ at: n.from, long: n.long, notes: n.names.split("+").map(midi) })) : part.notes;
    let down = false;
    for (const n of list) {
      const onBeat = n.at % tune.beats === 0 ? 1.08 : n.at % 1 === 0 ? 1 : 0.88;
      const t = when(n.at) + late + (part.tied ? 0 : (chance() - 0.5) * 0.012);
      // Strummed down, then up.
      const order = strum && (down = !down) ? n.notes : [...n.notes].reverse();
      order.forEach((note, i) => {
        const hard = Math.min(1, 0.78 * (n.hard ?? 1) * onBeat * (0.92 + 0.16 * chance()));
        const held = n.long * beat * (strum ? 0.8 : 0.96) + pedal;
        const sound = INSTRUMENTS[part.plays](hertz(note), held, hard, chance);
        const place = side + (sway ? sway * Math.sin(t * 1.9 + i) : 0);
        const volume = part.volume / Math.sqrt(n.notes.length);
        add(sound, t + i * (strum || 0.004), volume, place, room);
        for (let k = 1; echo && k <= 4; k++) add(sound, t + k * 0.75 * beat, volume * echo ** k * 1.4, place + (k % 2 ? 0.45 : -0.45), room);
      });
    }
  }
  for (const hit of tune.drums?.hits ?? []) {
    const hard = hit.hard * (0.85 + 0.3 * chance());
    add(DRUMS[hit.drum](hard, chance), when(hit.at) + (chance() - 0.5) * 0.008, tune.drums.volume, { hat: 0.25, shaker: -0.3, rim: 0.1 }[hit.drum] ?? 0, tune.drums.hall);
  }

  const back = hall(wet, tune.hall);
  let sides = dry.map((side, s) => {
    for (let i = 0; i < size; i++) side[i] += back[s][i];
    const out = highpass(tune.wobble ? tape(side, tune.wobble, s * 0.25) : side, 32);
    // A little more light on what is high, then the very top taken off.
    const light = highpass(Float32Array.from(out), 2600);
    for (let i = 0; i < size; i++) out[i] += 0.9 * light[i];
    return lowpass(lowpass(out, tune.warm * 1.6), tune.warm * 1.6);
  });

  // As loud as the others, however many play.
  let sum = 0;
  for (const side of sides) for (const v of side) sum += v * v;
  const gain = LEVEL / Math.sqrt(sum / (2 * size));
  const air = tune.air ? AIR[tune.air[0]](seconds, chance) : null;
  const fade = 3.2 * RATE;
  sides = sides.map((side, s) =>
    side.map((v, i) => {
      const all = v * gain + (air ? air[s][i] * tune.air[1] * 0.5 : 0);
      const near = Math.min(1, i / (0.25 * RATE), (size - 1 - i) / fade);
      return Math.tanh(all * near * 1.05) / 1.05;
    })
  );
  return sides;
}

function wav([left, right]) {
  const out = Buffer.alloc(44 + left.length * 4);
  out.write("RIFF", 0), out.writeUInt32LE(out.length - 8, 4), out.write("WAVEfmt ", 8), out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20), out.writeUInt16LE(2, 22), out.writeUInt32LE(RATE, 24), out.writeUInt32LE(RATE * 4, 28);
  out.writeUInt16LE(4, 32), out.writeUInt16LE(16, 34), out.write("data", 36), out.writeUInt32LE(left.length * 4, 40);
  for (let i = 0; i < left.length; i++) {
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4);
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4);
  }
  return out;
}

if (import.meta.filename === process.argv[1]) {
  const wanted = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const keep = process.argv.find((a) => a.startsWith("--wav="))?.slice(6);
  const folder = keep ?? fs.mkdtempSync(path.join(os.tmpdir(), "tunes-"));
  for (const f of [TO, folder]) fs.mkdirSync(f, { recursive: true });
  for (const [name, tune] of Object.entries(TUNES)) {
    if (wanted.length && !wanted.includes(name)) continue;
    const t = Date.now();
    const file = path.join(folder, `${name}.wav`);
    fs.writeFileSync(file, wav(render(tune())));
    execFileSync("afconvert", [file, path.join(TO, `${name}.m4a`), "-f", "m4af", "-d", "aac", "-b", "96000", "-q", "127", "-s", "2"]);
    console.log(name, `${(fs.statSync(path.join(TO, `${name}.m4a`)).size / 1e6).toFixed(2)} MB, made in ${((Date.now() - t) / 1000).toFixed(0)} s`);
  }
  if (!keep) fs.rmSync(folder, { recursive: true });
}
