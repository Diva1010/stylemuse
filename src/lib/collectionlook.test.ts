import { describe, expect, it } from "vitest";
import { SAME_AS_EXISTING, createCollectionLook } from "./collectionlook";
import { NoOutfitsError, type StyleContext } from "./stylist";
import type { Outfit, WardrobeItem } from "../types";

const item = (id: string, name: string, category: string) => ({ id, name, category }) as unknown as WardrobeItem;
const items = [item("t1", "Cream top", "top"), item("t2", "White tee", "top"), item("b1", "Black skirt", "bottom"), item("s1", "Boots", "shoes")];
const look = (id: string, ids: string[], extra: Partial<Outfit> = {}) =>
  ({ id, name: id, aesthetic: "chic", occasion: "", items: ids.map((itemId) => ({ itemId, role: "x" })), warnings: [], saved: true, createdAt: 1, ...extra }) as unknown as Outfit;
const ctx = { request: "r", presets: [], occasion: "", count: 1, preferences: "" } as unknown as StyleContext;
const cfg = { apiKey: "k", model: "m", requestIntervalMs: 0 };

describe("createCollectionLook", () => {
  it("tells the stylist about every saved look", async () => {
    let seen: string[] = [];
    const gen = async (_c: unknown, _i: unknown, x: StyleContext) => {
      seen = x.avoid ?? [];
      return [look("new", ["t2", "b1", "s1"], { saved: false })];
    };
    await createCollectionLook(cfg, items, ctx, [look("a", ["t1", "b1", "s1"])], { gen: gen as never });
    expect(seen).toEqual(["Cream top + Black skirt + Boots"]);
  });
  it("asks again when it gets the same combination, and returns the different one", async () => {
    const replies = [look("x", ["s1", "b1", "t1"]), look("y", ["t2", "b1", "s1"])];
    let calls = 0;
    const r = await createCollectionLook(cfg, items, ctx, [look("a", ["t1", "b1", "s1"])], { gen: (async () => [replies[calls++]]) as never });
    expect(r.id).toBe("y");
    expect(calls).toBe(2);
  });
  it("keeps a repeat only as a last resort, and says so", async () => {
    const r = await createCollectionLook(cfg, items, ctx, [look("a", ["t1", "b1", "s1"])], { gen: (async () => [look("x", ["t1", "b1", "s1"], { saved: false })]) as never, tries: 2 });
    expect(r.warnings).toContain(SAME_AS_EXISTING);
  });
  it("retries when the stylist returns nothing usable", async () => {
    let calls = 0;
    const gen = async () => {
      if (calls++ === 0) throw new NoOutfitsError("none");
      return [look("ok", ["t2", "b1", "s1"], { saved: false })];
    };
    const r = await createCollectionLook(cfg, items, ctx, [], { gen: gen as never });
    expect(r.id).toBe("ok");
  });
  it("gives up with the stylist's message after the last try, but passes real errors straight through", async () => {
    await expect(createCollectionLook(cfg, items, ctx, [], { gen: (async () => { throw new NoOutfitsError("none"); }) as never, tries: 2 })).rejects.toBeInstanceOf(NoOutfitsError);
    let calls = 0;
    await expect(createCollectionLook(cfg, items, ctx, [], { gen: (async () => { calls++; throw new Error("quota"); }) as never })).rejects.toThrow("quota");
    expect(calls).toBe(1);
  });
});
