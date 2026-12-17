import { describe, expect, it } from "vitest";
import { accessoryCard, altAesthetics, shortReasons } from "./accessories";
import type { Outfit, WardrobeItem } from "../types";

const it_ = (id: string, category: string, name: string, subcategory = ""): WardrobeItem => ({ id, category, name, subcategory } as WardrobeItem);
const outfit = (ids: string[]): Outfit => ({ items: ids.map((id) => ({ itemId: id, role: "x" })) } as Outfit);

describe("accessoryCard", () => {
  const wardrobe = [it_("t", "top", "Tee"), it_("s1", "shoes", "White trainers", "sneakers"), it_("s2", "shoes", "Black boots", "boots"), it_("w", "accessory", "Silver watch", "watch")];
  it("finds an owned watch for a watch suggestion", () => {
    const c = accessoryCard("a minimalist silver watch", outfit(["t", "s1"]), wardrobe);
    expect(c.emoji).toBe("⌚");
    expect(c.owned?.id).toBe("w");
  });
  it("does not offer a second pair of shoes when the look has shoes", () => {
    expect(accessoryCard("white leather trainers", outfit(["t", "s2"]), wardrobe).owned).toBeNull();
  });
  it("offers shoes when the look has none", () => {
    expect(accessoryCard("white leather trainers", outfit(["t"]), wardrobe).owned?.id).toBe("s1");
  });
  it("unknown suggestions get the generic card", () => {
    expect(accessoryCard("a pop of colour", outfit(["t"]), wardrobe)).toMatchObject({ emoji: "🛍️", owned: null });
  });
});
describe("helpers", () => {
  it("splits reasons", () => expect(shortReasons("One. Two! Three? Four.")).toEqual(["One.", "Two!", "Three?"]));
  it("alt aesthetics skip the current one", () => {
    expect(altAesthetics("Parisian chic")).not.toContain("Parisian");
    expect(altAesthetics("").length).toBe(4);
  });
});
