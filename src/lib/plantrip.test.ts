import { describe, expect, it } from "vitest";
import { addDays, coreIds, dayLabel, planConflicts, plannedElsewhere, weekDates } from "./plan";
import { buildPackingPrompt, capsuleBudget, capsuleStats, forecastDaysNeeded, generatePackingPlan, parsePackingPlan, trimCapsule, tripDates, tripWeatherText } from "./trip";
import { fetchForecast } from "./weather";
import type { Category, Outfit, WardrobeItem } from "../types";

const blob = new Blob(["x"]);
let n = 0;
function item(category: Category, name: string): WardrobeItem {
  n++;
  return { id: `p${n}`, name, category, subcategory: "", colours: ["black"], pattern: "solid", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: blob, thumb: blob, createdAt: 0, updatedAt: 0 };
}
const look = (id: string, ids: string[]): Outfit => ({ id, name: id, aesthetic: "", occasion: "", items: ids.map((itemId) => ({ itemId, role: "" })), whyItWorks: "", stylingInstructions: [], accessoryNote: "", optionalAdditions: [], warnings: [], saved: false, feedback: null, notes: "", request: "", createdAt: 0 });

const tops = [item("top", "T1"), item("top", "T2"), item("top", "T3")];
const bottoms = [item("bottom", "B1"), item("bottom", "B2")];
const shoes = [item("shoes", "S1")];
const dress = item("dress", "D1");
const all = [...tops, ...bottoms, ...shoes, dress];
const byId = new Map(all.map((i) => [i.id, i]));
const cfg = { apiKey: "k", model: "m", requestIntervalMs: 0 };

