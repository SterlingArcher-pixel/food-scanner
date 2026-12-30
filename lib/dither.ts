/** How many dots wide a receipt printer's head is. The photo is shrunk to this first, which is what makes it look printed. */
export const DOTS = 384;

/**
 * Turns gray values into black dots or bare paper, the way a receipt printer has to. Each dot's error is shared with the
 * dots around it (Bill Atkinson's method, which keeps faces and food readable). 1 is a dot.
 */
export function dither(gray: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const px = Float32Array.from(gray);
  const out = new Uint8Array(w * h);
  const share = (x: number, y: number, e: number) => {
    if (x >= 0 && x < w && y < h) px[y * w + x] += e;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const black = px[i] < 128;
      out[i] = black ? 1 : 0;
      const e = (px[i] - (black ? 0 : 255)) / 8;
      share(x + 1, y, e);
      share(x + 2, y, e);
      share(x - 1, y + 1, e);
      share(x, y + 1, e);
      share(x + 1, y + 1, e);
      share(x, y + 2, e);
    }
  }
  return out;
}

/** Spreads the grays out so a dim photo doesn't print as one dark block. The darkest and lightest 2% are let go. */
export function levels(gray: Uint8ClampedArray): Uint8ClampedArray {
  const count = new Uint32Array(256);
  for (const v of gray) count[v]++;
  const cut = gray.length * 0.02;
  let lo = 0;
  let hi = 255;
  for (let n = count[0]; n < cut && lo < 254; n += count[++lo]);
  for (let n = count[255]; n < cut && hi > lo + 1; n += count[--hi]);
  // A little lighter in the middle: dots spread, and a plate should read as a plate.
  return gray.map((v) => 255 * Math.pow(Math.min(1, Math.max(0, (v - lo) / (hi - lo))), 0.72));
}
