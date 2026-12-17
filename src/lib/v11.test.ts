import { describe, expect, it } from "vitest";
import { planIsStale, tripKey } from "./trip";
import { buildPhotoPrompt, parsePhotoMatches, preselected } from "./photolog";
import { buildProductPrompt, cleanProductUrl, parseProduct, readProductPage, urlWasRead } from "./product";
import { eventLine, parseIcs, parseWhen } from "./ics";
import type { Category, Trip, WardrobeItem } from "../types";

const blob = new Blob(["x"]);
let n = 0;
function item(category: Category, name: string): WardrobeItem {
  n++;
  return { id: `q${n}`, name, category, subcategory: "", colours: ["black"], pattern: "solid", material: "", fit: "", silhouette: "", styleTags: [], seasonTags: [], occasionTags: [], notes: "", brand: "", favourite: false, needsReview: false, image: blob, thumb: blob, createdAt: 0, updatedAt: 0 };
}
const cfg = { apiKey: "k", model: "m", requestIntervalMs: 0 };

describe("trip editing", () => {
  const base: Trip = { id: "t", name: "x", destination: "Lisbon, Portugal", startDate: "2026-12-20", days: 3, activities: "walking", laundry: false, packed: [], createdAt: 0 };
  it("key ignores the name and letter case but not real changes", () => {
    const renamed: Trip = { ...base, name: "other", activities: " WALKING " };
    expect(tripKey(renamed)).toBe(tripKey(base));
    expect(tripKey({ ...base, days: 4 })).not.toBe(tripKey(base));
    expect(tripKey({ ...base, laundry: true })).not.toBe(tripKey(base));
    expect(tripKey({ ...base, startDate: "2026-12-21" })).not.toBe(tripKey(base));
  });
  it("plan is stale only after a relevant edit, and old plans without a key never are", () => {
    const plan = { capsuleIds: [], outfits: [], extras: [], notes: [], trimmed: [], weather: "", createdAt: 0 };
    expect(planIsStale({ ...base, plan: { ...plan, inputKey: tripKey(base) } })).toBe(false);
    expect(planIsStale({ ...base, days: 5, plan: { ...plan, inputKey: tripKey(base) } })).toBe(true);
    expect(planIsStale({ ...base, days: 5, plan })).toBe(false);
    expect(planIsStale(base)).toBe(false);
  });
});

describe("outfit photo matching", () => {
  const top = item("top", "Cream sweater");
  const jeans = item("bottom", "Blue jeans");
  const skirt = item("bottom", "Black skirt");
  const boots = item("shoes", "Boots");
  const flats = item("shoes", "Flats");
  const belt = item("accessory", "Belt");
  const all = [top, jeans, skirt, boots, flats, belt];
  const byId = new Map(all.map((i) => [i.id, i]));
  it("prompt lists ids and the rules", () => {
    const p = buildPhotoPrompt(all);
    expect(p).toContain(top.id);
    expect(p).toContain("not_in_wardrobe");
  });
  it("keeps real ids, drops invented and duplicate ones, one bottom and one pair of shoes by confidence", () => {
    const r = parsePhotoMatches(
      {
        matches: [
          { item_id: top.id, confidence: "high", seen: "cream knit" },
          { item_id: top.id, confidence: "high", seen: "again" },
          { item_id: "ghost", confidence: "high", seen: "??" },
          { item_id: skirt.id, confidence: "low", seen: "dark bottom" },
          { item_id: jeans.id, confidence: "Medium", seen: "denim" },
          { item_id: boots.id, confidence: "high" },
          { item_id: flats.id, confidence: "medium" },
          { item_id: belt.id, confidence: "weird" },
          "junk",
        ],
        not_in_wardrobe: [{ description: "grey wool cardigan", category: "cardigan" }, { description: "  ", category: "top" }, { description: "gold watch", category: "watch" }],
      },
      byId,
    );
    expect(r.matches.map((m) => m.itemId).sort()).toEqual([belt.id, boots.id, jeans.id, top.id].sort());
    expect(r.matches.find((m) => m.itemId === belt.id)!.confidence).toBe("low");
    expect(r.unmatched).toEqual([{ description: "grey wool cardigan", category: "outerwear" }, { description: "gold watch", category: "accessory" }]);
    expect(r.dropped.join(" ")).toContain("Black skirt");
    expect(r.dropped.join(" ")).toContain("Flats");
    expect(r.dropped.join(" ")).toContain("isn't in your wardrobe");
  });
  it("ticks only high and medium matches", () => {
    expect(preselected([{ itemId: "a", confidence: "high", seen: "" }, { itemId: "b", confidence: "low", seen: "" }, { itemId: "c", confidence: "medium", seen: "" }])).toEqual(["a", "c"]);
  });
  it("junk input gives an empty result", () => {
    expect(parsePhotoMatches("nope", byId)).toEqual({ matches: [], unmatched: [], dropped: [] });
  });
});

