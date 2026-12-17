import { describe, expect, it } from "vitest";
import type { WardrobeItem } from "../types";
import { completeYourLook, goesWith, SUGGESTIONS } from "./completelook";

let n = 0;
function item(category: WardrobeItem["category"], name: string, over: Partial<WardrobeItem> = {}): WardrobeItem {
  n++;
  return { id: `k${n}`, name, category, subcategory: "", colours: ["black"], pattern: "solid", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: new Blob(), thumb: new Blob(), createdAt: 0, updatedAt: 0, ...over };
}
const base = [item("top", "Cream sweater"), item("top", "White tee"), item("bottom", "Blue jeans"), item("shoes", "Brown boots")];

describe("complete your look", () => {
  it("suggests only what the wardrobe lacks, never something already owned", () => {
    const wardrobe = [...base, item("accessory", "Tan handbag"), item("accessory", "Gold hoop earrings")];
    const ideas = completeYourLook(wardrobe, "cold", 8);
    const ids = ideas.map((i) => i.s.id);
    expect(ids).not.toContain("bag");
    expect(ids).not.toContain("earrings");
    expect(ids).not.toContain("boots"); // Brown boots
    expect(ideas.length).toBeGreaterThanOrEqual(3);
    expect(ideas.length).toBeLessThanOrEqual(8);
  });
  it("shows nothing when everything is owned", () => {
    const all = SUGGESTIONS.map((s) => item(s.categories[0], s.groups[0][0]));
    expect(completeYourLook([...base, ...all], "mild")).toEqual([]);
  });
  it("lets the weather and trends move the order", () => {
    const cold = completeYourLook(base, "cold", 8).map((i) => i.s.id);
    const warm = completeYourLook(base, "warm", 8).map((i) => i.s.id);
    expect(cold.indexOf("scarf")).toBeLessThan(warm.indexOf("scarf"));
    expect(warm.indexOf("sunglasses")).toBeLessThan(cold.indexOf("sunglasses"));
  });
  it("never suggests an accessory when nothing in the wardrobe could go with it", () => {
    const ideas = completeYourLook([item("shoes", "Boots")], "mild");
    expect(ideas.every((i) => i.s.pairsWith.length > 0)).toBe(true);
  });
  it("shows what an item would go with", () => {
    const belt = SUGGESTIONS.find((s) => s.id === "belt")!;
    const w = goesWith([...base, item("dress", "Black dress")], belt);
    expect(w.every((i) => belt.pairsWith.includes(i.category))).toBe(true);
    expect(w.length).toBeGreaterThan(0);
  });
});
