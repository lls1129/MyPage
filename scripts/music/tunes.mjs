// The six tunes of the site, written for it. `node scripts/music/make.mjs`
// plays them into public/music.

import { beat, higher, inOrder, softer } from "./score.mjs";

/* ---- first cup: slow, warm, with a beat ---- */
const firstCup = () => {
  const chords = "a3+c4+e4+g4:2.5 a3+c4+e4:1.5 | g3+b3+d4+e4:2 g3+c#4+e4:2 | f3+a3+c4+e4:2.5 f3+a3+c4:1.5 | g3+bb3+eb4:2 a3+c4+eb4:2 | a3+d4+f4:2.5 a3+d4+f4:1.5 | g3+c4+e4:2 f#3+c4+e4:2 | f3+bb3+d4+g4:2.5 f3+bb3+d4:1.5 | e3+bb3+d4+a4:2 e3+bb3+c4+g4:2";
  const other = "a3+d4+f4+a4:2.5 a3+d4+f4:1.5 | g3+bb3+c4+e4:2.5 g3+bb3+e4:1.5 | g3+c4+e4:2.5 g3+c4+e4:1.5 | f3+a3+c4+d4:4 | f3+bb3+d4:2.5 f3+bb3+d4:1.5 | e3+bb3+c4+g4:2.5 e3+bb3+d4:1.5 | a3+c4+e4:4 | a3+c4+f4:2 a3+c4+eb4:2";
  const low = "f2:1.5 f2:.5 -:.5 c3:.5 f2:1 | e2:2 a2:1.5 e3:.5 | d3:1.5 d3:.5 -:.5 a2:.5 d3:1 | c3:2 f2:1.5 f3:.5 | bb2:1.5 bb2:.5 -:.5 f3:.5 bb2:1 | a2:2 d3:1.5 a2:.5 | g2:1.5 g2:.5 -:.5 d3:.5 g2:1 | c3:2 c3:1 g2:1";
  const lowOther = "bb2:1.5 bb2:.5 -:.5 f3:.5 bb2:1 | c3:1.5 c3:.5 -:.5 g2:.5 c3:1 | a2:1.5 a2:.5 -:.5 e3:.5 a2:1 | d3:1.5 d3:.5 -:.5 a2:.5 d3:1 | g2:1.5 g2:.5 -:.5 d3:.5 g2:1 | c3:1.5 c3:.5 -:.5 g2:.5 c3:1 | f2:1.5 f2:.5 -:.5 c3:.5 f2:1 | f2:2 f2:1 a2:1";
  const a = "-:.5 c5:.5 e5:.5 c5:.5 a4 g4 | b4:1.5 g4:.5 a4 c#5 | d5:1.5 c5:.5 a4 f4 | g4 bb4 a4:2 | -:.5 d5:.5 f5:.5 d5:.5 c5 a4 | c5:1.5 a4:.5 f#4 a4 | bb4 a4:.5 g4:.5 d5:2 | c5 bb4:.5 g4:.5 e4:2";
  const a2 = "-:.5 c5:.5 e5:.5 c5:.5 a4 g4 | b4:1.5 g4:.5 a4 c#5 | d5:1.5 c5:.5 a4 f4 | g4 bb4 a4:2 | -:.5 d5:.5 f5:.5 d5:.5 c5 a4 | c5:1.5 a4:.5 f#4 a4 | bb4:.5 d5:.5 f5 d5 bb4 | a4:.5 g4:.5 e4 -:2";
  const b = "f5:2 d5 c5 | e5:1.5 d5:.5 c5 bb4 | c5:2 e5 g5 | f5:1.5 e5:.5 d5:2 | bb4:.5 d5:.5 f5 a5 g5 | e5:1.5 c5:.5 d5 e5 | c5:3 a4 | g4 a4 c5:2";
  const four = (text) => text.split("|").slice(0, 4).join("|");
  const end = "a3+c4+e4+g4:4 | f3+bb3+d4+g4:4 | e3+bb3+d4+g4:4 | f3+a3+c4+e4:4";
  return {
    bpm: 74, beats: 4, swing: 0.09, bars: 40, seed: 11, hall: 0.55, warm: 6800, wobble: 1, air: ["record", 0.8],
    parts: [
      { plays: "rhodes", volume: 0.5, hall: 0.35, sway: 0.25, late: 0.012, notes: inOrder(4, [[four(chords), softer(0.8)], [chords], [chords], [other], [chords], [end, softer(0.8)]]) },
      { plays: "bass", volume: 0.62, hall: 0.03, notes: inOrder(4, [[4], [low], [low], [lowOther], [low], ["f2:4 | g2:4 | c3:4 | f2:4", softer(0.8)]]) },
      { plays: "kalimba", volume: 0.5, hall: 0.45, side: 0.12, echo: 0.16, notes: inOrder(4, [[4], [a], [a2], [8], [a2], ["-:2 c5:.5 e5:.5 a5 | -:2 bb4:.5 d5:.5 f5 | -:4 | -:1 c5:.5 e5:.5 g5:2", softer(0.7)]]) },
      { plays: "flute", volume: 0.34, hall: 0.6, side: -0.15, notes: inOrder(4, [[20], [b]]) },
    ],
    drums: { volume: 0.62, hall: 0.1, hits: [...beat({ kick: "x..o ..x. x... .o..", rim: ".... x... .... x..o", hat: "o.x. o.xo o.x. o.x." }, 0.25, 4, 16, 4), ...beat({ kick: "x... ..x. ..x. ....", snare: ".... x... .... x...", hat: "o.x. o.xo o.x. x.xo" }, 0.25, 20, 16, 4)] },
  };
};