describe("product import", () => {
  it("accepts only plain web links", () => {
    expect(cleanProductUrl("shop.example.com/a")).toBe("https://shop.example.com/a");
    expect(cleanProductUrl(" https://x.com/p?id=1 ")).toBe("https://x.com/p?id=1");
    expect(cleanProductUrl("javascript:alert(1)")).toBeNull();
    expect(cleanProductUrl("ftp://x.com/a")).toBeNull();
    expect(cleanProductUrl("two words")).toBeNull();
    expect(cleanProductUrl("localhost")).toBeNull();
    expect(cleanProductUrl("")).toBeNull();
  });
  const page = { readable: true, name: " Linen Blazer ", brand: "Acme", category: "blazer", subcategory: "Blazer", colours: ["Beige", "beige", ""], pattern: "", material: "Linen", style_tags: ["Smart"], price_usd: "$89.50", image_url: "https://cdn.x.com/a.jpg" };
  it("parses and cleans a page reading", () => {
    const d = parseProduct(page)!;
    expect(d).toMatchObject({ name: "Linen Blazer", brand: "Acme", category: "outerwear", colours: ["beige"], pattern: "solid", price: 89.5, imageUrl: "https://cdn.x.com/a.jpg" });
    expect(parseProduct({ ...page, category: "" })!.category).toBeNull();
    expect(parseProduct({ ...page, category: "mystery" })!.category).toBeNull();
    expect(parseProduct({ ...page, image_url: "http://insecure/a.jpg" })!.imageUrl).toBeUndefined();
    expect(parseProduct({ ...page, price_usd: null })!.price).toBeUndefined();
  });
  it("rejects unreadable pages and nameless results", () => {
    expect(parseProduct({ readable: false })).toBeNull();
    expect(parseProduct({ readable: true, name: " " })).toBeNull();
    expect(parseProduct("x")).toBeNull();
  });
  it("tells fetch failures from successes", () => {
    expect(urlWasRead(undefined)).toBe(true);
    expect(urlWasRead({ urlMetadata: [{ urlRetrievalStatus: "URL_RETRIEVAL_STATUS_SUCCESS" }] })).toBe(true);
    expect(urlWasRead({ urlMetadata: [{ urlRetrievalStatus: "URL_RETRIEVAL_STATUS_ERROR" }] })).toBe(false);
  });
  it("the call uses the url_context tool without JSON mode and treats a failed fetch as an error", async () => {
    let body: Record<string, unknown> = {};
    const mk = (meta: unknown) =>
      (async (_u: unknown, init?: RequestInit) => {
        body = JSON.parse(String(init?.body));
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "```json\n" + JSON.stringify(page) + "\n```" }] }, urlContextMetadata: meta }] }));
      }) as unknown as typeof fetch;
    const d = await readProductPage(cfg, "https://x.com/p", mk({ urlMetadata: [{ urlRetrievalStatus: "URL_RETRIEVAL_STATUS_SUCCESS" }] }));
    expect(d.name).toBe("Linen Blazer");
    expect(body.tools).toEqual([{ url_context: {} }]);
    expect((body.generationConfig as Record<string, unknown>).responseMimeType).toBeUndefined();
    expect(JSON.stringify(body)).toContain(buildProductPrompt("https://x.com/p").slice(0, 40));
    await expect(readProductPage(cfg, "https://x.com/p", mk({ urlMetadata: [{ urlRetrievalStatus: "URL_RETRIEVAL_STATUS_ERROR" }] }))).rejects.toThrow(/couldn't open/);
  });
});

