import { describe, expect, it } from "vitest";
import { retone, toneColour } from "./skin";

const px = (...v: number[]) => new Uint8ClampedArray(v);

describe("skin tone", () => {
  it("knows its tones and leaves the pictures alone without one", () => {
    expect(toneColour("amber")).toEqual([0x74, 0x45, 0x2c]);
    expect(toneColour(undefined)).toBeNull();
    expect(toneColour("purple")).toBeNull();
  });
  it("moves only the marked pixels, and the base colour lands on the tone", () => {
    const pixels = px(200, 150, 120, 255, 200, 150, 120, 255);
    retone(pixels, px(0, 0, 0, 255, 0, 0, 0, 0), [200, 150, 120], [100, 75, 60]);
    expect([...pixels]).toEqual([100, 75, 60, 255, 200, 150, 120, 255]);
  });
  it("lightens without burning out highlights", () => {
    const pixels = px(250, 250, 250, 255);
    retone(pixels, px(0, 0, 0, 255), [200, 150, 120], [240, 210, 190]);
    expect(Math.max(...pixels.slice(0, 3))).toBeLessThanOrEqual(255);
    expect(pixels[1]).toBeGreaterThan(250);
    expect(pixels[1]).toBeLessThan(255);
  });
});