/* ---- moon milk: a lullaby on a music box ---- */
const moonMilk = () => {
  const song = "f#5:2 a5 | d5:3 | g5:2 b5 | a5:3 | f#5 e5 d5 | b4:2 d5 | e5:2 g5 | e5:3 | b5:2 a5 | g5 a5 e5 | a5:2 f#5 | d5:3 | g5 f#5 e5 | c#5:2 e5 | d5:3 | d5:2 -";
  const under = "d4:.5 a4:.5 f#4:.5 a4:.5 f#4:.5 a4:.5 | d4:.5 a4:.5 f#4:.5 a4:.5 f#4:.5 a4:.5 | g4:.5 d5:.5 b4:.5 d5:.5 b4:.5 d5:.5 | a4:.5 e5:.5 c#5:.5 e5:.5 c#5:.5 e5:.5 | d4:.5 a4:.5 f#4:.5 a4:.5 f#4:.5 a4:.5 | b3:.5 f#4:.5 d4:.5 f#4:.5 d4:.5 f#4:.5 | e4:.5 b4:.5 g4:.5 b4:.5 g4:.5 b4:.5 | a3:.5 e4:.5 c#4:.5 e4:.5 c#4:.5 e4:.5 | g4:.5 d5:.5 b4:.5 d5:.5 b4:.5 d5:.5 | a4:.5 e5:.5 c#5:.5 e5:.5 c#5:.5 e5:.5 | f#4:.5 c#5:.5 a4:.5 c#5:.5 a4:.5 c#5:.5 | b3:.5 f#4:.5 d4:.5 f#4:.5 d4:.5 f#4:.5 | e4:.5 b4:.5 g4:.5 b4:.5 g4:.5 b4:.5 | a3:.5 e4:.5 c#4:.5 e4:.5 c#4:.5 e4:.5 | d4:.5 a4:.5 f#4:.5 a4:.5 f#4:.5 a4:.5 | d4:.5 a4:.5 f#4:.5 a4:.5 d4";
  const middle = "d5:2 c#5 | b4:3 | b4 d5 g5 | f#5:3 | e5:2 g5 | f#5:2 d5 | c#5 d5 e5 | c#5:3";
  const underMiddle = "b3:.5 f#4:.5 d4:.5 f#4:.5 d4:.5 f#4:.5 | b3:.5 f#4:.5 d4:.5 f#4:.5 d4:.5 f#4:.5 | g3:.5 d4:.5 b3:.5 d4:.5 b3:.5 d4:.5 | d4:.5 a4:.5 f#4:.5 a4:.5 f#4:.5 a4:.5 | e4:.5 b4:.5 g4:.5 b4:.5 g4:.5 b4:.5 | b3:.5 f#4:.5 d4:.5 f#4:.5 d4:.5 f#4:.5 | a3:.5 e4:.5 c#4:.5 e4:.5 c#4:.5 e4:.5 | a3:.5 e4:.5 c#4:.5 e4:.5 a3";
  const pad = "d3+a3+f#4:6 | g3+b3+d4:3 | a3+c#4+e4:3 | d3+a3+f#4:3 | b2+f#3+d4:3 | e3+g3+b3:3 | a2+e3+c#4:3 | g3+b3+d4:3 | a3+c#4+e4:3 | f#3+a3+c#4:3 | b2+f#3+d4:3 | e3+g3+b3:3 | a2+e3+c#4:3 | d3+a3+f#4:6";
  const padMiddle = "b2+f#3+d4:6 | g2+d3+b3:3 | d3+a3+f#4:3 | e3+g3+b3:3 | b2+f#3+d4:3 | a2+e3+c#4:6";
  // (Chords that lie over two bars are written as one, so they are read without counting.)
  const over = (text) => {
    let at = 0;
    return text.split("|").map((w) => {
      const [names, long] = w.trim().split(":");
      const note = [names, Number(long), at];
      at += Number(long);
      return note;
    });
  };
  const chords = (text, from) => over(text).map(([names, long, at]) => ({ from: from * 3 + at, names, long }));
  return {
    bpm: 80, beats: 3, bars: 48, seed: 23, hall: 0.75, warm: 9500, wobble: 0.35, air: ["night", 0.9],
    parts: [
      { plays: "box", volume: 0.5, hall: 0.5, side: 0.1, notes: inOrder(3, [[4], [song], [middle, softer(0.55)], [song]]) },
      { plays: "box", volume: 0.2, hall: 0.6, side: -0.35, notes: inOrder(3, [[under.split("|").slice(0, 2).join("|")], [under.split("|").slice(0, 2).join("|")], [under], [underMiddle], [under], ["d4:.5 a4:.5 f#4:.5 a4:.5 d5 | d4 a4 d5 | f#5:3 | -:3"]]) },
      { plays: "flute", volume: 0.24, hall: 0.7, side: -0.1, notes: inOrder(3, [[20], [middle], ["-:3 | -:3 | -:3 | -:3 | -:3 | -:3 | -:3 | -:3 | d5:3 | c#5:3 | c#5:3 | b4:3 | b4:3 | a4:3 | a4:3 | a4:3"]]) },
      { plays: "pad", volume: 0.42, hall: 0.4, tied: [...chords("d3+a3+f#4:12", 0), ...chords(pad, 4), ...chords(padMiddle, 20), ...chords(pad, 28), ...chords("d3+a3+f#4:9", 44)] },
      { plays: "bass", volume: 0.3, hall: 0.05, notes: inOrder(3, [[4], ["d3:3 | d3:3 | g2:3 | a2:3 | d3:3 | b2:3 | e3:3 | a2:3 | g2:3 | a2:3 | f#2:3 | b2:3 | e3:3 | a2:3 | d3:3 | d3:3"], ["b2:3 | b2:3 | g2:3 | d3:3 | e3:3 | b2:3 | a2:3 | a2:3"], ["d3:3 | d3:3 | g2:3 | a2:3 | d3:3 | b2:3 | e3:3 | a2:3 | g2:3 | a2:3 | f#2:3 | b2:3 | e3:3 | a2:3 | d3:3 | d3:3"]]) },
    ],
  };
};

