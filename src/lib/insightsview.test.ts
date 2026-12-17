import { describe, expect, it } from "vitest";
import { aestheticShares, periodStats, repetitionLabel, wearsInWindow } from "./insightsview";
import type { Outfit, WardrobeItem, WearLog } from "../types";

const item = (id: string, category: string, colour = "black"): WardrobeItem => ({ id, name: id, category, colours: [colour] } as unknown as WardrobeItem);
const wear = (id: string, date: string, itemIds: string[]): WearLog => ({ id, date, itemIds, createdAt: 0 });
const look = (aesthetic: string, saved = true, feedback: Outfit["feedback"] = null): Outfit => ({ aesthetic, saved, feedback } as unknown as Outfit);

describe("insights view data", () => {
  const items = [item("t1", "top"), item("b1", "bottom"), item("t2", "top"), item("s1", "shoes")];
  const wears = [wear("a", "2026-12-12", ["t1", "b1"]), wear("b", "2026-12-01", ["t2"]), wear("c", "2026-10-20", ["s1"])];
  it("windows wears by days back from today", () => {
    expect(wearsInWindow(wears, "2026-12-13", 7).map((w) => w.id)).toEqual(["a"]);
    expect(wearsInWindow(wears, "2026-12-13", 30).map((w) => w.id)).toEqual(["a", "b"]);
    expect(wearsInWindow(wears, "2026-12-13", 90).map((w) => w.id)).toEqual(["a", "b", "c"]);
  });
  it("computes period stats from only the window", () => {
    const s = periodStats(items, wears, [], "2026-12-13", 30);
    expect(s.pieces).toBe(4);
    expect(s.outfitsWorn).toBe(2);
    expect(s.wornPieces).toBe(3);
    expect(s.utilisation).toBeCloseTo(0.75);
    expect(s.topCategory?.category).toBe("top");
    expect(periodStats(items, wears, [], "2026-12-13", 7).utilisation).toBeCloseTo(0.5);
  });
  it("has no utilisation for an empty wardrobe", () => {
    expect(periodStats([], [], [], "2026-12-13", 30).utilisation).toBeNull();
  });
  it("needs a few saved or liked looks before showing a personality", () => {
    expect(aestheticShares([look("chic"), look("chic")])).toBeNull();
    const r = aestheticShares([look("chic"), look("Chic"), look("minimalist"), look("x", false, "like"), look("y", true, "dislike")])!;
    expect(r.map((x) => x.name)).toEqual(["chic", "minimalist", "x"]);
    expect(r[0].share).toBeCloseTo(0.5);
  });
  it("words the repetition rate", () => {
    expect(repetitionLabel(0.1)).toMatch(/variety/);
    expect(repetitionLabel(0.4)).toMatch(/favourites/);
    expect(repetitionLabel(0.8)).toMatch(/same/);
  });
});
