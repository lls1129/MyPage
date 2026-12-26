// Where the sky is in a picture: it starts at the top edge and goes on until
// something is in its way. (A small copy of the picture is enough. The exact
// edge is worked out on the graphics card, from the colors on both sides.)

/** `rgba`: the pixels, row by row. Gives 255 for sky and 0 for everything else. */
export function findSky(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array<ArrayBuffer> {
  const sky = new Uint8Array(w * h);
  const at = (i: number, k: number) => rgba[i * 4 + k];
  const light = (i: number) => at(i, 0) * 0.2126 + at(i, 1) * 0.7152 + at(i, 2) * 0.0722;
  // Skies are light or clearly blue. Warm colors are only one when they are as
  // light as a sunset, and no redder than the top of the picture is. Below a
  // blue sky, whatever is a little creamy is a wall and not a cloud.
  let red = 0;
  for (let x = 0; x < w; x++) red += (at(x, 0) - at(x, 2)) / w;
  const blue = (i: number) => at(i, 2) - at(i, 0) > 24 && at(i, 2) - at(i, 1) > 6;
  const warm = (i: number, usual: number, more: number) => (light(i) > 150 ? Math.max(usual, red + more) : usual);
  const could = (i: number) => (light(i) > 84 || (blue(i) && light(i) > 26)) && at(i, 0) - at(i, 2) < warm(i, red < -15 ? 4 : 12, 26) && at(i, 1) - at(i, 2) < warm(i, 14, 22);
  // From the blue to a white cloud it's a larger step than within either.
  const cloud = (i: number) => light(i) > 165 && at(i, 2) >= at(i, 0) - 2;
  const near = (a: number, b: number) => Math.max(Math.abs(at(a, 0) - at(b, 0)), Math.abs(at(a, 1) - at(b, 1)), Math.abs(at(a, 2) - at(b, 2))) < ((blue(a) && cloud(b)) || (blue(b) && cloud(a)) ? 60 : 15);
  const todo: number[] = [];
  const add = (i: number) => {
    sky[i] = 255;
    todo.push(i);
  };
  for (let x = 0; x < w; x++) if (could(x)) add(x);
  let many = todo.length;
  while (todo.length) {
    const i = todo.pop()!;
    const x = i % w;
    for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i + w < w * h ? i + w : -1, i - w]) {
      if (n < 0 || sky[n] || !could(n) || !near(i, n)) continue;
      add(n);
      many++;
    }
  }
  // A light corner isn't a sky.
  if (many < w * h * 0.03) return new Uint8Array(w * h);
  // Birds, branches and little clouds: a spot with sky all around is sky, too.
  const full = sky.slice();
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!sky[i] && (sky[i - 1] && sky[i + 1] && sky[i - w] && sky[i + w])) full[i] = 255;
    }
  return full;
}