/* ---- rain on the window: a piano, and rain ---- */
const rain = () => {
  const broken = { Am: "a2 e3 a3 c4 e4 c4 a3 e3", F: "f2 c3 f3 a3 c4 a3 f3 c3", C: "c3 g3 c4 e4 g4 e4 c4 g3", G: "g2 d3 g3 b3 d4 b3 g3 d3", Em: "e2 b2 e3 g3 b3 g3 e3 b2", Dm: "d3 a3 d4 f4 a4 f4 d4 a3", CE: "e2 c3 g3 c4 e4 c4 g3 c3", Gs: "g2 d3 g3 c4 d4 c4 g3 d3" };
  const left = (names) => names.split(" ").map((n) => broken[n].split(" ").map((x) => `${x}:.5`).join(" ")).join(" | ");
  const a = "e5:3 d5 | c5:3 a4 | g4 c5 e5:2 | d5:4 | e5:2 a5 g5 | f5:2 e5 c5 | g5:1.5 e5:.5 c5:2 | b4:2 d5:2";
  const b = "c5 a5:2 g5 | b4 g5:2 f5 | g5:1.5 e5:.5 b4:2 | c5:3 - | f5 e5 d5 a4 | c5:2 a4:2 | c5:2 d5:2 | b4:3 -";
  const a2 = "c5+e5:3 d5 | a4+c5:3 a4 | e4+g4 g4+c5 c5+e5:2 | b4+d5:4 | c5+e5:2 a5 g5 | a4+f5:2 e5 c5 | c5+g5:1.5 e5:.5 c5:2 | g4+b4:2 d5:2";
  const last = "c5 a5:2 g5 | b4 g5:2 f5 | e5:1.5 d5:.5 c5:2 | a4+c5:4 | f5 e5 d5 c5 | d5:2 b4:2 | c5:4 | -:2 g5 c6 | e5+g5+c6:4 | -:4";
  const l1 = left("Am F C G Am F CE G");
  return {
    bpm: 66, beats: 4, bars: 36, seed: 37, hall: 0.6, warm: 7600, wobble: 0.25, air: ["rain", 0.85], breathe: 0.03,
    parts: [
      { plays: "piano", volume: 0.62, hall: 0.4, side: 0.08, pedal: 0.6, notes: inOrder(4, [[2], [a], [b], [a2], [last]]) },
      { plays: "piano", volume: 0.36, hall: 0.4, side: -0.12, pedal: 1.6, notes: inOrder(4, [[left("Am F"), softer(0.8)], [l1], [left("F G Em Am Dm F Gs G")], [l1], [left("F G C Am Dm G C C")], ["c3 g3 c4 e4 | c2+c3:4", softer(0.8)]]) },
    ],
  };
};

