// Evens out photo lighting so pieces photographed on different days look alike.
// The backdrop (a bed, floor, wall) is the reference: if it is a neutral light surface we know how under- or
// over-exposed the photo is and whether it has a colour cast. Garment colours are never used as a reference,
// so a black coat stays black and a cream knit stays cream.

export interface Backdrop {
  r: number;
  g: number;
  b: number;
  lum: number;
  sat: number; // 0 (grey) .. 1
}

export interface Gains {
  exposure: number; // multiplier on all channels
  r: number; // extra per-channel multipliers (colour cast)
  g: number;
  b: number;
}

export const IDENTITY: Gains = { exposure: 1, r: 1, g: 1, b: 1 };
const TARGET = 238; // a light backdrop is brought to a soft, near-white level

const lumOf = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Median colour of the outer ring of the picture. RGBA data. */
export function measureBackdrop(data: ArrayLike<number>, w: number, h: number): Backdrop {
  const m = Math.max(2, Math.round(0.05 * Math.min(w, h)));
  const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  let n = 0;
  for (let y = 0; y < h; y += 2) {
    const edgeRow = y < m || y >= h - m;
    for (let x = 0; x < w; x += edgeRow ? 2 : 1) {
      if (!edgeRow && x >= m && x < w - m) {
        x = w - m - 1; // jump across the interior
        continue;
      }
      const i = (y * w + x) * 4;
      if (data[i + 3] < 128) continue; // already transparent
      hist[0][data[i]]++;
      hist[1][data[i + 1]]++;
      hist[2][data[i + 2]]++;
      n++;
    }
  }
  if (n === 0) return { r: 0, g: 0, b: 0, lum: 0, sat: 1 };
  const median = (hh: Uint32Array) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hh[v];
      if (acc >= n / 2) return v;
    }
    return 255;
  };
  const r = median(hist[0]);
  const g = median(hist[1]);
  const b = median(hist[2]);
  const mx = Math.max(r, g, b);
  return { r, g, b, lum: lumOf(r, g, b), sat: mx === 0 ? 1 : (mx - Math.min(r, g, b)) / mx };
}

/**
 * Gains that make a neutral, light backdrop look like clean light. Anything else (dark floor, coloured wall, a garment
 * filling the frame) is left alone, because it would be a guess.
 */
export function lightingGains(bd: Backdrop): Gains {
  if (bd.lum < 100 || bd.sat > 0.2) return IDENTITY;
  const exposure = clamp(TARGET / bd.lum, 0.9, 1.4);
  // A cast is only corrected when the backdrop is nearly grey; a warm-white wall isn't a cast we should remove entirely.
  const cast = bd.sat <= 0.1 ? [clamp(bd.lum / Math.max(1, bd.r), 0.92, 1.08), clamp(bd.lum / Math.max(1, bd.g), 0.92, 1.08), clamp(bd.lum / Math.max(1, bd.b), 0.92, 1.08)] : [1, 1, 1];
  const g: Gains = { exposure, r: cast[0], g: cast[1], b: cast[2] };
  const near = (x: number) => Math.abs(x - 1) < 0.03;
  return near(g.exposure) && near(g.r) && near(g.g) && near(g.b) ? IDENTITY : g;
}

/** Soft shoulder so brightening never flattens white garments into pure 255. */
export const shoulder = (v: number) => (v <= 225 ? v : 225 + 30 * (1 - Math.exp(-(v - 225) / 30)));

/** In place, RGBA. Alpha is untouched. */
export function applyGains(data: Uint8ClampedArray, g: Gains): void {
  if (g === IDENTITY) return;
  const lut = [new Uint8ClampedArray(256), new Uint8ClampedArray(256), new Uint8ClampedArray(256)];
  const per = [g.r, g.g, g.b];
  for (let c = 0; c < 3; c++) for (let v = 0; v < 256; v++) lut[c][v] = Math.round(shoulder(v * g.exposure * per[c]));
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[0][data[i]];
    data[i + 1] = lut[1][data[i + 1]];
    data[i + 2] = lut[2][data[i + 2]];
  }
}

/** Cleans the soft, fuzzy edge a segmentation mask leaves: low alpha goes to 0, high alpha to 255. */
export function refineAlpha(data: Uint8ClampedArray, lo = 0.12, hi = 0.9): void {
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i] / 255;
    if (a <= lo) data[i] = 0;
    else if (a >= hi) data[i] = 255;
    else {
      const t = (a - lo) / (hi - lo);
      data[i] = Math.round(255 * t * t * (3 - 2 * t));
    }
  }
}
