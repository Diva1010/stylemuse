import { describe, expect, it } from "vitest";
import type { Category } from "../types";
import { PICTURE_SECTIONS, closetSet, planCloset, sectionFor, type ClosetSet } from "./closet";

const item = (category: Category, subcategory = "", name = "") => ({ category, subcategory, name });
const SETS: ClosetSet[] = ["women", "men", "neutral"];

describe("closet pictures by lens", () => {
  it("uses the women and men sets for those lenses, neutral otherwise", () => {
    expect(closetSet("women")).toBe("women");
    expect(closetSet("men")).toBe("men");
    expect(closetSet("neutral")).toBe("neutral");
    expect(closetSet("all")).toBe("neutral");
    expect(closetSet(undefined)).toBe("neutral");
  });
  it("has a rectangle for every section in every overview picture", async () => {
    for (const set of SETS)
      for (const shape of ["wide", "tall"]) {
        const file = await import(`../data/closet/${set}-overview-${shape}.json`);
        expect(Object.keys(file.default.sections).sort()).toEqual([...PICTURE_SECTIONS[set]].sort());
      }
  });
});

describe("section for an item", () => {
  it.each([
    [item("outerwear", "coat"), "coats", "coats", "coats"],
    [item("top", "blouse"), "tops", "shirts", "tops"],
    [item("bottom", "skirt"), "skirts-pants", "trousers", "bottoms"],
    [item("bottom", "jeans"), "skirts-pants", "trousers", "bottoms"],
    [item("dress", "midi dress"), "dresses", "dresses", "dresses"],
    [item("shoes", "loafers"), "shoes", "shoes", "shoes"],
    [item("accessory", "bag"), "bags-accessories", "accessories", "bags"],
    [item("accessory", "", "Canvas tote"), "bags-accessories", "accessories", "bags"],
    [item("accessory", "watch"), "bags-accessories", "accessories", "accessories"],
    [item("accessory", "belt", "Belt bag strap"), "bags-accessories", "accessories", "accessories"],
    [item("other"), "other", "other", "other"],
  ])("%o", (it_, women, men, neutral) => {
    expect([sectionFor(it_, "women"), sectionFor(it_, "men"), sectionFor(it_, "neutral")]).toEqual([women, men, neutral]);
  });

  it("files suits for men only, and not swimsuits, tracksuits or suit shoes", () => {
    for (const s of [item("outerwear", "suit"), item("other", "", "Navy tuxedo"), item("bottom", "trousers", "Grey suit trousers")]) expect(sectionFor(s, "men")).toBe("suits");
    expect(sectionFor(item("outerwear", "suit"), "women")).toBe("coats");
    expect(sectionFor(item("bottom", "swim suit"), "men")).toBe("trousers");
    expect(sectionFor(item("top", "bodysuit"), "men")).toBe("shirts");
    expect(sectionFor(item("outerwear", "tracksuit top"), "men")).toBe("coats");
    expect(sectionFor(item("shoes", "", "Suit shoes"), "men")).toBe("shoes");
  });
});

describe("what the room shows", () => {
  const ids = (s: { id: string }[]) => s.map((x) => x.id);

  it("never shows Dresses in the men's picture; a man's dresses are an extra button", () => {
    expect(ids(planCloset([], "men").inPicture)).not.toContain("dresses");
    const plan = planCloset([item("dress")], "men");
    expect(ids(plan.inPicture)).not.toContain("dresses");
    expect(ids(plan.extras)).toEqual(["dresses"]);
  });

  it("shows neutral Dresses and Bags only when they hold something", () => {
    expect(ids(planCloset([], "neutral").inPicture)).toEqual(["coats", "tops", "bottoms", "shoes", "accessories"]);
    expect(ids(planCloset([item("dress"), item("accessory", "bag")], "neutral").inPicture)).toEqual(PICTURE_SECTIONS.neutral);
  });

  it("shows empty women's sections", () => {
    expect(ids(planCloset([], "women").inPicture)).toEqual(PICTURE_SECTIONS.women);
  });

  it("puts each item in exactly one section", () => {
    const all = [item("top"), item("bottom", "skirt"), item("dress"), item("outerwear", "suit"), item("shoes"), item("accessory", "bag"), item("accessory", "watch"), item("other")];
    for (const set of SETS) {
      const plan = planCloset(all, set);
      const placed = [...plan.inPicture, ...plan.extras].flatMap((s) => s.items);
      expect(placed).toHaveLength(all.length);
      expect(new Set(placed).size).toBe(all.length);
    }
  });
});
