import { describe, expect, it } from "vitest";
import { drawnRange, flingTarget, maxOffset, offsetToShow, pieceLeft, snapOffset, type RailSize } from "./rail";

const rail = (count: number): RailSize => ({ count, step: 100, piece: 180, view: 1000, pad: 40 });

describe("closet rail", () => {
  it("does not scroll when everything fits, and hangs it in the middle", () => {
    const r = rail(3);
    expect(maxOffset(r)).toBe(0);
    expect(pieceLeft(0, 0, r)).toBe((1000 - 380) / 2);
    expect(snapOffset(500, r)).toBe(0);
  });

  it("stops at both ends and rests on a whole piece or the far end", () => {
    const r = rail(20); // 2080 wide, 920 of room
    expect(maxOffset(r)).toBe(1160);
    expect(snapOffset(-300, r)).toBe(0);
    expect(snapOffset(249, r)).toBe(200);
    expect(snapOffset(1150, r)).toBe(1160);
    expect(snapOffset(9999, r)).toBe(1160);
  });

  it("a flick carries on in its direction", () => {
    const r = rail(20);
    expect(flingTarget(200, 1, r)).toBe(500);
    expect(flingTarget(500, -1, r)).toBe(200);
    expect(flingTarget(500, 0, r)).toBe(500);
  });

  it("scrolls a piece into view only when it is outside", () => {
    const r = rail(20);
    expect(offsetToShow(3, 0, r)).toBe(0);
    for (const [i, from] of [[15, 0], [1, 1000], [19, 0], [0, 1160]] as const) {
      const at = offsetToShow(i, from, r);
      const left = pieceLeft(i, at, r);
      expect(left).toBeGreaterThanOrEqual(r.pad);
      expect(left + r.piece).toBeLessThanOrEqual(r.view - r.pad);
    }
  });

  it("draws every piece of a short rail and only the nearby ones past 40", () => {
    expect(drawnRange(0, rail(40))).toEqual([0, 39]);
    const [first, last] = drawnRange(5000, rail(200));
    expect(first).toBeGreaterThan(40);
    expect(last - first).toBeLessThan(25);
    expect(drawnRange(0, rail(200))[0]).toBe(0);
  });
});
