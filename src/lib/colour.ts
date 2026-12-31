// Deterministic colour extraction: no LLM involved. Works on raw RGBA pixel data.

export const PALETTE: Record<string, [number, number, number]> = {
  black: [20, 20, 20],
  white: [245, 245, 245],
  grey: [128, 128, 128],
  "light grey": [205, 205, 208],
  charcoal: [64, 64, 68],
  cream: [240, 230, 205],
  beige: [215, 195, 165],
  tan: [190, 150, 105],
  brown: [100, 65, 40],
  camel: [195, 150, 90],
  navy: [25, 35, 80],
  blue: [50, 95, 190],
  "light blue": [160, 195, 230],
  denim: [70, 100, 140],
  teal: [20, 120, 120],
  green: [50, 130, 70],
  olive: [110, 110, 50],
  khaki: [175, 165, 110],
  yellow: [235, 205, 60],
  orange: [230, 125, 40],
  red: [195, 35, 40],
  burgundy: [105, 25, 45],
  pink: [235, 150, 175],
  "hot pink": [225, 50, 130],
  purple: [110, 60, 150],
  lavender: [190, 170, 220],
  gold: [205, 165, 55],
  silver: [195, 195, 200],
};

function dist2(a: number[], b: number[]) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  // weight green a bit more, closer to perceived difference
  return dr * dr * 0.9 + dg * dg * 1.2 + db * db * 0.9;
}

export function nearestColourName(rgb: [number, number, number]): string {
  let best = "grey";
  let bestD = Infinity;
  for (const [name, c] of Object.entries(PALETTE)) {
    const d = dist2(rgb, c);
    if (d < bestD) {
      bestD = d;
      best = name;
    }
  }
  return best;
}

/**
 * For photos whose background was NOT removed: estimate the backdrop colour from the
 * image border and ignore pixels close to it, so the garment (not the wall/floor) is named.
 * Falls back to counting everything if almost nothing is left.
 */
export function dominantColoursIgnoringBackdrop(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  max = 3,
  minShare = 0.12,
  tolerance = 24,
): string[] {
  const ring = Math.max(2, Math.round(Math.min(width, height) * 0.04));
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (x >= ring && x < width - ring && y >= ring && y < height - ring) continue;
      const i = (y * width + x) * 4;
      rs.push(data[i]);
      gs.push(data[i + 1]);
      bs.push(data[i + 2]);
    }
  }
  if (rs.length === 0) return dominantColours(data, max, minShare);
  const med = (a: number[]) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)];
  const bg = [med(rs), med(gs), med(bs)];
  const tol2 = tolerance * tolerance;
  const kept: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    const dr = data[i] - bg[0], dg = data[i + 1] - bg[1], db = data[i + 2] - bg[2];
    if (dr * dr + dg * dg + db * db > tol2) kept.push(data[i], data[i + 1], data[i + 2], data[i + 3]);
  }
  if (kept.length / 4 < (data.length / 4) * 0.03) return dominantColours(data, max, minShare);
  return dominantColours(new Uint8ClampedArray(kept), max, minShare);
}

/**
 * Returns up to `max` colour names ordered by pixel share. Ignores transparent
 * pixels. Colours that cover less than `minShare` of the garment are dropped.
 */
export function dominantColours(
  data: Uint8ClampedArray | Uint8Array,
  max = 3,
  minShare = 0.12,
): string[] {
  const counts = new Map<string, number>();
  let total = 0;
  // sample every 3rd pixel for speed
  for (let i = 0; i < data.length; i += 12) {
    const a = data[i + 3];
    if (a < 200) continue;
    const name = nearestColourName([data[i], data[i + 1], data[i + 2]]);
    counts.set(name, (counts.get(name) ?? 0) + 1);
    total++;
  }
  if (total === 0) return [];
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .filter(([, n], idx) => idx === 0 || n / total >= minShare)
    .slice(0, max)
    .map(([name]) => name);
}