/* ---- cat on the sill: ukulele, bells, half past ten ---- */
const catOnTheSill = () => {
  const shape = { C: ["g4+c4+e4+c5", "c3"], Am: ["g4+c4+e4+a4", "a2"], F: ["a4+c4+f4+a4", "f2"], G: ["g4+d4+g4+b4", "g2"], G7: ["g4+d4+f4+b4", "g2"], Em: ["g4+e4+g4+b4", "e2"], C7: ["g4+c4+e4+bb4", "c3"] };
  const strum = (names) => names.split(" ").map((n) => { const s = shape[n][0]; return `${s}:1 ${s}:.5 ${s}:.5 -:.5 ${s}:.5 ${s}:.5 ${s}:.5`; }).join(" | ");
  const steps = (names) => names.split(" ").map((n) => { const root = shape[n][1]; const fifth = { c3: "g2", a2: "e3", f2: "c3", g2: "d3", e2: "b2" }[root]; return `${root}:2 ${fifth}:2`; }).join(" | ");
  const A = "C C Am Am F G7 C G7";
  const A2 = "C C Am Am F G7 C C";
  const B = "F G Em Am F G C G7";
  const a = "g4:.5 c5:.5 e5 d5:.5 c5:1.5 | e5:.5 g5:.5 a5:.5 g5:1.5 - | a4:.5 c5:.5 e5 d5:.5 c5:1.5 | e5:.5 g5:.5 e5:.5 c5:1.5 - | f5 a5:.5 f5:.5 c5 a4 | b4:.5 d5:.5 f5 g5 f5 | e5 c5:.5 e5:.5 g5:2 | g5:.5 f5:.5 d5:.5 b4:.5 g4:2";
  const a2 = "g4:.5 c5:.5 e5 d5:.5 c5:1.5 | e5:.5 g5:.5 a5:.5 g5:1.5 - | a4:.5 c5:.5 e5 d5:.5 c5:1.5 | e5:.5 g5:.5 e5:.5 c5:1.5 - | f5 a5:.5 f5:.5 c5 a4 | b4:.5 d5:.5 f5 g5 f5 | e5:.5 d5:.5 c5 g4 e4 | c5:2 -:2";
  const b = "a5:1.5 g5:.5 f5 c5 | b5:1.5 a5:.5 g5 d5 | g5 e5:.5 b4:.5 g4 b4 | c5 e5 a5:2 | a5:.5 g5:.5 f5:.5 e5:.5 d5 c5 | b4 d5 g5 f5 | e5:3 - | - g4 a4 b4";
  return {
    bpm: 104, beats: 4, swing: 0.13, bars: 40, seed: 41, hall: 0.3, warm: 11000, wobble: 0.2,
    parts: [
      { plays: "uke", volume: 0.3, hall: 0.18, side: -0.22, strum: 0.014, notes: inOrder(4, [[strum("C Am F G7")], [strum(A)], [strum(A2)], [strum(B)], [strum(A2)], [`${strum("F G7")} | g4+c4+e4+c5:4 | -:4`]]) },
      { plays: "bass", volume: 0.42, hall: 0.04, notes: inOrder(4, [[2], [steps("F G7")], [steps(A)], [steps(A2)], [steps(B)], [steps(A2)], [`${steps("F G7")} | c3:4 | -:4`]]) },
      { plays: "bells", volume: 0.3, hall: 0.3, side: 0.2, notes: inOrder(4, [[4], [a], [a2], [8], [a2], ["f5 a5:.5 f5:.5 c5 a4 | b4:.5 d5:.5 f5 g5 b5 | c6:4 | -:4", softer(0.85)]]) },
      { plays: "flute", volume: 0.3, hall: 0.35, side: 0.1, notes: inOrder(4, [[20], [b], [a2, softer(0.5)]]) },
    ],
    drums: { volume: 0.4, hall: 0.06, hits: [...beat({ shaker: "o x o x o x o x" }, 0.5, 4, 34, 4), ...beat({ kick: "x . . . x . . .", rim: ". . x . . . x o" }, 0.5, 12, 26, 4)] },
  };
};

