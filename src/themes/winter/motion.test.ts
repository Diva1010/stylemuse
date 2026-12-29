import { describe, expect, it } from "vitest";
import { burstCover, CHANGE_SECONDS, changeMotion, FADE_SECONDS, spring } from "./motion";
import { CHANGE_SWAP_MS } from "./Character";

describe("the person's movement", () => {
  it("springs to its target and settles, even across slow frames", () => {
    for (const dt of [1 / 60, 0.05]) {
      const s = { x: 0, v: 0 };
      let most = 0;
      for (let t = 0; t < 1.5; t += dt) most = Math.max(most, spring(s, 10, dt));
      expect(s.x).toBeCloseTo(10, 1);
      expect(most).toBeLessThan(10.5);
    }
  });

  it("hops with only a slight squash, and lands where it started", () => {
    for (let k = 0; k <= 1.001; k += 0.01) {
      const m = changeMotion(k);
      expect(m.sx).toBeGreaterThanOrEqual(0.9);
      expect(m.sx).toBeLessThanOrEqual(1.1);
      expect(m.hop).toBeGreaterThanOrEqual(0);
    }
    expect(changeMotion(1)).toEqual({ hop: 0, sx: 1, sy: 1 });
  });

  it("covers the whole cross-fade with the burst", () => {
    const swap = CHANGE_SWAP_MS / 1000;
    expect(swap).toBeCloseTo(CHANGE_SECONDS / 2);
    for (let t = swap; t <= swap + FADE_SECONDS; t += 0.01) expect(burstCover(t)).toBeCloseTo(1);
    expect(burstCover(0)).toBe(0);
    expect(burstCover(CHANGE_SECONDS)).toBe(0);
  });
});