describe("plan dates", () => {
  it("adds days across month and DST boundaries", () => {
    expect(addDays("2026-01-30", 3)).toBe("2026-02-02");
    expect(addDays("2026-03-07", 2)).toBe("2026-03-09");
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02");
    expect(weekDates("2026-12-30", 3)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
  });
  it("labels today and tomorrow", () => {
    expect(dayLabel("2026-12-11", "2026-12-11")).toBe("Today · Fri 12/11");
    expect(dayLabel("2026-12-12", "2026-12-11")).toBe("Tomorrow · Sat 12/12");
    expect(dayLabel("2026-12-14", "2026-12-11")).toBe("Mon 12/14");
  });
});

describe("plan conflicts", () => {
  const o1 = look("o1", [tops[0].id, bottoms[0].id, shoes[0].id]);
  const o2 = look("o2", [tops[1].id, bottoms[0].id, shoes[0].id]);
  const o3 = look("o3", [dress.id, shoes[0].id]);
  const outfits = new Map([o1, o2, o3].map((o) => [o.id, o]));
  const dates = weekDates("2026-12-11", 7);
  it("core ids ignore shoes", () => {
    expect(coreIds(o1, byId).sort()).toEqual([tops[0].id, bottoms[0].id].sort());
  });
  it("flags a bottom planned twice but not shared shoes", () => {
    const c = planConflicts([{ date: dates[0], outfitId: "o1" }, { date: dates[2], outfitId: "o2" }, { date: dates[3], outfitId: "o3" }], outfits, byId, dates);
    expect(c).toEqual([{ itemId: bottoms[0].id, dates: [dates[0], dates[2]] }]);
  });
  it("ignores plans outside the window and missing looks", () => {
    const c = planConflicts([{ date: dates[0], outfitId: "o1" }, { date: "2027-05-01", outfitId: "o2" }, { date: dates[1], outfitId: "gone" }], outfits, byId, dates);
    expect(c).toEqual([]);
  });
  it("lists pieces planned on other days only", () => {
    const names = plannedElsewhere(dates[0], [{ date: dates[0], outfitId: "o1" }, { date: dates[1], outfitId: "o2" }], outfits, byId, dates);
    expect(names.sort()).toEqual(["B1", "T2"]);
  });
});

describe("capsule budget", () => {
  it("scales with days and laundry", () => {
    expect(capsuleBudget(3, false)).toMatchObject({ top: 2, bottom: 1, shoes: 2 });
    expect(capsuleBudget(2, false).shoes).toBe(1);
    expect(capsuleBudget(10, false).top).toBe(5);
    expect(capsuleBudget(21, true).top).toBe(capsuleBudget(5, true).top);
  });
  it("trims over-packing in model order and reports it", () => {
    const b = capsuleBudget(3, false); // 2 tops, 1 bottom
    const r = trimCapsule([tops[0].id, tops[1].id, tops[2].id, bottoms[0].id, bottoms[1].id, tops[0].id, "nope"], byId, b);
    expect(r.kept).toEqual([tops[0].id, tops[1].id, bottoms[0].id]);
    expect(r.dropped).toEqual(["T3", "B2"]);
  });
  it("counts base outfits", () => {
    const s = capsuleStats([tops[0].id, tops[1].id, bottoms[0].id, bottoms[1].id, dress.id], byId);
    expect(s).toMatchObject({ pieces: 5, baseOutfits: 5, tops: 2, bottoms: 2, dresses: 1 });
  });
});

describe("trip weather", () => {
  const trip = { startDate: "2026-12-20", days: 3 };
  it("uses the forecast window only when the trip is inside it", () => {
    expect(forecastDaysNeeded("2026-12-11", trip)).toBe(12);
    expect(forecastDaysNeeded("2026-12-11", { startDate: "2027-01-05", days: 3 })).toBe(0);
    expect(forecastDaysNeeded("2026-12-11", { startDate: "2026-12-01", days: 3 })).toBe(0);
    expect(forecastDaysNeeded("2026-12-11", { startDate: "2026-12-10", days: 4 })).toBe(3);
    expect(forecastDaysNeeded("2026-12-11", { startDate: "2026-12-11", days: 30 })).toBe(16);
  });
  it("only prints days that have a forecast", () => {
    const txt = tripWeatherText({ "2026-12-20": "cold" }, tripDates(trip));
    expect(txt).toBe("Sun 12/20: cold");
  });
  it("fetchForecast keys summaries by date", async () => {
    const f = (async (url: string) =>
      new Response(
        JSON.stringify(
          String(url).includes("geocoding")
            ? { results: [{ name: "Lisbon", latitude: 1, longitude: 2 }] }
            : { daily: { time: ["2026-12-20", "2026-12-21"], temperature_2m_max: [60, 61], temperature_2m_min: [50, 51], precipitation_probability_max: [10, 80], wind_speed_10m_max: [5, 6] } },
        ),
      )) as unknown as typeof fetch;
    const r = await fetchForecast("Lisbon", 2, f);
    expect(Object.keys(r.byDate)).toEqual(["2026-12-20", "2026-12-21"]);
    expect(r.byDate["2026-12-20"]).toContain("60");
  });
});

describe("packing plan", () => {
  const trip = { destination: "Lisbon", startDate: "2026-12-20", days: 3, activities: "walking", laundry: false };
  const good = {
    capsule: [tops[0].id, tops[1].id, bottoms[0].id, shoes[0].id, "ghost"],
    outfits: [
      { day: 1, label: "Arrival", item_ids: [tops[0].id, bottoms[0].id, shoes[0].id, tops[2].id], note: "n" },
      { day: 1, label: "dup", item_ids: [tops[1].id], note: "" },
      { day: 9, label: "too late", item_ids: [tops[1].id], note: "" },
      { day: 2, label: "only outside capsule", item_ids: [tops[2].id], note: "" },
      { day: 3, label: "Last", item_ids: [tops[1].id, bottoms[0].id], note: "" },
    ],
    consider_bringing: [{ name: "Umbrella", why: "rain", search: "compact umbrella" }, { name: "", why: "", search: "" }, { name: "b", why: "", search: "" }, { name: "c", why: "", search: "" }],
    notes: ["a", "", "b"],
  };
  it("validates ids, days, capsule membership and extras", () => {
    const p = parsePackingPlan(good, trip, byId, "w", 5)!;
    expect(p.capsuleIds).toEqual([tops[0].id, tops[1].id, bottoms[0].id, shoes[0].id]);
    expect(p.outfits.map((o) => o.day)).toEqual([1, 3]);
    expect(p.outfits[0].itemIds).toEqual([tops[0].id, bottoms[0].id, shoes[0].id]);
    expect(p.extras.map((e) => e.name)).toEqual(["Umbrella", "b"]);
    expect(p.notes).toEqual(["a", "b"]);
    expect(p.weather).toBe("w");
  });
  it("trims over-budget capsules", () => {
    const p = parsePackingPlan({ capsule: tops.map((t) => t.id).concat(bottoms.map((b) => b.id)), outfits: [] }, trip, byId, "")!;
    expect(p.capsuleIds).toHaveLength(3);
    expect(p.trimmed).toEqual(["T3", "B2"]);
  });
  it("returns null for junk", () => {
    expect(parsePackingPlan({ capsule: ["x"] }, trip, byId, "")).toBeNull();
    expect(parsePackingPlan("nope", trip, byId, "")).toBeNull();
  });
  it("prompt carries the trip, budget and ids", () => {
    const p = buildPackingPrompt(trip, all, capsuleBudget(3, false), "Sun: cold", "likes navy");
    expect(p).toContain("Lisbon");
    expect(p).toContain("at most 2 tops");
    expect(p).toContain("Sun: cold");
    expect(p).toContain(tops[0].id);
  });
  it("generatePackingPlan makes one call and needs 4+ pieces", async () => {
    let calls = 0;
    const f = (async () => {
      calls++;
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(good) }] } }] }));
    }) as unknown as typeof fetch;
    const p = await generatePackingPlan(cfg, all, trip, "", "", f);
    expect(calls).toBe(1);
    expect(p.outfits.length).toBe(2);
    await expect(generatePackingPlan(cfg, all.slice(0, 3), trip, "", "", f)).rejects.toThrow(/at least 4/);
  });
});