/* ---- looking up: hardly moves, for the night sky ---- */
const lookingUp = () => {
  const sky = ["e2+b2+g#3+d#4+f#4", "c#3+g#3+b3+e4", "a2+e3+b3+c#4+g#4", "f#2+c#3+a3+e4", "g#2+e3+b3+f#4", "a2+e3+c#4+g#4", "f#2+c#3+a3+b3+e4", "b2+f#3+a3+e4"];
  const all = [...sky, ...sky, "e2+b2+g#3+d#4+f#4"];
  const one = "-:2 b5:2 f#5:4 | -:2 g#5:2 e5:4 | - c#6 b5:2 e5:4 | -:2 a5:2 e5:4 | -:2 b5 d#6 g#5:4 | -:2 c#6:2 e5:4 | - e5 f#5:2 a5:4 | -:2 b5:2 f#5:4";
  const two = "-:2 b5:2 d#6 f#5:3 | -:2 g#5:2 b5 e5:3 | - c#6 b5:2 g#5 e5:3 | -:2 a5:2 c#6 e5:3 | - g#5 b5 d#6 e6 b5:3 | -:2 c#6:2 g#5 e5:3 | - e5 f#5:2 a5 c#6:3 | -:2 b5:2 f#5:4";
  return {
    bpm: 62, beats: 8, bars: 17, seed: 53, hall: 1, warm: 8200, wobble: 0.3, air: ["night", 0.55],
    parts: [
      { plays: "pad", volume: 0.5, hall: 0.5, tied: all.map((names, i) => ({ from: i * 8, names, long: 8.4 })) },
      { plays: "bells", volume: 0.26, hall: 0.8, side: 0.15, echo: 0.42, notes: inOrder(8, [[one], [two], ["-:2 b5:2 g#5:4", softer(0.8)]]) },
      { plays: "flute", volume: 0.15, hall: 0.9, side: -0.25, notes: inOrder(8, [[4], ["-:4 b4:4 | -:4 c#5:4 | -:4 e5:4 | -:4 d#5:4"], ["f#5:6 -:2 | e5:6 -:2 | g#5:6 -:2 | e5:6 -:2 | f#5:6 -:2 | e5:6 -:2 | c#5:6 -:2 | d#5:6 -:2"]]) },
      { plays: "rhodes", volume: 0.16, hall: 0.7, side: -0.3, sway: 0.4, notes: inOrder(8, [[8], ["g#4+b4:4 f#4+d#5:4 | g#4+b4:4 e4+b4:4 | b4+c#5:4 g#4+c#5:4 | a4+c#5:4 e4+a4:4 | g#4+b4:4 f#4+b4:4 | g#4+c#5:4 e4+c#5:4 | a4+b4:4 e4+a4:4 | f#4+b4:4 f#4+a4:4", softer(0.8)]]) },
    ],
  };
};

