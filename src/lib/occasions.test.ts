import { describe, expect, it } from "vitest";
import { LOOK_CATEGORIES, savedForCategory } from "./occasions";
import type { Outfit } from "../types";

const look = (id: string, name: string, ids: string[], createdAt: number, extra: Partial<Outfit> = {}) =>
  ({ id, name, aesthetic: "chic", occasion: "dinner", items: ids.map((itemId) => ({ itemId, role: "x" })), saved: true, createdAt, ...extra }) as unknown as Outfit;

describe("savedForCategory", () => {
  const evening = LOOK_CATEGORIES.find((c) => c.id === "evening")!;
  it("shows one look per combination of pieces, newest kept", () => {
    const r = savedForCategory([look("a", "Slit Dress Evening", ["d1", "s1"], 1), look("b", "Slit Dress Night Out", ["s1", "d1"], 2), look("c", "Other", ["t1", "b1"], 3)], evening);
    expect(r.map((o) => o.id)).toEqual(["c", "b"]);
  });
  it("keeps looks that only share some pieces", () => {
    expect(savedForCategory([look("a", "x", ["d1", "s1"], 1), look("b", "y", ["d1", "s2"], 2)], evening)).toHaveLength(2);
  });
  it("ignores unsaved looks", () => {
    expect(savedForCategory([look("a", "x", ["d1"], 1, { saved: false })], evening)).toHaveLength(0);
  });
});

import { aestheticCategory, categoryById, cleanCards, inspirationList, matchesCategory } from "./occasions";
import { DEFAULT_SETTINGS } from "../types";

describe("inspiration cards", () => {
  it("matches looks by aesthetic text, not occasion", () => {
    const chic = aestheticCategory("Chic");
    expect(matchesCategory(look("a", "x", ["a"], 1, { aesthetic: "Effortless Chic", occasion: "work" }), chic)).toBe(true);
    expect(matchesCategory(look("a", "Chic Night", ["a"], 1, { aesthetic: "Boho", occasion: "chic" }), chic)).toBe(false);
  });
  it("ids round-trip", () => {
    expect(categoryById("aes:Old Money")?.label).toBe("Old Money");
    expect(categoryById("aes:")).toBeUndefined();
    expect(categoryById("work")?.label).toBe("Work Days");
  });
  it("default list puts profile aesthetics first; a saved list wins", () => {
    const withProfile = { ...DEFAULT_SETTINGS, profile: { ...DEFAULT_SETTINGS.profile, aesthetics: ["Parisian", "Edgy"] } };
    expect(inspirationList(withProfile).slice(0, 3)).toEqual(["Parisian", "Edgy", "Chic"]);
    expect(inspirationList({ ...withProfile, inspirationCards: ["Boho"] })).toEqual(["Boho"]);
    expect(inspirationList({ ...withProfile, inspirationCards: [] })).toEqual([]);
  });
  it("cleans names: trims, drops blanks and case-insensitive repeats, caps at 12", () => {
    expect(cleanCards([" Chic ", "chic", "", "Quiet   Luxury"])).toEqual(["Chic", "Quiet Luxury"]);
    expect(cleanCards(Array.from({ length: 20 }, (_, i) => `S${i}`))).toHaveLength(12);
  });
});

import { categoryFor, categoryOfCard, defaultOccasionCards, occasionCardList } from "./occasions";
import { artFor, firstEmoji, moveArt } from "./cardart";

describe("occasion cards", () => {
  it("defaults to the four built-ins", () => {
    expect(occasionCardList(DEFAULT_SETTINGS).map((c) => c.label)).toEqual(["Work Days", "Evenings", "Casual Weekends", "Date Night"]);
  });
  it("a renamed built-in keeps its matching rules", () => {
    const c = categoryOfCard({ id: "work", label: "Office", base: "work" });
    expect(c.label).toBe("Office");
    expect(c.keywords).toContain("office");
    expect(matchesCategory(look("a", "x", ["a"], 1, { occasion: "work meeting" }), c)).toBe(true);
  });
  it("a custom card matches its own words", () => {
    const s = { ...DEFAULT_SETTINGS, occasionCards: [...defaultOccasionCards(), { id: "occ:1", label: "Wedding Guest" }] };
    const c = categoryFor("occ:1", s)!;
    expect(c.occasion).toBe("Wedding Guest");
    expect(matchesCategory(look("a", "x", ["a"], 1, { occasion: "wedding" }), c)).toBe(true);
    expect(matchesCategory(look("a", "x", ["a"], 1, { occasion: "work" }), c)).toBe(false);
    expect(categoryFor("nope", s)).toBeUndefined();
  });
});

describe("card art", () => {
  it("starting stickers, user choice wins, empty string means none", () => {
    expect(artFor({}, "evening").emoji).toBe("🍷");
    expect(artFor({ evening: { emoji: "🥂" } }, "evening").emoji).toBe("🥂");
    expect(artFor({ evening: { emoji: "" } }, "evening").emoji).toBe("");
    expect(artFor({}, "occ:9").emoji).toBe("");
  });
  it("finds the first emoji in typed text, including multi-part ones", () => {
    expect(firstEmoji("hi 🍷 there")).toBe("🍷");
    expect(firstEmoji("🕶️")).toBe("🕶️");
    expect(firstEmoji("👩🏽‍💻 x")).toBe("👩🏽‍💻");
    expect(firstEmoji("no emoji here 123")).toBe("");
  });
  it("moves art when a card is renamed", () => {
    expect(moveArt({ "aes:Chic": { emoji: "🕶️" } }, "aes:Chic", "aes:Edgy")).toEqual({ "aes:Edgy": { emoji: "🕶️" } });
    expect(moveArt({}, "a", "b")).toEqual({});
  });
});
