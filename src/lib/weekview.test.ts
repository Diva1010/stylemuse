import { describe, expect, it } from "vitest";
import { rotatedCount, suggestions, weekOutlook } from "./weekview";
import type { Outfit, WardrobeItem } from "../types";

const day = (hi: number, rain: number) => ({ hi, lo: hi - 10, rain, wind: 0, text: "" });
const item = (id: string, category: string, name = id, createdAt = Date.parse("2026-12-28")): WardrobeItem => ({ id, category, name, subcategory: "", material: "", createdAt }) as WardrobeItem;

describe("week view", () => {
  it("sums up the forecast, or says nothing without one", () => {
    expect(weekOutlook([])).toBeNull();
    expect(weekOutlook([day(50, 90), day(60, 80), day(55, 0)])).toEqual({ headline: "Rainy week ahead", avgHigh: 55, avgRain: 57 });
    expect(weekOutlook([day(60, 0), day(60, 40), day(60, 0)])!.headline).toBe("Rain on 1 day");
    expect(weekOutlook([day(70, 0)])!.headline).toBe("Dry week ahead");
  });
  it("counts long-unworn pieces that made it into the plan", () => {
    const items = [item("old", "top", "old", Date.parse("2026-01-01")), item("new", "top")];
    const look = { items: [{ itemId: "old" }, { itemId: "new" }] } as Outfit;
    expect(rotatedCount([look], items, [], "2026-12-29")).toBe(1);
  });
  it("suggests owned pieces on weekdays and moods at the weekend", () => {
    const items = [item("k", "top", "Cozy Knit"), item("p", "outerwear", "Puffer")];
    expect(suggestions("2026-12-31", items, day(50, 100)).map((s) => s.pin)).toEqual(["k", "p"]);
    expect(suggestions("2026-12-31", items, day(50, 100), new Set(["k", "p"])).map((s) => s.pin)).toEqual(["k", "p"]); // nothing else to offer
    expect(suggestions("2027-01-02", items, undefined).map((s) => s.label)).toEqual(["Casual Night", "Dressy"]);
    expect(suggestions("2026-12-31", [], undefined)).toEqual([]);
  });
});
