import { describe, expect, it } from "vitest";
import { IDENTITY, applyGains, lightingGains, measureBackdrop, refineAlpha, shoulder } from "./lighting";

/** w x h image: `bg` everywhere, `fg` in the middle block. */
const img = (w: number, h: number, bg: number[], fg: number[]) => {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inside = x > w * 0.2 && x < w * 0.8 && y > h * 0.2 && y < h * 0.8;
      const c = inside ? fg : bg;
      d.set([c[0], c[1], c[2], 255], (y * w + x) * 4);
    }
  return d;
};

describe("lighting", () => {
  it("measures the backdrop from the border, not the garment", () => {
    const bd = measureBackdrop(img(100, 100, [200, 200, 200], [10, 10, 10]), 100, 100);
    expect(bd.r).toBe(200);
    expect(bd.sat).toBeLessThan(0.01);
  });
  it("brightens an under-exposed neutral backdrop", () => {
    const g = lightingGains(measureBackdrop(img(100, 100, [180, 180, 180], [0, 0, 0]), 100, 100));
    expect(g.exposure).toBeGreaterThan(1.25);
    expect(g.exposure).toBeLessThanOrEqual(1.4);
  });
  it("leaves a properly lit backdrop alone", () => {
    expect(lightingGains(measureBackdrop(img(100, 100, [238, 238, 238], [0, 0, 0]), 100, 100))).toBe(IDENTITY);
  });
  it("does not guess when the backdrop is dark or coloured", () => {
    expect(lightingGains(measureBackdrop(img(100, 100, [60, 60, 60], [200, 200, 200]), 100, 100))).toBe(IDENTITY);
    expect(lightingGains(measureBackdrop(img(100, 100, [200, 120, 120], [0, 0, 0]), 100, 100))).toBe(IDENTITY);
  });
  it("a garment filling the frame (dark border) is not 'corrected'", () => {
    expect(lightingGains(measureBackdrop(img(100, 100, [20, 20, 20], [20, 20, 20]), 100, 100))).toBe(IDENTITY);
  });
  it("removes a mild cast on a near-grey backdrop, capped", () => {
    const g = lightingGains(measureBackdrop(img(100, 100, [222, 214, 200], [0, 0, 0]), 100, 100));
    expect(g.b).toBeGreaterThan(g.r); // blue lifted relative to red
    expect(Math.max(g.r, g.g, g.b)).toBeLessThanOrEqual(1.08 + 1e-9);
  });
  it("keeps dark pieces dark and never clips whites to flat 255", () => {
    const d = new Uint8ClampedArray([5, 5, 5, 255, 250, 250, 250, 255]);
    applyGains(d, { exposure: 1.35, r: 1, g: 1, b: 1 });
    expect(d[0]).toBeLessThan(12);
    expect(d[4]).toBeLessThan(255);
    expect(shoulder(200)).toBe(200);
    expect(shoulder(400)).toBeLessThanOrEqual(255);
  });
  it("refineAlpha snaps the fringe and keeps the middle of a soft edge", () => {
    const d = new Uint8ClampedArray([0, 0, 0, 10, 0, 0, 0, 128, 0, 0, 0, 250]);
    refineAlpha(d);
    expect([d[3], d[11]]).toEqual([0, 255]);
    expect(d[7]).toBeGreaterThan(80);
    expect(d[7]).toBeLessThan(180);
  });
});
