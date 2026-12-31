import { describe, expect, it } from "vitest";
import { activitiesText, laundrySaving, previewPieces, previewStats, returnDate, tripLength, wardrobeShades } from "./tripview";
import { capsuleBudget } from "./trip";
import type { WardrobeItem } from "../types";

const count = (p: ReturnType<typeof previewPieces>, k: string) => p.find((x) => x.key === k)!.count;

describe("new trip preview", () => {
  it("counts days inclusively and stays within 1 to 30", () => {
    expect(tripLength("2027-01-06", "2027-01-11")).toBe(6);
    expect(tripLength("2027-01-06", "2027-01-01")).toBe(1);
    expect(tripLength("2027-01-06", "2027-06-01")).toBe(30);
    expect(returnDate("2027-01-06", 6)).toBe("2027-01-11");
  });
  it("joins chips and typed activities", () => {
    expect(activitiesText(["Hiking", "Wedding"], " a museum ")).toBe("Hiking, Wedding, a museum");
    expect(activitiesText([], "")).toBe("");
  });
  it("adds matching pieces with activities and never exceeds the planner's limits", () => {
    const none = previewPieces(5, false, []);
    const some = previewPieces(5, false, ["City Walking", "Nice Dinners", "Business", "Beach Day"]);
    expect(count(none, "dress")).toBe(0);
    expect(count(some, "dress")).toBe(1);
    expect(count(some, "briefcase")).toBe(1);
    expect(count(some, "shoes")).toBeGreaterThan(count(none, "shoes"));
    expect(count(some, "shoes")).toBeLessThanOrEqual(capsuleBudget(5, false).shoes);
    expect(previewStats(some).items).toBeGreaterThan(previewStats(none).items);
  });
  it("packs a suit instead of a dress for menswear", () => {
    const p = previewPieces(5, false, ["Wedding"], "men");
    expect([count(p, "dress"), count(p, "suit")]).toEqual([0, 1]);
  });
  it("only saves with laundry on longer trips", () => {
    expect(laundrySaving(4, [])).toBe(0);
    expect(laundrySaving(14, [])).toBeGreaterThan(20);
  });
  it("uses the wardrobe's colours when there are any", () => {
    const item = (category: string, colour: string) => ({ category, colours: [colour] }) as unknown as WardrobeItem;
    expect(wardrobeShades([item("top", "Navy"), item("bottom", "navy"), item("top", "cream"), item("shoes", "red")])).toEqual({ shades: ["navy", "cream"], own: true });
    expect(wardrobeShades([]).own).toBe(false);
  });
});
