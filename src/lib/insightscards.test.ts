import { describe, expect, it } from "vitest";
import { colourHex, colourShares, dressedFor, paletteNote, previousWears, untriedPair } from "./insightscards";
import { fetchRecent } from "./weather";
import type { Outfit, WardrobeItem, WearLog } from "../types";

const item = (id: string, category: string, colour = "black", more: Partial<WardrobeItem> = {}): WardrobeItem =>
  ({ id, name: id, category, subcategory: "", material: "", colours: colour ? [colour] : [], seasonTags: [], styleTags: [], ...more }) as unknown as WardrobeItem;
const wear = (date: string, itemIds: string[]): WearLog => ({ id: date + itemIds.join(), date, itemIds, createdAt: 0 });
const day = (hi: number, rain = 0) => ({ date: "2026-12-10", hi, lo: hi - 8, rain, wind: 0, text: "" });

describe("insight card numbers", () => {
  it("compares with last month up to the same day, across a year boundary", () => {
    const wears = [wear("2026-12-03", ["a"]), wear("2026-12-20", ["a"]), wear("2027-01-02", ["a"])];
    expect(previousWears(wears, "2027-01-05", "month").map((w) => w.date)).toEqual(["2026-12-03"]);
    expect(previousWears(wears, "2027-01-05", 7).map((w) => w.date)).toEqual([]);
    expect(previousWears(wears, "2026-12-26", 7).map((w) => w.date)).toEqual(["2026-12-20"].filter(() => false));
  });
  it("shares colours by wears and skips pieces without one", () => {
    const items = [item("a", "top", "navy"), item("b", "bottom", "camel"), item("c", "top", "")];
    const s = colourShares(items, [wear("2026-12-01", ["a", "b", "c"]), wear("2026-12-02", ["a"]), wear("2026-12-03", ["a"])]);
    expect(s.map((c) => [c.name, c.share])).toEqual([["navy", 0.75], ["camel", 0.25]]);
    expect(colourHex("navy")).toBe("#192350");
    expect(colourHex("camel")).toBe("#C19A6B");
    expect(colourHex("nonsense")).toBeNull();
    expect(paletteNote(s)).toBe("Cool neutrals lead what you wear");
  });
  it("finds a top and bottom never worn or styled together, preferring colours that go", () => {
    const items = [item("t", "top", "red"), item("t2", "top", "cream"), item("b", "bottom", "navy")];
    expect(untriedPair(items, [], [])?.top.id).toBe("t2");
    const styled = { items: [{ itemId: "t2", role: "" }, { itemId: "b", role: "" }] } as Outfit;
    expect(untriedPair(items, [], [styled])?.top.id).toBe("t");
    expect(untriedPair(items, [wear("2026-12-01", ["t", "b"])], [styled])).toBeNull();
  });
  it("judges a logged look against that day's weather", () => {
    const items = [item("tee", "top"), item("j", "bottom"), item("knit", "top", "navy", { material: "wool" }), item("coat", "outerwear"), item("boots", "shoes", "brown", { name: "boots" }), item("sandals", "shoes", "tan", { name: "sandals" })];
    const on = (ids: string[], d = day(60)) => dressedFor(items, [wear("2026-12-10", ids)], d);
    expect(dressedFor(items, [], day(60))).toBeNull();
    expect(on(["coat"])).toBeNull();
    expect(on(["tee", "j"])).toBe(true);
    expect(on(["tee", "j"], day(48))).toBe(false);
    expect(on(["knit", "j", "coat"], day(48))).toBe(true);
    expect(on(["tee", "j", "coat", "sandals"], day(60, 100))).toBe(false);
    expect(on(["tee", "j", "coat", "boots"], day(60, 100))).toBe(true);
  });
  it("reads past days, marking wet ones and dropping empty ones", async () => {
    let url = "";
    const fake = (async (u: string) => {
      url = u;
      return new Response(JSON.stringify({ daily: { time: ["2026-12-09", "2026-12-10"], temperature_2m_max: [null, 54.6], temperature_2m_min: [null, 40], precipitation_sum: [null, 0.3], weather_code: [null, 63] } }));
    }) as unknown as typeof fetch;
    const r = await fetchRecent({ name: "Fremont", lat: 37.5, lon: -122 } as never, 7, fake);
    expect(url).toContain("past_days=6&forecast_days=1");
    expect(r.days).toEqual([expect.objectContaining({ date: "2026-12-10", hi: 55, wet: true, rain: 100, code: 63 })]);
  });
});