/* ---- one more round: for the games ---- */
const oneMoreRound = () => {
  const roots = { C: ["c3", "c4 e4 g4 e4"], GB: ["b2", "b3 d4 g4 d4"], Am: ["a2", "a3 c4 e4 c4"], F: ["f2", "a3 c4 f4 c4"], G: ["g2", "b3 d4 g4 d4"], Em: ["e3", "b3 e4 g4 e4"], Dm: ["d3", "a3 d4 f4 d4"] };
  const go = (names) => names.split(" ").map((n) => { const two = roots[n][1].split(" ").map((x) => `${x}:.5`).join(" "); return `${two} ${two}`; }).join(" | ");
  const hop = (names) => names.split(" ").map((n) => { const r = roots[n][0]; const up = r.slice(0, -1) + (Number(r.at(-1)) + 1); return `${r} ${up}:.5 ${r}:.5 -:.5 ${r}:.5 ${up}`; }).join(" | ");
  const A = "C GB Am F C G F C";
  const B = "Am Em F C Dm Am F G";
  const a = "e5:.5 g5:.5 c6:.5 g5:.5 e5:.5 g5:.5 c5 | d5:.5 g5:.5 b5:.5 g5:.5 d5:.5 g5:.5 b4 | c5:.5 e5:.5 a5:.5 e5:.5 c5:.5 e5:.5 a4 | a4:.5 c5:.5 f5:.5 a5:.5 g5 f5 | e5:.5 g5:.5 c6:.5 g5:.5 e6 c6 | d6 b5:.5 g5:.5 a5:.5 b5:.5 g5 | a5:.5 f5:.5 c5:.5 f5:.5 a5 g5:.5 f5:.5 | g5:.5 e5:.5 d5:.5 e5:.5 c5:2";
  const b = "e5:2 c5 e5 | g5:1.5 e5:.5 b4:2 | a4 c5 f5 a5 | g5:3 e5 | f5:1.5 e5:.5 d5 f5 | e5:1.5 d5:.5 c5 a4 | c5 f5 a5 c6 | b5:1.5 a5:.5 g5:2";
  return {
    bpm: 112, beats: 4, bars: 38, seed: 67, hall: 0.35, warm: 6400, wobble: 0.15,
    parts: [
      { plays: "blip", volume: 0.3, hall: 0.25, side: 0.1, echo: 0.2, notes: inOrder(4, [[4], [a], [a], [b, softer(0.9)], [a], ["e5:.5 g5:.5 c6:.5 g5:.5 e6 g6 | c6:2 -:2"]]) },
      { plays: "blip", volume: 0.11, hall: 0.2, side: -0.4, notes: inOrder(4, [[go("C GB Am F")], [go(A)], [go(A)], [go(B)], [go(A)], ["c4:.5 e4:.5 g4:.5 e4:.5 c4:.5 e4:.5 g4 | c4+e4+g4:2 -:2"]]) },
      { plays: "bass", volume: 0.5, hall: 0.03, notes: inOrder(4, [[2], [hop("Am F")], [hop(A)], [hop(A)], [hop(B)], [hop(A)], ["c3 c4 g3 e3 | c3:2 -:2"]]) },
      { plays: "bells", volume: 0.14, hall: 0.5, side: 0.35, notes: inOrder(4, [[20], [b, higher(12)]]) },
    ],
    drums: { volume: 0.5, hall: 0.05, hits: [...beat({ hat: "o x o x o x o x" }, 0.5, 4, 32, 4), ...beat({ kick: "x . . o x . . .", snare: ". . o . . . x ." }, 0.5, 4, 32, 4)] },
  };
};

export const TUNES = {
  "first-cup": firstCup,
  "moon-milk": moonMilk,
  "rain-on-the-window": rain,
  "cat-on-the-sill": catOnTheSill,
  "looking-up": lookingUp,
  "one-more-round": oneMoreRound,
};
