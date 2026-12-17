import { beforeEach, describe, expect, it, vi } from "vitest";
import { CURATED_TRENDS } from "../data/trends";
import { activeTrends, findTrend, garmentFor, LIVE_KEY, liveTrends, pieceGroups } from "./trendsource";
import { lookStatus } from "./curatedtrends";
import { buildTrendPrompt, parsePieces, parseTrends, type TrendReport } from "./trends";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() });

const rep = (over: Partial<TrendReport> = {}): TrendReport => ({
  trends: [
    { name: "Butter Yellow", what: "w", howToWear: "h", lookFor: "l", photo: "butter yellow cardigan", pieces: [{ category: "top", label: "butter yellow cardigan" }, { category: "bottom", label: "white midi skirt" }, { category: "shoes", label: "ballet flats" }] },
    { name: "Old one", what: "w", howToWear: "h", lookFor: "l" },
    { name: "Plaid", what: "w", howToWear: "h", lookFor: "l", pieces: [{ category: "outerwear", label: "plaid overshirt" }, { category: "bottom", label: "straight jeans" }] },
  ],
  sources: [{ title: "Vogue", url: "https://vogue.com/x" }],
  createdAt: Date.now(),
  key: "December 2026|Fremont, CA, USA|",
  ...over,
});

beforeEach(() => localStorage.clear());

describe("live trend pieces against the wardrobe", () => {
  const it0 = (category: string, name: string, colours: string[]) => ({ id: name, name, category, subcategory: "", colours, pattern: "solid", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: new Blob(), thumb: new Blob(), createdAt: 0, updatedAt: 0 }) as never;
  it("wants the noun and the colour", () => {
    expect(pieceGroups("white midi skirt")).toEqual([["skirt"], ["white"]]);
    expect(pieceGroups("ballet flats")).toEqual([["ballet", "flats"]]);
  });
  it("a black skirt is only similar to a white midi skirt; a white skirt is owned", () => {
    const t = liveTrends(rep())[0];
    const black = lookStatus([it0("bottom", "Black skirt", ["black"])], t).rows.find((r) => r.piece.label === "White midi skirt")!;
    expect(black.owned).toBeNull();
    expect(black.close?.name).toBe("Black skirt");
    const white = lookStatus([it0("bottom", "Cream skirt", ["white"])], t).rows.find((r) => r.piece.label === "White midi skirt")!;
    expect(white.owned?.name).toBe("Cream skirt");
  });
});

describe("live trends from Gemini", () => {
  it("asks for the outfit pieces and a photo search", () => {
    expect(buildTrendPrompt({ monthYear: "December 2026", place: "Fremont", aesthetics: [] })).toMatch(/category: piece/);
  });
  it("parses pieces and drops unknown categories", () => {
    expect(parsePieces("bottom: wide-leg jeans; top: fitted tee; nonsense: x; shoes: white sneakers.")).toEqual([
      { category: "bottom", label: "wide-leg jeans" },
      { category: "top", label: "fitted tee" },
      { category: "shoes", label: "white sneakers" },
    ]);
    const t = parseTrends("TREND: Relaxed Denim | what | wear | look | bottom: wide jeans; top: tee; shoes: sneakers | wide leg jeans outfit");
    expect(t[0].pieces).toHaveLength(3);
    expect(t[0].photo).toBe("wide leg jeans outfit");
    expect(parseTrends("TREND: A | b | c | d")[0].pieces).toBeUndefined(); // an older-style line still works
  });
  it("turns live trends with an outfit into the same shape as curated ones", () => {
    const t = liveTrends(rep());
    expect(t.map((x) => x.name)).toEqual(["Butter Yellow", "Plaid"]); // the one without pieces is skipped
    expect(t[0].look[0]).toMatchObject({ hero: true, garment: "jacket", categories: ["top", "outerwear"] });
    expect(t[0].look.map((p) => p.garment)).toEqual(["jacket", "skirt", "sneakers"]);
    expect(t[0].tag).toBe("Tops");
    expect(t[0].sources[0].title).toBe("Vogue");
  });
  it("picks a sticker from the words, else from the category", () => {
    expect(garmentFor("bottom", "wide-leg denim")).toBe("jeans");
    expect(garmentFor("accessory", "gold hoop earrings")).toBe("earrings");
    expect(garmentFor("shoes", "chunky lug boots")).toBe("boots");
    expect(garmentFor("outerwear", "shearling gilet")).toBe("coat");
  });
  it("uses the live list only when it is recent, for this place, and not switched off", () => {
    const place = "Fremont, CA, USA";
    expect(activeTrends(rep(), place, true).live).toBe(true);
    expect(activeTrends(rep(), place, false).trends).toBe(CURATED_TRENDS);
    expect(activeTrends(rep(), "Oakland", true).live).toBe(false);
    expect(activeTrends(rep({ createdAt: Date.now() - 30 * 86400000 }), place, true).live).toBe(false);
    expect(activeTrends(null, place, true).live).toBe(false);
    expect(activeTrends(rep({ trends: [rep().trends[1]] }), place, true).live).toBe(false); // nothing usable
  });
  it("finds a live trend by id for the detail page", () => {
    localStorage.setItem(LIVE_KEY, JSON.stringify(rep()));
    expect(findTrend("live-0")?.name).toBe("Butter Yellow");
    expect(findTrend("loose-jeans")?.name).toBe("Relaxed Denim");
    expect(findTrend("live-9")).toBeUndefined();
  });
});

describe("live trends follow the lens", () => {
  it("asks for the chosen fashion and ignores a report made for another lens", () => {
    const base = { monthYear: "December 2026", place: "Oakland", aesthetics: [] as string[] };
    expect(buildTrendPrompt({ ...base, lens: "men" })).toContain("MEN'S fashion only");
    expect(buildTrendPrompt({ ...base, lens: "women" })).toContain("WOMEN'S fashion only");
    expect(buildTrendPrompt({ ...base, lens: "all" })).not.toContain("only.");
    const rep = { trends: [], sources: [], createdAt: 1000, key: "December 2026|Oakland|", lens: "men" as const };
    expect(activeTrends(rep as never, "Oakland", true, 1000, "women").live).toBe(false);
  });
});