describe("ics", () => {
  const win = { from: "2026-12-10", to: "2027-01-31" };
  const cal = (...ev: string[]) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${ev.map((e) => `BEGIN:VEVENT\r\n${e}\r\nEND:VEVENT\r\n`).join("")}END:VCALENDAR\r\n`;
  it("reads timed, all-day and escaped events and folds long lines", () => {
    const r = parseIcs(
      cal(
        "UID:a\r\nDTSTART:20261215T090000\r\nDTEND:20261215T100000\r\nSUMMARY:Team sync\\, weekly\r\nLOCATION:Room 4",
        "UID:b\r\nDTSTART;VALUE=DATE:20261216\r\nDTEND;VALUE=DATE:20261217\r\nSUMMARY:Conference da\r\n y",
        "UID:c\r\nDTSTART:20261201T090000\r\nSUMMARY:Past",
        "UID:d\r\nDTSTART:20261220T090000\r\nSTATUS:CANCELLED\r\nSUMMARY:Cancelled",
      ),
      win,
    );
    expect(r.seen).toBe(3);
    expect(r.events.map((e) => [e.date, e.title, e.time ?? "", e.endTime ?? "", e.allDay])).toEqual([
      ["2026-12-15", "Team sync, weekly", "09:00", "10:00", false],
      ["2026-12-16", "Conference day", "", "", true],
    ]);
    expect(eventLine(r.events[0])).toBe("09:00 Team sync, weekly (Room 4)");
    expect(eventLine(r.events[1])).toBe("all day Conference day");
  });
  it("splits multi-day all-day events, treating the end date as exclusive", () => {
    const r = parseIcs(cal("UID:t\r\nDTSTART;VALUE=DATE:20261224\r\nDTEND;VALUE=DATE:20261227\r\nSUMMARY:Trip"), win);
    expect(r.events.map((e) => e.date)).toEqual(["2026-12-24", "2026-12-25", "2026-12-26"]);
  });
  it("UTC times are converted to the local zone", () => {
    const w = parseWhen("20261215T180000Z", {})!;
    const d = new Date(Date.UTC(2026, 11, 15, 18, 0));
    expect(w.time).toBe(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    expect(parseWhen("garbage", {})).toBeNull();
  });
  it("expands weekly rules with BYDAY, COUNT, UNTIL, INTERVAL and EXDATE", () => {
    const weekly = parseIcs(cal("UID:w\r\nDTSTART:20261207T180000\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=5\r\nEXDATE:20261209T180000\r\nSUMMARY:Class"), win);
    // Mon 12/7, Wed 12/9 (excluded, but counts), Mon 12/14, Wed 12/16, Mon 12/21
    expect(weekly.events.map((e) => e.date)).toEqual(["2026-12-14", "2026-12-16", "2026-12-21"]);
    const until = parseIcs(cal("UID:u\r\nDTSTART:20261210T080000\r\nRRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20261216\r\nSUMMARY:Run"), win);
    expect(until.events.map((e) => e.date)).toEqual(["2026-12-10", "2026-12-12", "2026-12-14", "2026-12-16"]);
    const biweekly = parseIcs(cal("UID:b\r\nDTSTART:20261207T100000\r\nRRULE:FREQ=WEEKLY;INTERVAL=2\r\nSUMMARY:Review"), { from: "2026-12-07", to: "2027-01-10" });
    expect(biweekly.events.map((e) => e.date)).toEqual(["2026-12-07", "2026-12-21", "2027-01-04"]);
    const monthly = parseIcs(cal("UID:m\r\nDTSTART:20260915T100000\r\nRRULE:FREQ=MONTHLY\r\nSUMMARY:Rent"), win);
    expect(monthly.events.map((e) => e.date)).toEqual(["2026-12-15", "2027-01-15"]);
  });
  it("says so when a rule can't be expanded", () => {
    const r = parseIcs(cal("UID:x\r\nDTSTART:20261214T100000\r\nRRULE:FREQ=MONTHLY;BYDAY=1MO\r\nSUMMARY:Board"), win);
    expect(r.events.map((e) => e.date)).toEqual(["2026-12-14"]);
    expect(r.notes.join(" ")).toContain("can't expand");
  });
  it("ignores text that isn't a calendar", () => {
    expect(parseIcs("hello", win)).toEqual({ events: [], notes: [], seen: 0 });
  });
});
