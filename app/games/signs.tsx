// Colours alone aren't enough to tell things apart for everybody. So each
// colour has a sign, too. They fit into a circle of radius 5 around 0, 0.

export const SIGNS = {
  heart: "M0 4.6C-6.2.4-4.8-4.2-2.1-4.2-.8-4.2 0-3.3 0-2.7 0-3.3.8-4.2 2.1-4.2 4.8-4.2 6.2.4 0 4.6Z",
  star: "M0-5 1.5-1.7 5.1-1.3 2.4 1.1 3.2 4.6 0 2.8-3.2 4.6-2.4 1.1-5.1-1.3-1.5-1.7Z",
  leaf: "M-4.3 4.3C-5.3-1.6-1-4.8 4.8-4.8 5.2 1 2 5.2-4.3 4.3Z",
  moon: "M1.8-4.7A4.9 4.9 0 1 0 4.7 2.2 4.1 4.1 0 0 1 1.8-4.7Z",
  flower: "M0 0C-4.5-2-2.6-5 0-5S4.5-2 0 0C2-4.5 5-2.6 5 0S2 4.5 0 0C4.5 2 2.6 5 0 5S-4.5 2 0 0C-2 4.5-5 2.6-5 0S-2-4.5 0 0Z",
  drop: "M0-5.2C2.8-1.6 4 .2 4 1.8A4 4 0 0 1-4 1.8C-4 .2-2.8-1.6 0-5.2Z",
  dot: "M0-3.8a3.8 3.8 0 1 0 .1 0Z",
  square: "M0-5 4.6 0 0 5-4.6 0Z",
  two: "M-2.5-1a2.4 2.4 0 1 0 .1 0ZM2.5-3.8a2.4 2.4 0 1 0 .1 0Z",
} as const;
export type Sign = keyof typeof SIGNS;
