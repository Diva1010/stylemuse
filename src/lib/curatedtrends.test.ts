import { describe, expect, it } from "vitest";
import { CURATED_AS_OF, CURATED_TRENDS } from "../data/trends";
import { curatedAge, curatedIsStale, itemText, matchesTrend, STALE_DAYS, climateNow, lookStatus, piecesFor, similarPieces, trendsForClimate, trendsForWardrobe } from "./curatedtrends";
import type { WardrobeItem } from "../types";

let n = 0;
function item(category: WardrobeItem["category"], name: string, over: Partial<WardrobeItem> = {}): WardrobeItem {
  n++;
  return { id: `c${n}`, name, category, subcategory: "", colours: ["black"], pattern: "solid", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: new Blob(), thumb: new Blob(), createdAt: 0, updatedAt: 0, ...over };
}
const trend = (id: string) => CURATED_TRENDS.find((t) => t.id === id)!;

describe("curated trends data", () => {
  it("every trend is complete and sourced", () => {
    expect(CURATED_TRENDS.length).toBeGreaterThanOrEqual(6);
    const ids = new Set<string>();
    for (const t of CURATED_TRENDS) {
      expect(ids.has(t.id)).toBe(false);
      ids.add(t.id);
      expect(t.name && t.what && t.howToWear && t.lookFor).toBeTruthy();
      expect(t.match.groups.length).toBeGreaterThan(0);
      expect(t.sources.length).toBeGreaterThan(0);
      for (const s of t.sources) expect(s.url).toMatch(/^https:\/\//);
    }
    expect(CURATED_AS_OF).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("matching trends to the wardrobe", () => {
  it("matches by category and every term group", () => {
    expect(matchesTrend(item("bottom", "Baggy blue jeans"), trend("loose-jeans"))).toBe(true);
    expect(matchesTrend(item("bottom", "Skinny black jeans"), trend("loose-jeans"))).toBe(false);
    expect(matchesTrend(item("top", "Baggy shirt", { subcategory: "denim" }), trend("loose-jeans"))).toBe(false); // wrong category
    expect(matchesTrend(item("bottom", "Straight denim", { fit: "relaxed" }), trend("loose-jeans"))).toBe(true);
  });
  it("matches colours, patterns and accessories", () => {
    expect(matchesTrend(item("top", "Sweater", { colours: ["lavender"] }), trend("colour-back"))).toBe(true);
    expect(matchesTrend(item("top", "Shirt", { pattern: "plaid" }), trend("plaid"))).toBe(true);
    expect(matchesTrend(item("accessory", "Brown leather belt"), trend("waist-belts"))).toBe(true);
    expect(matchesTrend(item("outerwear", "Coat", { notes: "faux fur collar" }), trend("fur-trim"))).toBe(true);
  });
  it("uses whole words, so 'place' is not 'lace'", () => {
    expect(matchesTrend(item("top", "Fireplace print tee"), trend("rich-fabrics"))).toBe(false);
    expect(matchesTrend(item("top", "Black lace top"), trend("rich-fabrics"))).toBe(true);
  });
  it("puts trends you can wear first, favourites leading", () => {
    const fav = item("bottom", "Midi skirt", { favourite: true });
    const other = item("bottom", "Pleated skirt");
    const rows = trendsForWardrobe([other, fav, item("top", "Plain tee")]);
    expect(rows[0].trend.id).toBe("skirts");
    expect(rows[0].pieces.map((p) => p.id)).toEqual([fav.id, other.id]);
    expect(rows.at(-1)!.pieces).toHaveLength(0);
    expect(rows).toHaveLength(CURATED_TRENDS.length);
  });
  it("an empty wardrobe keeps the list in order with no matches", () => {
    const rows = trendsForWardrobe([]);
    expect(rows.map((r) => r.trend.id)).toEqual(CURATED_TRENDS.map((t) => t.id));
    expect(rows.every((r) => r.pieces.length === 0)).toBe(true);
  });
  it("reads the climate from today's weather, else from the month", () => {
    expect(climateNow("Oakland: high 48°F, low 40°F", "2026-07-01")).toMatchObject({ band: "cold", fromWeather: true, label: "Oakland today: high 48°F" });
    expect(climateNow("Oakland: high 64°F, low 50°F").band).toBe("mild");
    expect(climateNow("Austin: high 88°F, low 70°F").band).toBe("warm");
    expect(climateNow("", "2026-12-16")).toMatchObject({ band: "cold", fromWeather: false, label: "" });
    expect(climateNow("", "2026-07-16").band).toBe("warm");
  });
  it("keeps trends that suit the weather and drops the rest while four remain", () => {
    const cold = trendsForClimate("cold");
    expect(cold.map((t) => t.id)).toContain("fur-trim");
    expect(cold.every((t) => t.climate.length === 0 || t.climate.includes("cold"))).toBe(true);
    const warm = trendsForClimate("warm").map((t) => t.id);
    expect(warm).not.toContain("fur-trim");
    expect(warm).not.toContain("plaid");
    expect(warm.length).toBeGreaterThanOrEqual(4);
  });
  it("the lens picks whose fashion; menswear and womenswear never mix", () => {
    const aud = (id: string) => CURATED_TRENDS.find((t) => t.id === id)?.audience ?? [];
    const men = trendsForClimate("cold", "men");
    expect(men.length).toBeGreaterThanOrEqual(4);
    expect(men.every((t) => aud(t.id).includes("men"))).toBe(true);
    expect(men.map((t) => t.id)).toContain("overcoat");
    const women = trendsForClimate("cold", "women");
    expect(women.every((t) => aud(t.id).includes("women"))).toBe(true);
    expect(women.map((t) => t.id)).toContain("fur-trim");
    expect(women.map((t) => t.id)).not.toContain("overcoat");
  });
  it("show everything keeps both; gender-neutral puts unisex trends first", () => {
    const ids = (l: "all" | "neutral") => trendsForClimate("cold", l).map((t) => t.id);
    expect(ids("all")).toEqual(expect.arrayContaining(["fur-trim", "overcoat"]));
    const neutral = trendsForClimate("cold", "neutral");
    const firstSingle = neutral.findIndex((t) => (t.audience ?? []).length === 1);
    expect(neutral.slice(0, firstSingle).every((t) => (t.audience ?? []).length === 2)).toBe(true);
    expect(firstSingle).toBeGreaterThan(0);
  });
  it("what you own never changes the trends", () => {
    expect(trendsForClimate("mild", "women").map((t) => t.id)).toEqual(trendsForClimate("mild", "women").map((t) => t.id));
    expect(trendsForClimate.length).toBeLessThanOrEqual(3); // no wardrobe parameter
  });
  it("finds close pieces that are not exact matches", () => {
    const t = trend("loose-jeans");
    const exact = item("bottom", "Wide-leg jeans");
    const close = item("bottom", "Skinny jeans");
    const other = item("bottom", "Black trousers");
    expect(matchesTrend(exact, t)).toBe(true);
    expect(similarPieces([exact, close, other], t).map((i) => i.name)).toEqual(["Skinny jeans"]);
  });
  it("itemText covers names, tags and colours", () => {
    expect(itemText(item("top", "Tee", { colours: ["red"], styleTags: ["Classic"] }))).toContain("classic");
  });
});

describe("staleness", () => {
  it("warns once the list is older than the limit", () => {
    expect(curatedIsStale(CURATED_AS_OF)).toBe(false);
    expect(curatedAge("2027-01-13")).toBe(30);
    expect(curatedIsStale("2027-12-14")).toBe(true);
    expect(STALE_DAYS).toBeGreaterThan(60);
  });
});

describe("a trend's outfit against the wardrobe", () => {
  it("every trend has a short outfit with one hero piece", () => {
    for (const t of CURATED_TRENDS) {
      expect(t.tag).toBeTruthy();
      expect(t.look.length).toBeGreaterThanOrEqual(4);
      expect(t.look.length).toBeLessThanOrEqual(5);
      expect(t.look.filter((p) => p.hero)).toHaveLength(1);
    }
  });
  it("counts the pieces you own and never uses one item twice", () => {
    const t = trend("loose-jeans");
    const jeans = item("bottom", "Baggy blue jeans");
    const tee = item("top", "White tee");
    const st = lookStatus([jeans, tee], t);
    expect(st.total).toBe(5);
    expect(st.have).toBe(2); // jeans and the tee (as the fitted top); no jacket, shoes or bag
    expect(st.rows.find((r) => r.piece.id === "jeans")?.owned?.id).toBe(jeans.id);
    const one = lookStatus([item("top", "Tee")], trend("plaid"));
    expect(one.rows.filter((r) => r.owned)).toHaveLength(1);
  });
  it("offers a similar piece when nothing matches fully, without counting it as owned", () => {
    const plain = item("bottom", "Blue jeans");
    const st = lookStatus([plain], trend("loose-jeans"));
    const row = st.rows.find((r) => r.piece.id === "jeans")!;
    expect(row.owned).toBeNull();
    expect(row.close?.id).toBe(plain.id);
    expect(st.have).toBe(0);
  });
  it("recommends only the most relevant missing pieces: the hero first, two at most", () => {
    const st = lookStatus([], trend("fur-trim"));
    expect(st.have).toBe(0);
    expect(st.worthAdding).toHaveLength(2);
    expect(st.worthAdding[0].hero).toBe(true);
  });
  it("matches a piece by category and terms, favourites first", () => {
    const p = trend("waist-belts").look[0];
    const a = item("accessory", "Brown belt");
    const b = item("accessory", "Black belt", { favourite: true });
    expect(piecesFor([a, b, item("accessory", "Scarf")], p).map((i) => i.id)).toEqual([b.id, a.id]);
  });
  it("reports the day's high for the Home subtitle", () => {
    expect(climateNow("Fremont: high 60°F, low 48°F").high).toBe(60);
    expect(climateNow("").high).toBeUndefined();
  });
});
