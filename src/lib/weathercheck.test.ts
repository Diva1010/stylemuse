import { describe, expect, it } from "vitest";
import { shoeType, weatherChecks, weatherChip } from "./weathercheck";
import type { WardrobeItem } from "../types";

const item = (category: string, name: string, more: Partial<WardrobeItem> = {}): WardrobeItem => ({ id: name, category, name, subcategory: "", material: "", seasonTags: [], ...more }) as WardrobeItem;
const day = (hi: number, rain = 0) => ({ hi, lo: hi - 10, rain, wind: 0, text: "" });
const tee = item("top", "Tee", { material: "cotton" });
const knit = item("top", "Jumper", { material: "wool" });
const jeans = item("bottom", "Jeans");
const coat = item("outerwear", "Coat");
const boots = item("shoes", "Black boots");
const sandals = item("shoes", "Strappy sandals");
const text = (p: WardrobeItem[], f: ReturnType<typeof day>) => weatherChecks(p, f).map((c) => `${c.ok ? "✓" : "–"} ${c.text}`);

describe("weather checks", () => {
  it("says nothing without a forecast", () => {
    expect(weatherChecks([tee, jeans], null)).toEqual([]);
    expect(weatherChip([tee], null)).toBe("");
  });
  it("mild and dry: only the outer layer", () => {
    expect(text([tee, jeans, boots], day(64))).toEqual(["– No outer layer"]);
    expect(text([tee, coat], day(64))).toEqual(["✓ Outer layer"]);
  });
  it("rain: closed shoes yes or no", () => {
    expect(text([coat, boots], day(64, 80))).toContain("✓ Closed shoes");
    expect(text([coat, sandals], day(64, 80))).toContain("– Open shoes");
    expect(text([coat, item("shoes", "Party shoes")], day(64, 80))).toContain("– Shoe type unknown");
    expect(text([coat], day(64, 80))).toContain("– No shoes");
    expect(text([coat, item("shoes", "Boots", { material: "suede" })], day(64, 80))).toContain("– Shoes may soak through");
    expect(text([coat, sandals], day(64, 29))).toEqual(["✓ Outer layer"]);
  });
  it("cold: looks for warm pieces in material, type or season", () => {
    expect(text([knit, jeans], day(45))).toContain("✓ Warm pieces");
    expect(text([tee, jeans], day(45))).toContain("– Nothing marked warm");
    expect(text([item("top", "Top", { seasonTags: ["winter"] })], day(45))).toContain("✓ Warm pieces");
  });
  it("warm: flags heavy pieces", () => {
    expect(text([tee, jeans], day(80))).toContain("✓ Light pieces");
    expect(text([knit], day(80))).toContain("– Has a warm piece");
  });
  it("reads shoe types", () => {
    expect([boots, sandals, item("shoes", "x", { subcategory: "loafers" }), item("shoes", "y")].map(shoeType)).toEqual(["closed", "open", "closed", "unknown"]);
  });
  it("tags the look", () => {
    expect(weatherChip([coat, boots], day(60, 80))).toBe("Rain-ready");
    expect(weatherChip([tee, sandals], day(60, 80))).toBe("Rain forecast");
    expect(weatherChip([tee], day(64))).toBe("64°F today");
  });
});
