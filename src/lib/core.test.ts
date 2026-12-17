import { describe, expect, it } from "vitest";
import { dominantColours, dominantColoursIgnoringBackdrop, nearestColourName } from "./colour";
import { parseClassification, normaliseCategory, classifyBatch } from "./classify";
import { parseJsonLoose, generateJson } from "./gemini";
import {
  addItem,
  addableItems,
  buildPrompt,
  checkOutfit,
  describeCombo,
  feedbackSummary,
  generateOutfits,
  refreshNotes,
  removeItem,
  repeatsWornLook,
  selectCandidates,
  swapCandidates,
  swapItem,
  wardrobeIsStylable,
  type StyleContext,
} from "./stylist";
import { summariseWeather, fetchWeather } from "./weather";
import { listStrategies, strategyName, summariseAttempts } from "./bgremoval";
import { daysBetween, isNeglected, localDate, recentCombos, wearHints, wearLabel, wearStats } from "./wear";
import { applyAdd, applyAll, applyRemove, elevateCandidates, elevateLook, imageSearchUrl, parseElevation, previewPlan, shopSearchUrl } from "./elevate";
import { NO_FILTERS, activeFilterCount, addedRecently, facets, matchesFilters } from "./filters";
import { COMFORT_RULES, normaliseProfile, preferenceText, toggleComfort } from "./profile";
import { costPerWear, money, parsePrice, valueSummary } from "./cost";
import { QUICK_STYLES, homeSummary } from "./home";
import { boxToRect, buildScanPrompt, detectGarments, parseDetections } from "./scan";
import { listTags, retag } from "./tagmanage";
import { bulkRequest, planLabel, dayEntries, monthGrid, nearbyCombos, repeatWarnings } from "./monthcal";
import { neglectedPieces, rotationRequest } from "./rotation";
import { fitClass, layeringProblem } from "./layering";
import { repeatsSeen, seenWithItem, studioRequest } from "./studio";
import { boardColumns, boardFileName, boardItems, boardLayout, magazineLayout, pseudoOutfit } from "./boardimage";
import { computeInsights } from "./insights";
import { cleanName, filterByCollection, nameTaken, toggleCollection } from "./collections";
import { analyseGaps, coverageFacts, parseGapReport, wardrobeCoverage } from "./gaps";
import type { Category, Outfit, WardrobeItem, WearLog } from "../types";

const blob = new Blob(["x"]);
let n = 0;
function item(category: Category, name: string, extra: Partial<WardrobeItem> = {}): WardrobeItem {
  n++;
  return {
    id: `id-${n}`,
    name,
    category,
    subcategory: "",
    colours: ["black"],
    pattern: "solid",
    material: "",
    fit: "",
    silhouette: "",
    styleTags: [],
    seasonTags: [],
    occasionTags: [],
    notes: "",
    brand: "",
    favourite: false,
    needsReview: false,
    image: blob,
    thumb: blob,
    createdAt: 0,
    updatedAt: 0,
    ...extra,
  };
}

const ctx = (over: Partial<StyleContext> = {}): StyleContext => ({
  request: "chic dinner",
  presets: ["Chic"],
  occasion: "Dinner",
  weather: "",
  preferences: "",
  count: 2,
  ...over,
});

const cfg = { apiKey: "k", model: "m", requestIntervalMs: 0 };

function fakeFetch(bodies: unknown[]): { f: typeof fetch; calls: number; prompts: string[] } {
  const state = { calls: 0, prompts: [] as string[] };
  const f = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    state.prompts.push(body.contents[0].parts[0].text);
    const payload = bodies[Math.min(state.calls, bodies.length - 1)];
    state.calls++;
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] }),
      { status: 200 },
    );
  }) as typeof fetch;
  return {
    f,
    get calls() {
      return state.calls;
    },
    prompts: state.prompts,
  };
}

describe("colour", () => {
  it("names obvious colours", () => {
    expect(nearestColourName([10, 10, 10])).toBe("black");
    expect(nearestColourName([250, 250, 250])).toBe("white");
    expect(nearestColourName([200, 30, 40])).toBe("red");
  });
  it("ignores transparent pixels and returns dominant colours by share", () => {
    const px = new Uint8ClampedArray(4 * 300);
    for (let i = 0; i < 300; i++) {
      const o = i * 4;
      if (i < 200) px.set([20, 20, 20, 255], o); // black 2/3
      else if (i < 280) px.set([245, 245, 245, 255], o); // white ~27%
      else px.set([200, 30, 40, 0], o); // transparent red, must be ignored
    }
    expect(dominantColours(px)).toEqual(["black", "white"]);
  });
  it("names the garment, not the backdrop, when the background was not removed", () => {
    const w = 60, h = 80;
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const inGarment = x > 15 && x < 45 && y > 15 && y < 65;
        px.set(inGarment ? [20, 20, 20, 255] : [222, 226, 230, 255], (y * w + x) * 4);
      }
    expect(dominantColours(px)[0]).not.toBe("black"); // naive version is fooled by the backdrop
    expect(dominantColoursIgnoringBackdrop(px, w, h)).toEqual(["black"]);
    // white garment on grey backdrop
    const px2 = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const inGarment = x > 15 && x < 45 && y > 15 && y < 65;
        px2.set(inGarment ? [245, 245, 245, 255] : [222, 226, 230, 255], (y * w + x) * 4);
      }
    expect(dominantColoursIgnoringBackdrop(px2, w, h)[0]).toBe("white");
  });
  it("falls back gracefully when the whole image matches the backdrop", () => {
    const px = new Uint8ClampedArray(40 * 40 * 4).fill(200);
    expect(dominantColoursIgnoringBackdrop(px, 40, 40).length).toBeGreaterThan(0);
  });
  it("returns [] for a fully transparent image", () => {
    expect(dominantColours(new Uint8ClampedArray(4 * 50))).toEqual([]);
  });
});

describe("gemini json", () => {
  it("parses fenced and noisy JSON", () => {
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonLoose('Sure! {"a":2} hope that helps')).toEqual({ a: 2 });
  });
  it("retries on 429 then succeeds", async () => {
    let c = 0;
    const f = (async () => {
      c++;
      if (c === 1) return new Response("{}", { status: 429 });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }), { status: 200 });
    }) as typeof fetch;
    // shrink backoff by faking timers is overkill; first retry waits 4s, acceptable but we cap test time
    const r = await generateJson(cfg, [{ text: "hi" }], { fetchImpl: f });
    expect(r).toEqual({ ok: true });
    expect(c).toBe(2);
  }, 15000);
  it("explains 404 model errors", async () => {
    const f = (async () => new Response(JSON.stringify({ error: { message: "nope" } }), { status: 404 })) as typeof fetch;
    await expect(generateJson(cfg, [{ text: "hi" }], { fetchImpl: f })).rejects.toThrow(/not found/i);
  });
  it("requires an API key", async () => {
    await expect(generateJson({ ...cfg, apiKey: "" }, [{ text: "x" }])).rejects.toThrow(/API key/);
  });
});

describe("classification", () => {
  it("normalises categories", () => {
    expect(normaliseCategory("Top")).toBe("top");
    expect(normaliseCategory("sneakers")).toBe("shoes");
    expect(normaliseCategory("Handbag")).toBe("accessory");
    expect(normaliseCategory("???")).toBe("other");
  });
  it("maps responses to the right image and tolerates junk", () => {
    const out = parseClassification(
      {
        items: [
          { image: 2, name: "Black skirt", category: "bottom", subcategory: "Skirt", style_tags: ["Chic", "chic"], season_tags: "oops" },
          { image: 9, name: "ghost", category: "top" },
        ],
      },
      2,
    );
    expect(out[0]).toBeNull();
    expect(out[1]?.category).toBe("bottom");
    expect(out[1]?.styleTags).toEqual(["chic"]);
    expect(out[1]?.seasonTags).toEqual([]);
    expect(parseClassification("garbage", 2)).toEqual([null, null]);
  });
  it("classifyBatch sends one labelled image per part", async () => {
    const ff = fakeFetch([{ items: [{ image: 1, name: "Tee", category: "top" }, { image: 2, name: "Jeans", category: "bottom" }] }]);
    const r = await classifyBatch(cfg, [{ id: "a", base64Jpeg: "AAA" }, { id: "b", base64Jpeg: "BBB" }], ff.f);
    expect(r.map((x) => x?.name)).toEqual(["Tee", "Jeans"]);
  });
});

describe("stylist validation", () => {
  const top = item("top", "White shirt");
  const bottom = item("bottom", "Black skirt");
  const shoes = item("shoes", "Black boots");
  const dress = item("dress", "Slip dress");
  const bag = item("accessory", "Gold bag");
  const all = [top, bottom, shoes, dress, bag];
  const byId = new Map(all.map((i) => [i.id, i]));
  const raw = (ids: string[]) => ({
    name: "L",
    aesthetic: "",
    occasion: "",
    items: ids.map((id) => ({ item_id: id, role: "" })),
    why_it_works: "",
    styling_instructions: [],
    accessory_note: "",
    optional_additions: [],
  });

  it("accepts a complete outfit", () => {
    const r = checkOutfit(raw([top.id, bottom.id, shoes.id, bag.id]), byId, {});
    expect(r.problems).toEqual([]);
    expect(r.items.map((i) => i.role)).toEqual(["top", "bottom", "shoes", "accessory"]);
  });
  it("flags hallucinated ids and drops them", () => {
    const r = checkOutfit(raw([top.id, bottom.id, shoes.id, "made-up"]), byId, {});
    expect(r.problems.some((p) => p.includes("Unknown item id"))).toBe(true);
    expect(r.items).toHaveLength(3);
  });
  it("flags missing shoes and missing base garments", () => {
    expect(checkOutfit(raw([top.id, bottom.id]), byId, {}).problems).toContain("Outfit needs shoes");
    expect(checkOutfit(raw([shoes.id]), byId, {}).problems.join()).toMatch(/dress, or a top and a bottom/);
    expect(checkOutfit(raw([top.id]), byId, { allowIncomplete: true }).problems).toEqual([]);
  });
  it("flags dress+bottom and pinned-item omissions", () => {
    expect(checkOutfit(raw([dress.id, bottom.id, shoes.id]), byId, {}).problems.join()).toMatch(/dress and a bottom/);
    expect(checkOutfit(raw([top.id, bottom.id, shoes.id]), byId, { pinnedItemId: dress.id }).problems.join()).toMatch(/must include/);
  });
  it("dedupes repeated ids", () => {
    expect(checkOutfit(raw([top.id, top.id, bottom.id, shoes.id]), byId, {}).items).toHaveLength(3);
  });
  it("stylable check", () => {
    expect(wardrobeIsStylable([top])).toMatch(/at least a few/);
    expect(wardrobeIsStylable([top, bag, shoes])).toMatch(/dress|top and one bottom/);
    expect(wardrobeIsStylable(all)).toBeNull();
  });
});

describe("candidate selection", () => {
  it("sends the whole wardrobe when small", () => {
    const items = [item("top", "a"), item("bottom", "b")];
    expect(selectCandidates(items, ctx())).toHaveLength(2);
  });
  it("trims large wardrobes but keeps pinned item, shoes and accessories", () => {
    const tops = Array.from({ length: 200 }, (_, i) => item("top", `t${i}`, i === 150 ? { styleTags: ["chic"] } : {}));
    const pinned = tops[5];
    const shoes = item("shoes", "s");
    const acc = item("accessory", "a");
    const sel = selectCandidates([...tops, shoes, acc], ctx({ pinnedItemId: pinned.id }), 50);
    expect(sel.length).toBeLessThanOrEqual(50);
    const ids = new Set(sel.map((s) => s.id));
    expect(ids.has(pinned.id) && ids.has(shoes.id) && ids.has(acc.id)).toBe(true);
    expect(ids.has(tops[150].id)).toBe(true); // tag match wins a slot
  });
});

describe("generateOutfits end to end (mock Gemini)", () => {
  const top = item("top", "Cream sweater");
  const bottom = item("bottom", "Black satin skirt");
  const shoes = item("shoes", "Boots");
  const wardrobe = [top, bottom, shoes];
  const good = (ids: string[]) => ({
    outfits: [{ name: "Look", aesthetic: "chic", occasion: "dinner", items: ids.map((i) => ({ item_id: i, role: "x" })), why_it_works: "w", styling_instructions: ["tuck"] }],
  });

  it("returns a valid outfit in one call", async () => {
    const ff = fakeFetch([good([top.id, bottom.id, shoes.id])]);
    const out = await generateOutfits(cfg, wardrobe, ctx(), ff.f);
    expect(out).toHaveLength(1);
    expect(out[0].warnings).toEqual([]);
    expect(ff.calls).toBe(1);
  });
  it("re-prompts once with the problems, then accepts the fixed answer", async () => {
    const ff = fakeFetch([good([top.id, bottom.id, "fake-id"]), good([top.id, bottom.id, shoes.id])]);
    const out = await generateOutfits(cfg, wardrobe, ctx(), ff.f);
    expect(ff.calls).toBe(2);
    expect(ff.prompts[1]).toMatch(/PREVIOUS ATTEMPT HAD PROBLEMS/);
    expect(ff.prompts[1]).toMatch(/fake-id/);
    expect(out[0].warnings).toEqual([]);
  });
  it("keeps the outfit with warnings if the retry is still invalid, and never contains unknown ids", async () => {
    const ff = fakeFetch([good([top.id, bottom.id, "fake-id"])]);
    const out = await generateOutfits(cfg, wardrobe, ctx(), ff.f);
    expect(ff.calls).toBe(2);
    expect(out[0].warnings.length).toBeGreaterThan(0);
    expect(out[0].items.every((r) => wardrobe.some((w) => w.id === r.itemId))).toBe(true);
  });
  it("throws a friendly error on an unstylable wardrobe without calling the API", async () => {
    const ff = fakeFetch([good([])]);
    await expect(generateOutfits(cfg, [top], ctx(), ff.f)).rejects.toThrow(/at least a few/);
    expect(ff.calls).toBe(0);
  });
  it("throws when the model returns nothing usable", async () => {
    const ff = fakeFetch([{ outfits: [] }]);
    await expect(generateOutfits(cfg, wardrobe, ctx(), ff.f)).rejects.toThrow(/usable outfits/);
  });
  it("prompt lists items, pinned item and preferences", () => {
    const p = buildPrompt(ctx({ pinnedItemId: bottom.id, preferences: "no heels" }), wardrobe);
    expect(p).toContain(`id=${bottom.id}`);
    expect(p).toContain("MUST INCLUDE: Black satin skirt");
    expect(p).toContain("no heels");
  });
});

describe("weather", () => {
  const daily = {
    time: ["d0", "d1"],
    temperature_2m_max: [61.4, 75],
    temperature_2m_min: [48.2, 55],
    precipitation_probability_max: [70, 5],
    wind_speed_10m_max: [10, 25],
  };
  it("summarises rain and wind", () => {
    expect(summariseWeather(daily, 0)).toMatch(/high 61°F, low 48°F, 70% chance of rain/);
    expect(summariseWeather(daily, 1)).toMatch(/windy/);
  });
  it("fetches via geocoding then forecast", async () => {
    const f = (async (u: unknown) => {
      const url = String(u);
      if (url.includes("geocoding")) return new Response(JSON.stringify({ results: [{ name: "Oakland", latitude: 1, longitude: 2 }] }));
      return new Response(JSON.stringify({ daily }));
    }) as typeof fetch;
    expect(await fetchWeather("Oakland", 0, f)).toMatch(/^Oakland: high 61/);
  });
  it("errors on unknown city", async () => {
    const f = (async () => new Response(JSON.stringify({}))) as typeof fetch;
    await expect(fetchWeather("Nowhereville", 0, f)).rejects.toThrow(/Couldn't find/);
  });
});


function outfitOf(name: string, ids: [string, string][], over: Partial<Outfit> = {}): Outfit {
  return {
    id: `o-${name}`,
    name,
    aesthetic: "chic",
    occasion: "dinner",
    items: ids.map(([itemId, role]) => ({ itemId, role })),
    whyItWorks: "old why",
    stylingInstructions: ["old tip"],
    accessoryNote: "",
    optionalAdditions: [],
    warnings: [],
    saved: false,
    feedback: null,
    notes: "",
    request: "",
    createdAt: 1,
    ...over,
  };
}

describe("colours from Gemini", () => {
  it("parses, dedupes and caps colours", () => {
    const out = parseClassification({ items: [{ image: 1, name: "x", category: "top", colours: ["Black", "black", "Navy", "Cream", "Red"] }] }, 1);
    expect(out[0]?.colours).toEqual(["black", "navy", "cream"]);
  });
  it("returns empty colours when the model gives none, so pixel colours can stay", () => {
    expect(parseClassification({ items: [{ image: 1, name: "x", category: "top" }] }, 1)[0]?.colours).toEqual([]);
  });
});

describe("feedback", () => {
  const a = item("top", "Cream sweater");
  const b = item("bottom", "Black skirt");
  const c = item("shoes", "Boots");
  const byId = new Map([a, b, c].map((i) => [i.id, i]));
  const o = (name: string, over: Partial<Outfit>) => outfitOf(name, [[a.id, "top"], [b.id, "bottom"], [c.id, "shoes"]], over);

  it("liked = thumbs up or saved (unless disliked); disliked separate; newest first", () => {
    const fb = feedbackSummary(
      [
        o("Old like", { feedback: "like", createdAt: 1 }),
        o("New saved", { saved: true, createdAt: 3 }),
        o("Saved but disliked", { saved: true, feedback: "dislike", createdAt: 4 }),
        o("Meh", { feedback: "dislike", createdAt: 2 }),
        o("Untouched", { createdAt: 5 }),
      ],
      byId,
    );
    expect(fb.liked.map((l) => l.split(":")[0])).toEqual(["New saved", "Old like"]);
    expect(fb.disliked.map((l) => l.split(":")[0])).toEqual(["Saved but disliked", "Meh"]);
    expect(fb.liked[0]).toBe("New saved: Cream sweater + Black skirt + Boots");
  });
  it("skips looks whose items were all deleted and respects the cap", () => {
    const gone = outfitOf("Gone", [["deleted-id", "top"]], { feedback: "like" });
    expect(feedbackSummary([gone], byId).liked).toEqual([]);
    const many = Array.from({ length: 10 }, (_, i) => o(`L${i}`, { feedback: "like", createdAt: i }));
    expect(feedbackSummary(many, byId, 4).liked).toHaveLength(4);
  });
  it("prompt includes feedback and avoid sections only when given", () => {
    const base = buildPrompt(ctx(), [a, b, c]);
    expect(base).not.toMatch(/ALREADY HAS|REJECTED|DO NOT REPEAT/);
    const p = buildPrompt(
      ctx({ feedback: { liked: ["Look A: x + y"], disliked: ["Look B: p + q"] }, avoid: ["Cream sweater + Black skirt + Boots"] }),
      [a, b, c],
    );
    expect(p).toMatch(/LOOKS THE USER ALREADY HAS[\s\S]*Look A: x \+ y/);
    expect(p).not.toMatch(/lean toward this taste/);
    expect(p).toMatch(/LOOKS THE USER REJECTED[\s\S]*Look B: p \+ q/);
    expect(p).toMatch(/DO NOT REPEAT THESE EXACT COMBINATIONS[\s\S]*Cream sweater \+ Black skirt \+ Boots/);
  });
  it("describeCombo lists item names", () => {
    expect(describeCombo(o("x", {}), byId)).toBe("Cream sweater + Black skirt + Boots");
  });
});

describe("manual outfit edits", () => {
  const top1 = item("top", "White shirt");
  const top2 = item("top", "Black tee");
  const bot = item("bottom", "Jeans");
  const shoes = item("shoes", "Sneakers");
  const bag = item("accessory", "Tan bag", { subcategory: "bag" });
  const belt = item("accessory", "Belt", { subcategory: "belt" });
  const coat = item("outerwear", "Trench");
  const all = [top1, top2, bot, shoes, bag, belt, coat];
  const base = outfitOf("Base", [[top1.id, "top"], [bot.id, "bottom"], [shoes.id, "shoes"], [bag.id, "bag"]]);

  it("swap candidates are same-category and not already in the look", () => {
    expect(swapCandidates(base, top1.id, all).map((i) => i.name)).toEqual(["Black tee"]);
    expect(swapCandidates(base, bag.id, all).map((i) => i.name)).toEqual(["Belt"]);
    expect(swapCandidates(base, bot.id, all)).toEqual([]);
  });
  it("swap replaces in place, keeps role for accessories, marks stale, does not mutate", () => {
    const next = swapItem(base, top1.id, top2);
    expect(next.items.map((r) => r.itemId)).toEqual([top2.id, bot.id, shoes.id, bag.id]);
    expect(next.items[0].role).toBe("top");
    expect(next.stale).toBe(true);
    expect(base.stale).toBeUndefined();
    expect(swapItem(base, bag.id, belt).items[3]).toEqual({ itemId: belt.id, role: "bag" });
  });
  it("remove and add work and stay valid", () => {
    expect(removeItem(base, bag.id).items.map((r) => r.itemId)).not.toContain(bag.id);
    expect(addableItems(base, all).map((i) => i.name).sort()).toEqual(["Belt", "Trench"]);
    const added = addItem(base, coat);
    expect(added.items.at(-1)).toEqual({ itemId: coat.id, role: "outerwear" });
    expect(addItem(base, belt).items.at(-1)?.role).toBe("belt");
    // still passes validation after edits
    const byId = new Map(all.map((i) => [i.id, i]));
    const raw = { name: "", aesthetic: "", occasion: "", items: added.items.map((r) => ({ item_id: r.itemId, role: r.role })), why_it_works: "", styling_instructions: [], accessory_note: "", optional_additions: [] };
    expect(checkOutfit(raw, byId, {}).problems).toEqual([]);
  });
});

describe("refreshNotes", () => {
  const a = item("top", "Tee");
  const b = item("bottom", "Jeans");
  const o = outfitOf("L", [[a.id, "top"], [b.id, "bottom"]], { stale: true });
  const byId = new Map([a, b].map((i) => [i.id, i]));
  it("returns new notes and only lists the current items in the prompt", async () => {
    const ff = fakeFetch([{ why_it_works: "fresh", styling_instructions: ["tuck"], accessory_note: "" }]);
    const r = await refreshNotes(cfg, o, byId, ff.f);
    expect(r).toEqual({ whyItWorks: "fresh", stylingInstructions: ["tuck"], accessoryNote: "" });
    expect(ff.prompts[0]).toMatch(/REFRESH NOTES/);
    expect(ff.prompts[0]).toContain(a.id);
  });
  it("throws on an empty answer", async () => {
    const ff = fakeFetch([{ why_it_works: "" }]);
    await expect(refreshNotes(cfg, o, byId, ff.f)).rejects.toThrow(/refresh the notes/);
  });
});

describe("outfit count", () => {
  it("returns exactly the requested number even if the model over-delivers", async () => {
    const t = item("top", "T"), b = item("bottom", "B"), sh = item("shoes", "S");
    const mk = (n: string) => ({ name: n, items: [t, b, sh].map((i) => ({ item_id: i.id, role: "x" })), why_it_works: "w" });
    const ff = fakeFetch([{ outfits: [mk("one"), mk("two"), mk("three")] }]);
    const out = await generateOutfits(cfg, [t, b, sh], ctx({ count: 1 }), ff.f);
    expect(out).toHaveLength(1);
  });
});

describe("wear history", () => {
  const log = (date: string, ...itemIds: string[]): WearLog => ({ id: date + itemIds.join(), date, itemIds, createdAt: 0 });
  const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();

  it("localDate uses the local calendar day", () => {
    expect(localDate(new Date(2026, 11, 7, 23, 59))).toBe("2026-12-07");
    expect(localDate(new Date(2026, 0, 2, 0, 1))).toBe("2026-01-02");
  });
  it("daysBetween is whole days, safe across month ends and DST", () => {
    expect(daysBetween("2026-12-01", "2026-12-07")).toBe(6);
    expect(daysBetween("2026-02-27", "2026-03-02")).toBe(3);
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2); // US DST starts 8 Mar
    expect(daysBetween("2026-12-07", "2026-12-07")).toBe(0);
  });
  it("wearStats counts distinct days and keeps the latest date", () => {
    const st = wearStats([log("2026-12-01", "a", "b"), log("2026-12-05", "a"), log("2026-12-05", "a")]);
    expect(st.get("a")).toEqual({ count: 2, last: "2026-12-05" });
    expect(st.get("b")).toEqual({ count: 1, last: "2026-12-01" });
    expect(st.get("c")).toBeUndefined();
  });
  it("wearLabel", () => {
    expect(wearLabel(undefined, "2026-12-07")).toBe("never worn");
    expect(wearLabel({ count: 1, last: "2026-12-07" }, "2026-12-07")).toBe("worn 1× · today");
    expect(wearLabel({ count: 3, last: "2026-12-06" }, "2026-12-07")).toBe("worn 3× · yesterday");
    expect(wearLabel({ count: 3, last: "2026-11-27" }, "2026-12-07")).toBe("worn 3× · 10 days ago");
  });
  it("a new, never-worn piece is not neglected; an old one is; a long-idle worn one is", () => {
    const fresh = item("top", "Fresh", { createdAt: day(2026, 12, 5) });
    const old = item("top", "Old", { createdAt: day(2026, 9, 1) });
    expect(isNeglected(fresh, undefined, "2026-12-07")).toBe(false);
    expect(isNeglected(old, undefined, "2026-12-07")).toBe(true);
    expect(isNeglected(old, { count: 2, last: "2026-12-01" }, "2026-12-07")).toBe(false);
    expect(isNeglected(old, { count: 2, last: "2026-10-01" }, "2026-12-07")).toBe(true);
  });
  it("wearHints splits recent (last 7 days) from neglected (30+ days)", () => {
    const a = item("top", "A", { createdAt: day(2026, 6, 1) });
    const b = item("top", "B", { createdAt: day(2026, 6, 1) });
    const c = item("top", "C", { createdAt: day(2026, 6, 1) });
    const d = item("top", "D", { createdAt: day(2026, 12, 6) });
    const h = wearHints([a, b, c, d], [log("2026-12-05", a.id), log("2026-11-29", b.id)], "2026-12-07");
    expect(h.recentIds).toEqual([a.id]); // b (8 days ago) is neither recent nor neglected; d is brand new
    expect(h.neglectedIds).toEqual([c.id]);
  });

  it("prompt lists recent and neglected pieces by id, only those in the candidate list", () => {
    const t = item("top", "Silk tee"), b = item("bottom", "Jeans"), sh = item("shoes", "Boots"), gone = item("top", "Not a candidate");
    const text = buildPrompt(ctx({ wear: { recentIds: [t.id, gone.id], neglectedIds: [b.id] } }), [t, b, sh]);
    expect(text).toMatch(/RECENTLY WORN[^\n]*\n- Silk tee \(id=/);
    expect(text).toMatch(/NOT WORN IN A WHILE[^\n]*\n- Jeans \(id=/);
    expect(text).not.toContain("Not a candidate");
  });
  it("prompt omits wear sections when there is no wear data, and never hints at the pinned piece", () => {
    const t = item("top", "Silk tee"), b = item("bottom", "Jeans"), sh = item("shoes", "Boots");
    expect(buildPrompt(ctx(), [t, b, sh])).not.toMatch(/RECENTLY WORN|NOT WORN IN A WHILE/);
    const pinned = buildPrompt(ctx({ pinnedItemId: t.id, wear: { recentIds: [t.id], neglectedIds: [] } }), [t, b, sh]);
    expect(pinned).not.toMatch(/RECENTLY WORN/);
  });
});

describe("never repeat a look already worn", () => {
  const t1 = item("top", "Tee A"), t2 = item("top", "Tee B"), b1 = item("bottom", "Jeans"), b2 = item("bottom", "Skirt");
  const sh = item("shoes", "Boots"), bag = item("accessory", "Bag"), coat = item("outerwear", "Coat");
  const all = [t1, t2, b1, b2, sh, bag, coat];
  const byId = new Map(all.map((i) => [i.id, i]));
  const worn = [[t1.id, b1.id, sh.id, bag.id]];
  const log = (date: string, ...itemIds: string[]): WearLog => ({ id: date + itemIds.length, date, itemIds, createdAt: 0 });

  it("same top+bottom is a repeat even with different shoes/outerwear/accessories", () => {
    expect(repeatsWornLook([t1.id, b1.id, sh.id], worn, byId)).toBe(true);
    expect(repeatsWornLook([t1.id, b1.id, sh.id, coat.id], worn, byId)).toBe(true);
  });
  it("a different top or bottom is not a repeat", () => {
    expect(repeatsWornLook([t2.id, b1.id, sh.id], worn, byId)).toBe(false);
    expect(repeatsWornLook([t1.id, b2.id, sh.id], worn, byId)).toBe(false);
  });
  it("no worn looks, or no core pieces, is never a repeat", () => {
    expect(repeatsWornLook([t1.id, b1.id], undefined, byId)).toBe(false);
    expect(repeatsWornLook([sh.id, bag.id], [[sh.id, bag.id]], byId)).toBe(false);
  });
  it("recentCombos keeps multi-piece looks from the last 7 days only", () => {
    const logs = [log("2026-12-09", t1.id, b1.id), log("2026-12-08", t2.id), log("2026-12-01", t2.id, b2.id), log("2026-12-03", t2.id, b2.id, sh.id)];
    expect(recentCombos(logs, "2026-12-09")).toEqual([[t1.id, b1.id], [t2.id, b2.id, sh.id]]);
  });
  it("checkOutfit flags a repeat", () => {
    const raw = { name: "x", items: [t1, b1, sh].map((i) => ({ item_id: i.id, role: "x" })), why_it_works: "", styling_instructions: [], accessory_note: "", optional_additions: [], aesthetic: "", occasion: "" };
    expect(checkOutfit(raw as never, byId, { wear: { recentIds: [], neglectedIds: [], combos: worn } }).problems).toContain("Repeats a look the user already wore recently");
    expect(checkOutfit(raw as never, byId, {}).problems).toEqual([]);
  });
  it("prompt lists the worn looks by name", () => {
    const text = buildPrompt(ctx({ wear: { recentIds: [], neglectedIds: [], combos: worn } }), all);
    expect(text).toMatch(/LOOKS ALREADY WORN RECENTLY[^\n]*\n- Tee A \+ Jeans \+ Boots \+ Bag/);
  });
  it("generateOutfits retries a repeat, then drops it if a fresh look exists", async () => {
    const mk = (n: string, parts: WardrobeItem[]) => ({ name: n, items: parts.map((i) => ({ item_id: i.id, role: "x" })), why_it_works: "w" });
    const repeat = mk("repeat", [t1, b1, sh]);
    const fresh = mk("fresh", [t2, b1, sh]);
    const ff = fakeFetch([{ outfits: [repeat, fresh] }, { outfits: [repeat, fresh] }]);
    const out = await generateOutfits(cfg, all, ctx({ count: 2, wear: { recentIds: [], neglectedIds: [], combos: worn } }), ff.f);
    expect(ff.prompts).toHaveLength(2);
    expect(ff.prompts[1]).toContain("Repeats a look the user already wore recently");
    expect(out.map((o) => o.name)).toEqual(["fresh"]);
  });
  it("generateOutfits keeps a repeat (with a warning) when it is the only option", async () => {
    const only = { name: "only", items: [t1, b1, sh].map((i) => ({ item_id: i.id, role: "x" })), why_it_works: "w" };
    const ff = fakeFetch([{ outfits: [only] }, { outfits: [only] }]);
    const out = await generateOutfits(cfg, all, ctx({ count: 1, wear: { recentIds: [], neglectedIds: [], combos: worn } }), ff.f);
    expect(out).toHaveLength(1);
    expect(out[0].warnings.join(" ")).toMatch(/already wore/);
  });
});

describe("hard rotation", () => {
  const t1 = item("top", "Tee A"), t2 = item("top", "Tee B"), b1 = item("bottom", "Jeans"), b2 = item("bottom", "Skirt");
  const sh = item("shoes", "Boots");
  const all = [t1, t2, b1, b2, sh];
  const mk = (n: string, parts: WardrobeItem[]) => ({ name: n, items: parts.map((i) => ({ item_id: i.id, role: "x" })), why_it_works: "w" });
  const wear = (recentCoreIds: string[]) => ({
    recentIds: recentCoreIds,
    neglectedIds: [],
    combos: [],
    lastWorn: Object.fromEntries(recentCoreIds.map((id) => [id, "2026-12-08"])),
    today: "2026-12-09",
    hard: { recentCoreIds },
  });
  const wardrobeIds = (prompt: string) => prompt.split("\n").filter((l) => l.startsWith("id=")).map((l) => l.split(" | ")[0].slice(3));

  it("builds looks only from pieces not worn in the window", async () => {
    const ff = fakeFetch([{ outfits: [mk("fresh", [t2, b2, sh])] }]);
    const out = await generateOutfits(cfg, all, ctx({ count: 1, wear: wear([t1.id, b1.id]) }), ff.f);
    expect(ff.calls).toBe(1);
    expect(wardrobeIds(ff.prompts[0]).sort()).toEqual([t2.id, b2.id, sh.id].sort());
    expect(out.map((o) => o.name)).toEqual(["fresh"]);
    expect(out[0].warnings).toEqual([]);
  });
  it("tops up from the whole wardrobe when the unworn pieces can't fill the count, and labels reuse", async () => {
    const ff = fakeFetch([{ outfits: [mk("fresh", [t2, b2, sh])] }, { outfits: [mk("topup", [t1, b2, sh])] }]);
    const out = await generateOutfits(cfg, all, ctx({ count: 2, wear: wear([t1.id]) }), ff.f);
    expect(ff.calls).toBe(2);
    expect(wardrobeIds(ff.prompts[1])).toHaveLength(5);
    expect(ff.prompts[1]).toContain("Tee B + Skirt + Boots"); // do-not-repeat list
    expect(out.map((o) => o.name)).toEqual(["fresh", "topup"]);
    expect(out[1].warnings.join(" ")).toMatch(/Reuses Tee A \(worn yesterday\)/);
  });
  it("skips the fresh pass when the unworn pieces can't make a look at all", async () => {
    const ff = fakeFetch([{ outfits: [mk("only", [t1, b1, sh])] }]);
    const out = await generateOutfits(cfg, all, ctx({ count: 1, wear: wear([t1.id, t2.id]) }), ff.f);
    expect(ff.calls).toBe(1);
    expect(wardrobeIds(ff.prompts[0])).toHaveLength(5);
    expect(out[0].warnings.join(" ")).toMatch(/Reuses Tee A/);
  });
  it("behaves like a normal request when nothing was worn in the window", async () => {
    const ff = fakeFetch([{ outfits: [mk("a", [t1, b1, sh])] }]);
    const out = await generateOutfits(cfg, all, ctx({ count: 1, wear: wear([]) }), ff.f);
    expect(ff.calls).toBe(1);
    expect(out[0].warnings).toEqual([]);
  });
  it("a pinned piece stays available even if it was worn recently", async () => {
    const ff = fakeFetch([{ outfits: [mk("pin", [t1, b2, sh])] }]);
    const out = await generateOutfits(cfg, all, ctx({ count: 1, pinnedItemId: t1.id, wear: wear([t1.id, b1.id]) }), ff.f);
    expect(wardrobeIds(ff.prompts[0])).toContain(t1.id);
    expect(wardrobeIds(ff.prompts[0])).not.toContain(b1.id);
    expect(out[0].warnings).toEqual([]);
  });
  it("API errors still surface (not swallowed as 'no outfits')", async () => {
    const f = (async () => new Response(JSON.stringify({ error: { message: "bad key" } }), { status: 403 })) as typeof fetch;
    await expect(generateOutfits(cfg, all, ctx({ count: 1, wear: wear([t1.id]) }), f)).rejects.toThrow();
  });
});

describe("wear windows", () => {
  const a = item("top", "A", { createdAt: 0 }), b = item("bottom", "B", { createdAt: 0 }), s = item("shoes", "S", { createdAt: 0 });
  const mkLog = (date: string, ...itemIds: string[]): WearLog => ({ id: date + itemIds.join(), date, itemIds, createdAt: 0 });
  it("recentCoreIds honours a custom window and ignores shoes", async () => {
    const { recentCoreIds } = await import("./wear");
    const logs = [mkLog("2026-12-09", a.id, s.id), mkLog("2026-11-20", b.id)];
    expect(recentCoreIds([a, b, s], logs, "2026-12-09", 7)).toEqual([a.id]);
    expect(recentCoreIds([a, b, s], logs, "2026-12-09", 30)).toEqual([a.id, b.id]);
    expect(recentCoreIds([a, b, s], logs, "2026-12-09", 180)).toEqual([a.id, b.id]);
  });
  it("wearHints and recentCombos use the same window", () => {
    const logs = [mkLog("2026-10-15", a.id, b.id)];
    expect(wearHints([a, b], logs, "2026-12-09", 7).recentIds).toEqual([]);
    expect(wearHints([a, b], logs, "2026-12-09", 90).recentIds).toEqual([a.id, b.id]);
    expect(recentCombos(logs, "2026-12-09", 90)).toHaveLength(1);
    expect(recentCombos(logs, "2026-12-09", 30)).toHaveLength(0);
  });
});

describe("background-removal strategies", () => {
  it("RMBG: custom model loader first, plain pipeline later, smaller model last", () => {
    expect(listStrategies("briaai/RMBG-1.4", true).map(strategyName)).toEqual([
      "model/webgpu/fp32",
      "model/wasm/fp32",
      "pipeline/wasm/fp32",
      "model/wasm/q8",
    ]);
  });
  it("skips WebGPU when there is no usable GPU", () => {
    expect(listStrategies("briaai/RMBG-1.4", false).map(strategyName)).not.toContain("model/webgpu/fp32");
    expect(listStrategies("Xenova/modnet", false).map(strategyName)).toEqual(["pipeline/wasm/fp32", "pipeline/wasm/q8"]);
  });
  it("other models only use the stock pipeline", () => {
    const names = listStrategies("Xenova/modnet", true).map(strategyName);
    expect(names[0]).toBe("pipeline/webgpu/fp32");
    expect(names.every((n) => n.startsWith("pipeline/"))).toBe(true);
  });
  it("summaries list only the failures, with their reasons", () => {
    const text = summariseAttempts([
      { strategy: "model/wasm/fp32", ok: false, ms: 5, error: "out of memory" },
      { strategy: "pipeline/wasm/fp32", ok: true, ms: 9 },
    ]);
    expect(text).toBe("model/wasm/fp32: out of memory");
    expect(summariseAttempts([{ strategy: "a", ok: true, ms: 1 }])).toBe("");
  });
});

describe("elevate this look", () => {
  const top = item("top", "Cream sweater");
  const bottom = item("bottom", "Black skirt");
  const shoes = item("shoes", "Boots");
  const belt = item("accessory", "Gold belt", { subcategory: "belt" });
  const bag = item("accessory", "Structured bag", { subcategory: "bag" });
  const coat = item("outerwear", "Camel coat");
  const heels = item("shoes", "Heels");
  const all = [top, bottom, shoes, belt, bag, coat, heels];
  const look: Outfit = {
    id: "o1", name: "Look", aesthetic: "chic", occasion: "dinner", whyItWorks: "", stylingInstructions: [], accessoryNote: "",
    optionalAdditions: [], warnings: [], saved: false, feedback: null, notes: "", request: "", createdAt: 0,
    items: [top, bottom, shoes, bag].map((i) => ({ itemId: i.id, role: i.category })),
  };

  it("only offers owned accessories and outerwear that are not already in the look", () => {
    expect(elevateCandidates(look, all).map((i) => i.name).sort()).toEqual(["Camel coat", "Gold belt"]);
  });
  it("drops invented ids, non-addable categories, duplicates and extra suggestions", () => {
    const el = parseElevation(
      {
        verdict: "Nice base.",
        add: [
          { item_id: belt.id, reason: "defines waist" },
          { item_id: belt.id, reason: "dup" },
          { item_id: "ghost", reason: "invented" },
          { item_id: heels.id, reason: "shoes are not addable" },
          { item_id: bag.id, reason: "already in the look" },
          { item_id: coat.id, reason: "layer" },
        ],
        remove: [{ item_id: bag.id, reason: "too much" }, { item_id: top.id, reason: "never remove a top" }],
        styling_adjustments: ["Tuck the sweater", " "],
        missing_items: [{ name: "Silk scarf", why: "colour", search: "silk scarf" }, { name: "", why: "", search: "" }],
      },
      look,
      all,
    )!;
    expect(el.adds.map((a) => a.itemId)).toEqual([belt.id, coat.id]);
    expect(el.removes.map((a) => a.itemId)).toEqual([bag.id]);
    expect(el.adjustments).toEqual(["Tuck the sweater"]);
    expect(el.missing).toEqual([{ name: "Silk scarf", why: "colour", query: "silk scarf" }]);
  });
  it("returns null when there is nothing usable", () => {
    expect(parseElevation({ verdict: "" }, look, all)).toBeNull();
    expect(parseElevation("nonsense", look, all)).toBeNull();
  });
  it("applying an add or remove edits the look without any model call", () => {
    const added = applyAdd(look, belt);
    expect(added.items.map((r) => r.itemId)).toContain(belt.id);
    expect(added.stale).toBe(true);
    expect(applyAdd(added, belt).items.filter((r) => r.itemId === belt.id)).toHaveLength(1);
    expect(applyRemove(look, bag.id).items.map((r) => r.itemId)).not.toContain(bag.id);
  });
  it("sends the wardrobe-first prompt, hides hair/makeup unless asked, and validates the answer", async () => {
    const ff = fakeFetch([
      { verdict: "Good.", add: [{ item_id: belt.id, reason: "waist" }], remove: [], styling_adjustments: ["Roll sleeves"], hair_makeup: ["Sleek bun"], missing_items: [] },
    ]);
    const el = await elevateLook(cfg, look, all, { preferences: "no heels", hairMakeup: false }, ff.f);
    expect(ff.prompts[0]).toContain(`id=${belt.id}`);
    expect(ff.prompts[0]).toContain("no heels");
    expect(ff.prompts[0]).toContain("return an empty array");
    expect(el.hairMakeup).toEqual([]);
    expect(el.adds).toHaveLength(1);
    const ff2 = fakeFetch([{ verdict: "Good.", hair_makeup: ["Sleek bun"] }]);
    expect((await elevateLook(cfg, look, all, { preferences: "", hairMakeup: true }, ff2.f)).hairMakeup).toEqual(["Sleek bun"]);
  });
  it("throws a friendly error on an unusable answer", async () => {
    const ff = fakeFetch([{}]);
    await expect(elevateLook(cfg, look, all, { preferences: "", hairMakeup: false }, ff.f)).rejects.toThrow(/usable suggestions/);
  });
  it("shopping links are plain searches", () => {
    expect(shopSearchUrl("black belt & buckle")).toBe("https://www.google.com/search?tbm=shop&q=black%20belt%20%26%20buckle");
  });
});

describe("wardrobe gap analysis", () => {
  const w = [
    item("top", "White tee"), item("top", "Navy knit", { colours: ["navy"], seasonTags: ["winter"] }),
    item("bottom", "Jeans", { colours: ["blue"] }), item("bottom", "Black trousers"),
    item("shoes", "Sneakers", { colours: ["white"] }),
  ];
  it("counts coverage without any AI", () => {
    const c = wardrobeCoverage(w);
    expect(c.total).toBe(5);
    expect(c.byCategory.top).toBe(2);
    expect(c.basePairs).toBe(4);
    expect(c.missingCategories).toEqual(["outerwear", "accessory"]);
    expect(c.neutralShare).toBeCloseTo(0.8);
    const facts = coverageFacts(c).join(" ");
    expect(facts).toMatch(/No outerwear yet/);
    expect(facts).toMatch(/Nothing tagged for spring, summer, autumn/);
  });
  it("keeps only owned ids, ranks by priority and caps at five", () => {
    const rep = parseGapReport(
      {
        summary: "Solid basics.",
        gaps: [
          { name: "Belt", why: "x", priority: "nice", pairs_with: [w[2].id], search: "brown leather belt" },
          { name: "Blazer", why: "y", priority: "essential", pairs_with: [w[0].id, "ghost", w[0].id], search: "" },
          ...Array.from({ length: 6 }, (_, i) => ({ name: `Extra ${i}`, why: "", priority: "weird", pairs_with: [], search: "" })),
        ],
        keep_in_mind: ["a", "b", "c", "d"],
      },
      w,
    )!;
    expect(rep.gaps).toHaveLength(5);
    expect(rep.gaps[0].name).toBe("Blazer");
    expect(rep.gaps[0].pairsWith).toEqual([w[0].id]);
    expect(rep.gaps[0].query).toBe("Blazer");
    expect(rep.gaps.find((g) => g.name === "Extra 0")!.priority).toBe("useful");
    expect(rep.notes).toHaveLength(3);
  });
  it("accepts an honest 'no gaps' answer and rejects empties", () => {
    expect(parseGapReport({ summary: "Already versatile.", gaps: [] }, w)!.gaps).toEqual([]);
    expect(parseGapReport({ gaps: [] }, w)).toBeNull();
  });
  it("refuses tiny wardrobes without calling the API and includes budget in the prompt", async () => {
    const ff = fakeFetch([{ summary: "ok", gaps: [] }]);
    await expect(analyseGaps(cfg, w.slice(0, 3), { preferences: "", budget: "" }, ff.f)).rejects.toThrow(/at least 5/);
    expect(ff.calls).toBe(0);
    await analyseGaps(cfg, w, { preferences: "", budget: "under $80" }, ff.f);
    expect(ff.prompts[0]).toContain("under $80");
    expect(ff.prompts[0]).toContain("Never invent ids");
  });
});

describe("elevate preview board", () => {
  const top = item("top", "Cream sweater");
  const bottom = item("bottom", "Black skirt");
  const shoes = item("shoes", "Boots");
  const belt = item("accessory", "Gold belt", { subcategory: "belt" });
  const bag = item("accessory", "Tan bag", { subcategory: "bag" });
  const coat = item("outerwear", "Camel coat");
  const byId = new Map([top, bottom, shoes, belt, bag, coat].map((i) => [i.id, i]));
  const look = {
    id: "o", name: "L", aesthetic: "", occasion: "", whyItWorks: "", stylingInstructions: [], accessoryNote: "", optionalAdditions: [],
    warnings: [], saved: true, feedback: null, notes: "", request: "", createdAt: 0,
    items: [top, bottom, shoes, bag].map((i) => ({ itemId: i.id, role: i.category })),
  } as Outfit;
  const el = {
    verdict: "v", hairMakeup: [], adjustments: [], createdAt: 0,
    adds: [{ itemId: belt.id, reason: "" }, { itemId: coat.id, reason: "" }, { itemId: top.id, reason: "already in" }, { itemId: "gone", reason: "deleted" }],
    removes: [{ itemId: bag.id, reason: "" }],
    missing: [{ name: "Flats", why: "", query: "black flats" }],
  };
  it("splits the look into keep / add / remove / not-owned", () => {
    const plan = previewPlan(look, el, byId);
    expect(plan.keep.map((r) => r.itemId)).toEqual([top.id, bottom.id, shoes.id]);
    expect(plan.remove.map((r) => r.itemId)).toEqual([bag.id]);
    expect(plan.add.map((r) => r.itemId)).toEqual([belt.id, coat.id]); // already-in-look and deleted ids skipped
    expect(plan.add[0].role).toBe("belt");
    expect(plan.missing).toHaveLength(1);
  });
  it("Apply all matches the preview exactly", () => {
    const out = applyAll(look, el, byId);
    expect(out.items.map((r) => r.itemId).sort()).toEqual([top.id, bottom.id, shoes.id, belt.id, coat.id].sort());
    expect(out.stale).toBe(true);
    expect(applyAll(out, el, byId).items).toHaveLength(5); // idempotent
  });
  it("not-owned pieces link to an image search", () => {
    expect(imageSearchUrl("black flats")).toBe("https://www.google.com/search?tbm=isch&q=black%20flats");
  });
});

describe("wardrobe filters", () => {
  const day = 86_400_000;
  const a = item("top", "A", { colours: ["White"], seasonTags: ["spring", "summer"], occasionTags: ["work"], styleTags: ["classic"], createdAt: Date.now() - 2 * day });
  const b = item("bottom", "B", { colours: ["black", "gold"], seasonTags: ["winter"], occasionTags: ["dinner"], styleTags: ["edgy"], createdAt: Date.now() - 40 * day });
  const c = item("shoes", "C", { colours: [], seasonTags: [], occasionTags: ["work"], styleTags: [] });
  const items = [a, b, c];
  it("lists only values in use, case-insensitively merged, most common first", () => {
    const f = facets(items);
    expect(f.colour.map(([v]) => v)).toEqual(["black", "gold", "white"]);
    expect(f.occasion[0]).toEqual(["work", 2]);
  });
  it("matches any colour of the item, case-insensitively, and combines filters with AND", () => {
    expect(matchesFilters(b, { ...NO_FILTERS, colour: "GOLD" })).toBe(true);
    expect(matchesFilters(a, { ...NO_FILTERS, colour: "black" })).toBe(false);
    expect(items.filter((i) => matchesFilters(i, { ...NO_FILTERS, occasion: "work", season: "spring" }))).toEqual([a]);
    expect(items.filter((i) => matchesFilters(i, NO_FILTERS))).toHaveLength(3);
  });
  it("counts active filters and flags recently added items", () => {
    expect(activeFilterCount({ ...NO_FILTERS, colour: "white", style: "edgy" })).toBe(2);
    expect(addedRecently(a)).toBe(true);
    expect(addedRecently(b)).toBe(false);
  });
});

describe("collections", () => {
  const mk = (id: string, cols?: string[]) => ({ id, collectionIds: cols }) as Outfit;
  it("toggles membership without mutating", () => {
    const o = mk("1", ["a"]);
    expect(toggleCollection(o, "b")).toEqual(["a", "b"]);
    expect(toggleCollection(o, "a")).toEqual([]);
    expect(toggleCollection(mk("2"), "a")).toEqual(["a"]);
    expect(o.collectionIds).toEqual(["a"]);
  });
  it("filters looks by collection; 'all' and looks without the field behave", () => {
    const looks = [mk("1", ["a"]), mk("2"), mk("3", ["a", "b"])];
    expect(filterByCollection(looks, "all")).toHaveLength(3);
    expect(filterByCollection(looks, "a").map((o) => o.id)).toEqual(["1", "3"]);
    expect(filterByCollection(looks, "zzz")).toEqual([]);
  });
  it("cleans names and detects duplicates case-insensitively", () => {
    expect(cleanName("  Date   night ")).toBe("Date night");
    const all = [{ id: "1", name: "Work", createdAt: 0 }];
    expect(nameTaken(" work ", all)).toBe(true);
    expect(nameTaken("work", all, "1")).toBe(false); // renaming to its own name
    expect(nameTaken("Travel", all)).toBe(false);
  });
});

describe("structured style profile", () => {
  it("builds one preference string from the profile and the free text", () => {
    const s = {
      profile: { aesthetics: ["Parisian", "Minimalist"], likeColours: "cream, navy", avoidColours: " orange ", comfort: ["no-heels", "layers"], budget: "under $80" },
      preferences: "I run errands by bike",
    };
    const txt = preferenceText(s);
    expect(txt).toContain("Favourite aesthetics: Parisian, Minimalist");
    expect(txt).toContain("Preferred colours: cream, navy");
    expect(txt).toContain("AVOID these colours: orange");
    expect(txt).toContain("No heels");
    expect(txt).toContain("Prefer layered looks");
    expect(txt).toContain("I run errands by bike");
    expect(txt).not.toContain("under $80"); // budget is for shopping suggestions, not styling
  });
  it("is unchanged free text when no profile is set, and empty when nothing is set", () => {
    expect(preferenceText({ profile: normaliseProfile(undefined), preferences: "no heels, avoid orange" })).toBe("no heels, avoid orange");
    expect(preferenceText({ profile: normaliseProfile(undefined), preferences: "" })).toBe("");
  });
  it("keeps a valid trends lens and falls back to everything", () => {
    expect(normaliseProfile({ lens: "men" } as never).lens).toBe("men");
    expect(normaliseProfile({ lens: "x" } as never).lens).toBe("all");
    expect(normaliseProfile(undefined).lens).toBe("all");
  });
  it("repairs old or partial saved settings and drops unknown values", () => {
    const p = normaliseProfile({ aesthetics: ["Parisian", "Nonsense"], comfort: ["no-heels", "bogus"], likeColours: 5 as unknown as string });
    expect(p).toEqual({ lens: "all", aesthetics: ["Parisian"], likeColours: "", avoidColours: "", comfort: ["no-heels"], budget: "" });
    expect(normaliseProfile(undefined).comfort).toEqual([]);
  });
  it("contradictory comfort rules switch each other off", () => {
    expect(toggleComfort(["trousers"], "dresses")).toEqual(["dresses"]);
    expect(toggleComfort(["cold", "layers"], "warm")).toEqual(["layers", "warm"]);
    expect(toggleComfort(["layers"], "layers")).toEqual([]);
    expect(COMFORT_RULES.filter((r) => r.opposite).every((r) => COMFORT_RULES.find((o) => o.key === r.opposite)?.opposite === r.key)).toBe(true);
  });
  it("user tags reach the stylist and the tag filter", () => {
    const x = item("top", "Silk shirt", { tags: ["wedding guest"] });
    expect(buildPrompt(ctx(), [x])).toContain("tags: wedding guest");
    expect(facets([x]).tag).toEqual([["wedding guest", 1]]);
    expect(matchesFilters(x, { ...NO_FILTERS, tag: "Wedding Guest" })).toBe(true);
    expect(matchesFilters(item("top", "Plain"), { ...NO_FILTERS, tag: "wedding guest" })).toBe(false);
  });
});

describe("cost per wear", () => {
  it("divides price by distinct wear days; unknown until worn", () => {
    expect(costPerWear(60, 4)).toBe(15);
    expect(costPerWear(60, 0)).toBeNull();
    expect(costPerWear(undefined, 3)).toBeNull();
    expect(costPerWear(0, 2)).toBe(0);
    expect(costPerWear(-5, 2)).toBeNull();
  });
  it("parses typed prices leniently and rejects junk", () => {
    expect(parsePrice("$59.90")).toBe(59.9);
    expect(parsePrice("1,200")).toBe(1200);
    expect(parsePrice("")).toBeUndefined();
    expect(parsePrice("abc")).toBeUndefined();
    expect(parsePrice("-3")).toBeUndefined();
    expect(money(15)).toBe("$15");
    expect(money(4.5)).toBe("$4.50");
    expect(money(249.6)).toBe("$250");
  });
  it("summarises spend, unworn spend, best and worst value", () => {
    const a = item("top", "A", { price: 100 });
    const b = item("top", "B", { price: 20 });
    const c = item("shoes", "C", { price: 80 });
    const d = item("top", "D");
    const stats = new Map([[a.id, { count: 2, last: "2026-12-01" }], [b.id, { count: 10, last: "2026-12-01" }]]);
    const v = valueSummary([a, b, c, d], stats);
    expect(v.pricedCount).toBe(3);
    expect(v.totalSpent).toBe(200);
    expect(v.neverWornSpend).toBe(80);
    expect(v.best?.item.name).toBe("B");
    expect(v.best?.cpw).toBe(2);
    expect(v.worst?.item.name).toBe("A");
    expect(valueSummary([d], new Map()).best).toBeUndefined();
  });
});

describe("home summary", () => {
  const a = item("top", "Worn lots", { createdAt: Date.parse("2026-10-01") });
  const b = item("bottom", "Idle", { createdAt: Date.parse("2026-09-01") });
  const c = item("shoes", "New", { createdAt: Date.parse("2026-12-10") });
  const w = (date: string, ids: string[]) => ({ id: date + ids.join(), date, itemIds: ids, createdAt: 0 }) as WearLog;
  const wears = [w("2026-12-09", [a.id, c.id]), w("2026-12-05", [a.id]), w("2026-10-20", [b.id])];
  const looks = [
    { id: "1", createdAt: 1, feedback: "like", saved: true, name: "old fave" },
    { id: "2", createdAt: 4, feedback: null, saved: false, name: "newest" },
    { id: "3", createdAt: 3, feedback: "dislike", saved: true, name: "no" },
    { id: "4", createdAt: 2, feedback: "like", saved: false, name: "liked unsaved" },
    { id: "5", createdAt: 0, feedback: null, saved: false, name: "oldest" },
  ] as Outfit[];
  const s = homeSummary([a, b, c], wears, looks, "2026-12-11");
  it("recent = newest three; favourites = explicit likes only", () => {
    expect(s.recent.map((o) => o.id)).toEqual(["2", "3", "4"]);
    expect(s.favourites.map((o) => o.id)).toEqual(["4", "1"]);
  });
  it("idle pieces are 30+ days unworn; a piece added yesterday is not idle", () => {
    expect(s.idle.map((i) => i.name)).toEqual(["Idle"]);
  });
  it("counts recent wears and ranks most worn", () => {
    expect(s.wears30).toBe(3); // the October wear is outside 30 days
    expect(s.mostWorn[0]).toEqual({ item: a, count: 2 });
  });
  it("has quick styles with an occasion each", () => {
    expect(QUICK_STYLES.every((q) => q.request && q.occasion)).toBe(true);
  });
});

describe("scanning several garments from one photo", () => {
  it("keeps valid boxes, clamps to the image, orders in reading order", () => {
    const d = parseDetections({
      items: [
        { label: "shoes", box_2d: [600, 500, 900, 800] },
        { label: "shirt", box_2d: [100, 50, 450, 400] },
        { label: "skirt", box_2d: [110, 520, 460, 960] },
        { label: "off-image", box_2d: [-50, -20, 300, 1200] },
      ],
    });
    expect(d.map((x) => x.label)).toEqual(["off-image", "shirt", "skirt", "shoes"]);
    expect(d[0].box).toEqual([0, 0, 300, 1000]);
  });
  it("drops garbage: too small, duplicates, wrong shape, non-numbers; swaps reversed corners", () => {
    const d = parseDetections({
      items: [
        { label: "speck", box_2d: [500, 500, 510, 520] },
        { label: "a", box_2d: [100, 100, 500, 500] },
        { label: "a again", box_2d: [105, 105, 495, 505] },
        { label: "bad", box_2d: [1, 2, 3] },
        { label: "nan", box_2d: ["x", 1, 2, 3] },
        "nonsense",
        { label: "flipped", box_2d: [900, 900, 600, 600] },
      ],
    });
    expect(d.map((x) => x.label)).toEqual(["a", "flipped"]);
    expect(d[1].box).toEqual([600, 600, 900, 900]);
    expect(parseDetections("nope")).toEqual([]);
    expect(parseDetections({ items: [] })).toEqual([]);
  });
  it("caps at 12 pieces", () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ label: `p${i}`, box_2d: [(i % 6) * 160, Math.floor(i / 6) * 190, (i % 6) * 160 + 120, Math.floor(i / 6) * 190 + 150] }));
    expect(parseDetections({ items }).length).toBe(12);
  });
  it("maps a 0-1000 box to pixels with padding, never leaving the image", () => {
    expect(boxToRect([100, 200, 500, 600], 2000, 1000, 0)).toEqual({ x: 400, y: 100, w: 800, h: 400 });
    const r = boxToRect([0, 0, 1000, 1000], 800, 600);
    expect(r).toEqual({ x: 0, y: 0, w: 800, h: 600 });
    const padded = boxToRect([100, 100, 300, 300], 1000, 1000);
    expect(padded.x).toBeLessThan(100);
    expect(padded.x + padded.w).toBeGreaterThan(300);
  });
  it("sends the photo plus a detection prompt and returns pixel rects", async () => {
    const ff = fakeFetch([{ items: [{ label: "tee", box_2d: [0, 0, 500, 500] }, { label: "jeans", box_2d: [500, 500, 1000, 1000] }] }]);
    const res = await detectGarments(cfg, "AAAA", 1000, 2000, ff.f);
    expect(ff.prompts[0]).toBe(buildScanPrompt());
    expect(ff.prompts[0]).toContain("GARMENT DETECTION");
    expect(res.map((r) => r.label)).toEqual(["tee", "jeans"]);
    expect(res[1].rect.x + res[1].rect.w).toBe(1000);
    expect(res[1].rect.y + res[1].rect.h).toBe(2000);
  });
});

describe("board image export", () => {
  it("columns grow with the number of pieces", () => {
    expect([1, 2, 3, 4, 5, 6, 9].map(boardColumns)).toEqual([1, 2, 2, 2, 3, 3, 3]);
  });
  it("tiles fit inside the canvas, never overlap, and the last row is centred", () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 9]) {
      const L = boardLayout(n);
      expect(L.tiles).toHaveLength(n);
      for (const t of L.tiles) {
        expect(t.x).toBeGreaterThanOrEqual(0);
        expect(t.x + t.w).toBeLessThanOrEqual(L.width);
        expect(t.y).toBeGreaterThanOrEqual(L.headerH);
        expect(t.y + t.h + L.captionH).toBeLessThanOrEqual(L.height);
      }
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const a = L.tiles[i], b = L.tiles[j];
          const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h + L.captionH && b.y < a.y + a.h + L.captionH;
          expect(overlap).toBe(false);
        }
    }
    const five = boardLayout(5).tiles; // 3 + 2: second row centred
    const rowLeft = five[3].x, rowRight = five[4].x + five[4].w;
    expect(Math.abs(rowLeft - (1080 - rowRight))).toBeLessThanOrEqual(1);
  });
  it("orders pieces like the look card, skips deleted ones, and names files safely", () => {
    const top = item("top", "Tee"), shoes = item("shoes", "Boots"), coat = item("outerwear", "Coat");
    const o = { name: "Quiet Evening!  (v2)", items: [shoes, top, coat, { id: "gone" }].map((i) => ({ itemId: i.id, role: (i as WardrobeItem).category ?? "top" })) } as Outfit;
    const names = boardItems(o, new Map([top, shoes, coat].map((i) => [i.id, i]))).map((i) => i.name);
    expect(names).toEqual(["Coat", "Tee", "Boots"]);
    expect(boardFileName(o)).toBe("stylemuse-quiet-evening-v2.png");
    expect(boardFileName({ name: "???" } as Outfit)).toBe("stylemuse-look.png");
  });
});

describe("usage insights", () => {
  const top = item("top", "Tee", { colours: ["white"] });
  const top2 = item("top", "Knit", { colours: ["Cream"] });
  const bottom = item("bottom", "Jeans", { colours: ["navy"] });
  const dress = item("dress", "Dress", { colours: ["navy"] });
  const shoes = item("shoes", "Boots", { colours: ["brown"] });
  const unused = item("accessory", "Scarf");
  const items = [top, top2, bottom, dress, shoes, unused];
  const w = (date: string, ids: string[], n = 0) => ({ id: date + ids.join(), date, itemIds: ids, createdAt: n }) as WearLog;
  const wears = [
    w("2026-12-01", [top.id, bottom.id, shoes.id]),
    w("2026-12-04", [top.id, bottom.id, shoes.id]), // repeat of the first look
    w("2026-12-06", [top2.id, bottom.id, shoes.id]),
    w("2026-12-08", [dress.id, shoes.id]),
    w("2026-12-09", [top.id]), // single-piece log: not a combination
    w("2026-09-01", [top2.id]),
  ];
  const outfits = [
    { aesthetic: "Minimalist chic", saved: true, feedback: null },
    { aesthetic: "minimalist chic", saved: false, feedback: "like" },
    { aesthetic: "Edgy", saved: true, feedback: "dislike" },
    { aesthetic: "Boho", saved: false, feedback: null },
  ] as Outfit[];
  const r = computeInsights(items, wears, outfits, "2026-12-10");
  it("counts days and pieces worn in recent windows", () => {
    expect(r.wearDays).toBe(6);
    expect(r.worn30).toBe(5); // all but the scarf; top2 was also worn in Dec
    expect(r.worn90).toBe(5);
    expect(r.neverWorn.map((i) => i.name)).toEqual(["Scarf"]);
  });
  it("ranks most worn", () => {
    expect(r.mostWorn[0].item.name).toBe("Boots");
    expect(r.mostWorn[0].count).toBe(4);
  });
  it("a look is a dress, or a top + a bottom; repeats are counted against earlier looks", () => {
    expect(r.lookCount).toBe(4);
    expect(r.repeatRate).toBeCloseTo(0.25);
    expect(r.combos).toHaveLength(1);
    expect(r.combos[0]).toMatchObject({ count: 2, last: "2026-12-04" });
    expect(r.combos[0].ids.sort()).toEqual([top.id, bottom.id].sort());
  });
  it("repeat rate stays unknown until there are two looks", () => {
    expect(computeInsights(items, [wears[0]], [], "2026-12-10").repeatRate).toBeNull();
  });
  it("splits wears by category and weights colours by wears", () => {
    expect(r.byCategory.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1);
    expect(r.byCategory[0].category).toBe("top");
    expect(r.colours[0]).toEqual(["brown", 4]); // boots; ties broken alphabetically (navy is also 4)
    expect(r.colours.map(([c]) => c)).toEqual(expect.arrayContaining(["white", "cream"])); // "Cream" merged case-insensitively
  });
  it("aesthetics come from saved or liked looks, merged case-insensitively, dislikes excluded", () => {
    expect(r.aesthetics).toEqual([["minimalist chic", 2]]);
  });
});

describe("magazineLayout", () => {
  const inside = (r: { x: number; y: number; w: number; h: number }) => r.x >= 0 && r.y >= 0 && r.x + r.w <= 1 + 1e-9 && r.y + r.h <= 1 + 1e-9;
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;
  it("keeps every piece on the board without overlaps for common looks", () => {
    for (const roles of [
      ["top"], ["top", "bottom", "shoes"], ["dress", "shoes", "bag"], ["outerwear", "top", "bottom", "shoes", "bag", "jewellery", "belt"],
      ["shoes", "bag", "belt", "scarf", "jewellery"], ["top", "bottom", "outerwear", "dress"],
    ]) {
      const { rects } = magazineLayout(roles);
      expect(rects).toHaveLength(roles.length);
      rects.forEach((r) => expect(inside(r) && r.w > 0 && r.h > 0).toBe(true));
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlap(rects[i], rects[j])).toBe(false);
    }
  });
  it("makes the dress, else the coat, else the top the large hero, with the rest smaller on the right", () => {
    const pick = (roles: string[]) => magazineLayout(roles).hero;
    expect(pick(["top", "dress", "shoes"])).toBe(1);
    expect(pick(["outerwear", "top", "bottom"])).toBe(0);
    expect(pick(["bottom", "top", "shoes"])).toBe(1);
    const { rects, hero } = magazineLayout(["top", "bottom", "shoes"]);
    const small = rects.filter((_, i) => i !== hero);
    small.forEach((r) => {
      expect(r.x).toBeGreaterThan(rects[hero].x + rects[hero].w - 1e-9);
      expect(r.w * r.h).toBeLessThan(rects[hero].w * rects[hero].h);
    });
  });
  it("shows a single piece large and centred", () => {
    const { rects } = magazineLayout(["top"]);
    expect(rects[0].w).toBeGreaterThan(0.7);
  });
});

describe("studio helpers", () => {
  const sw = item("top", "Cream sweater");
  const sk = item("bottom", "Black skirt");
  const bt = item("shoes", "Boots");
  const jn = item("bottom", "Jeans");
  const map = new Map([sw, sk, bt, jn].map((i) => [i.id, i]));
  const seenLook = outfitOf("Seen", [[sw.id, "top"], [sk.id, "bottom"], [bt.id, "shoes"]], { createdAt: 5 });
  const other = outfitOf("No sweater", [[jn.id, "bottom"], [bt.id, "shoes"]], { createdAt: 9 });
  it("seenWithItem lists only looks containing the piece, deduplicated", () => {
    const dup = outfitOf("Dup", [[sw.id, "top"], [sk.id, "bottom"], [bt.id, "shoes"]], { createdAt: 7 });
    expect(seenWithItem([seenLook, other, dup], sw.id, map)).toEqual(["Cream sweater + Black skirt + Boots"]);
  });
  it("repeatsSeen ignores the order of pieces", () => {
    const shuffled = outfitOf("Shuffled", [[bt.id, "shoes"], [sw.id, "top"], [sk.id, "bottom"]]);
    const fresh = outfitOf("Fresh", [[sw.id, "top"], [jn.id, "bottom"], [bt.id, "shoes"]]);
    const seen = seenWithItem([seenLook], sw.id, map);
    expect(repeatsSeen(shuffled, map, seen)).toBe(true);
    expect(repeatsSeen(fresh, map, seen)).toBe(false);
  });
  it("studioRequest pins the piece, asks for different looks and includes the mood", () => {
    const r = studioRequest(sw, "dinner", 4);
    expect(r).toMatch(/4 clearly different ways to wear my Cream sweater/);
    expect(r).toMatch(/Mood or occasion to aim for: dinner/);
    expect(studioRequest(sw, "  ", 3)).not.toMatch(/Mood or occasion/);
  });
});

describe("layering", () => {
  const dress = (name: string, fit = "", sil = "") => item("dress", name, { fit, silhouette: sil });
  const top = (name: string, fit = "") => item("top", name, { fit });
  it("fitConfig: reads fit words", () => {
    expect(fitClass(top("a", "fitted"))).toBe("fitted");
    expect(fitClass(top("a", "slim"))).toBe("fitted");
    expect(fitClass(top("a", "oversized"))).toBe("loose");
    expect(fitClass(top("a", ""))).toBe("unknown");
    expect(fitClass(top("a", "regular"))).toBe("unknown");
  });
  it("rejects a fitted top with a fitted dress, with a readable message", () => {
    const p = layeringProblem(top("Black long sleeve", "fitted"), dress("Black dress", "bodycon"));
    expect(p).toMatch(/fitted top and cannot be worn with "Black dress"/);
  });
  it("allows a fitted top under sleeveless/pinafore/loose dresses and any loose or unknown top", () => {
    expect(layeringProblem(top("Tee", "fitted"), dress("Denim pinafore dress"))).toBeNull();
    expect(layeringProblem(top("Tee", "fitted"), dress("Slip dress"))).toBeNull();
    expect(layeringProblem(top("Tee", "slim"), dress("Smock dress", "relaxed"))).toBeNull();
    expect(layeringProblem(top("Shirt", "oversized"), dress("Bodycon dress", "bodycon"))).toBeNull();
    expect(layeringProblem(top("Mystery", ""), dress("Bodycon dress", "fitted"))).toBeNull();
  });
  it("checkOutfit sends the layering problem back to the model", () => {
    const d = dress("Black bodycon dress", "bodycon");
    const t = top("Black fitted long sleeve", "fitted");
    const sh = item("shoes", "Boots");
    const all = [d, t, sh];
    const raw = { name: "x", aesthetic: "", occasion: "", items: [d, t, sh].map((i) => ({ item_id: i.id, role: "x" })), why_it_works: "", styling_instructions: [], accessory_note: "", optional_additions: [] };
    const r = checkOutfit(raw as never, new Map(all.map((i) => [i.id, i])), {});
    expect(r.problems.join(" ")).toMatch(/fitted top/);
  });
  it("prompt carries the layering rule", () => {
    expect(buildPrompt({ request: "", presets: [], occasion: "", weather: "", preferences: "", count: 1 }, [dress("D"), top("T"), item("shoes", "S")])).toMatch(/LAYERING: a top may only go with a dress as a layer/);
  });
});

describe("rotation helpers", () => {
  const day = 86_400_000;
  const mk = (cat: Category, name: string, ageDays: number) => item(cat, name, { createdAt: Date.now() - ageDays * day });
  const old = mk("top", "Old top", 90);
  const older = mk("dress", "Older dress", 120);
  const fresh = mk("top", "New top", 3);
  const bag = mk("accessory", "Old bag", 200);
  const worn = mk("bottom", "Worn jeans", 100);
  const wl = [{ id: "w1", date: localDate(), itemIds: [worn.id], createdAt: Date.now() }] as never;
  it("lists idle tops/bottoms/dresses/outerwear/shoes, longest first, without accessories", () => {
    const r = neglectedPieces([old, older, fresh, bag, worn], wl);
    expect(r.map((x) => x.item.name)).toEqual(["Older dress", "Old top"]);
    expect(r[0].neverWorn).toBe(true);
    expect(r[0].days).toBeGreaterThanOrEqual(119);
  });
  it("rotationRequest pins the piece and says how long it has waited", () => {
    const r = neglectedPieces([old], []);
    expect(rotationRequest(r[0])).toMatch(/ONE complete, wearable look around my Old top, which has never been worn/);
  });
});

describe("month calendar helpers", () => {
  const top1 = item("top", "Cream sweater");
  const top2 = item("top", "White tee");
  const jeans = item("bottom", "Jeans");
  const skirt = item("bottom", "Skirt");
  const boots = item("shoes", "Boots");
  const byId2 = new Map([top1, top2, jeans, skirt, boots].map((i) => [i.id, i]));
  const look = (name: string, ids: string[]) => outfitOf(name, ids.map((id) => [id, "x"] as [string, string]));
  const A = look("A", [top1.id, jeans.id, boots.id]);
  const B = look("B", [top2.id, skirt.id, boots.id]);
  const C = look("C", [top1.id, skirt.id, boots.id]);
  const oById = new Map([A, B, C].map((o) => [o.id, o]));
  const wear = (date: string, ids: string[], outfitId?: string) => ({ id: date + ids.join(), date, itemIds: ids, outfitId, createdAt: 0 }) as never;
  it("monthGrid covers the month in whole Sunday-first weeks", () => {
    const g = monthGrid(2026, 11); // December 2026 starts on a Tuesday
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g[0][0].date).toBe("2026-11-29");
    expect(g[0][2]).toEqual({ date: "2026-12-01", inMonth: true });
    expect(g.flat().filter((c) => c.inMonth)).toHaveLength(31);
  });
  it("matches wears and plans to their days", () => {
    const e = dayEntries([{ date: "2026-12-20", outfitId: A.id }], [wear("2026-12-10", [top1.id, jeans.id], A.id)], oById);
    expect(e.get("2026-12-10")!.worn[0].outfit?.name).toBe("A");
    expect(e.get("2026-12-20")!.planned!.outfit.name).toBe("A");
  });
  it("flags the same combination within 21 days, on both days, but not beyond", () => {
    const e = dayEntries([{ date: "2026-12-20", outfitId: A.id }], [wear("2026-12-10", [top1.id, jeans.id, boots.id], A.id), wear("2026-11-01", [top1.id, jeans.id])], oById);
    const w = repeatWarnings(e, byId2);
    expect(w.get("2026-12-20")![0]).toMatchObject({ kind: "repeat", otherDate: "2026-12-10" });
    expect(w.get("2026-12-10")![0]).toMatchObject({ kind: "repeat", otherDate: "2026-12-20" });
    expect(w.has("2026-11-01")).toBe(false);
  });
  it("flags one shared piece only when the days are close", () => {
    const near = repeatWarnings(dayEntries([{ date: "2026-12-20", outfitId: A.id }, { date: "2026-12-21", outfitId: C.id }], [], oById), byId2);
    expect(near.get("2026-12-21")![0]).toMatchObject({ kind: "close", itemIds: [top1.id] });
    const far = repeatWarnings(dayEntries([{ date: "2026-12-20", outfitId: A.id }, { date: "2026-12-25", outfitId: C.id }], [], oById), byId2);
    expect(far.size).toBe(0);
  });
  it("a look that was planned and worn the same day does not warn against itself", () => {
    const e = dayEntries([{ date: "2026-12-20", outfitId: A.id }], [wear("2026-12-20", [top1.id, jeans.id, boots.id], A.id)], oById);
    expect(repeatWarnings(e, byId2).size).toBe(0);
  });
  it("nearbyCombos lists combinations around the target days, excluding the days themselves", () => {
    const e = dayEntries([{ date: "2026-12-20", outfitId: A.id }, { date: "2026-12-22", outfitId: B.id }], [], oById);
    expect(nearbyCombos(e, ["2026-12-22"], byId2)).toEqual(["Cream sweater + Jeans"]);
  });
  it("bulkRequest names every day and demands distinct core pieces", () => {
    expect(bulkRequest(["2026-12-20"], ["Sun"], "")).toMatch(/dress for them/);
    const r = bulkRequest(["2026-12-20", "2026-12-21"], ["Sun", "Mon"], "work");
    expect(r).toMatch(/2 different days.*Sun; Mon/);
    expect(r).toMatch(/No two looks may share a top, bottom or dress/);
    expect(r).toMatch(/Occasion for all of them: work/);
  });
});

describe("pseudoOutfit", () => {
  const t = item("top", "Tee");
  const bag = item("accessory", "Tan bag", { subcategory: "bag" });
  const m = new Map([t, bag].map((i) => [i.id, i]));
  it("builds roles from categories, uses accessory subcategory, dedupes and skips unknown ids", () => {
    const p = pseudoOutfit([t.id, bag.id, t.id, "gone"], m);
    expect(p.items).toEqual([{ itemId: t.id, role: "top" }, { itemId: bag.id, role: "bag" }]);
  });
});

describe("tag management", () => {
  const a = item("top", "A", { styleTags: ["classic", "casual"], tags: ["office"], brand: "Arket", subcategory: "blouse" });
  const b = item("top", "B", { styleTags: ["classic"], tags: ["Office", "wedding"], brand: "arket", subcategory: "shirt" });
  const c = item("bottom", "C", { styleTags: ["edgy"], brand: "Zara" });
  const all = [a, b, c];
  it("lists tags with counts, merging case variants", () => {
    expect(listTags(all, "style")).toEqual([{ tag: "classic", count: 2 }, { tag: "casual", count: 1 }, { tag: "edgy", count: 1 }]);
    expect(listTags(all, "brand")[0]).toEqual({ tag: "Arket", count: 2 });
    expect(listTags(all, "own").find((t) => t.tag.toLowerCase() === "office")?.count).toBe(2);
  });
  it("renames on every piece that has it and leaves the others", () => {
    const ch = retag(all, "style", "classic", "Timeless");
    expect(ch.map((x) => x.id).sort()).toEqual([a.id, b.id].sort());
    expect(ch.find((x) => x.id === a.id)!.patch).toEqual({ styleTags: ["timeless", "casual"] });
  });
  it("merges into an existing tag without duplicates", () => {
    const x = item("top", "X", { styleTags: ["classic", "timeless"] });
    expect(retag([x], "style", "classic", "timeless")[0].patch).toEqual({ styleTags: ["timeless"] });
  });
  it("deletes when the new name is empty; brand keeps case; subcategory is single-valued", () => {
    expect(retag(all, "style", "edgy", "")[0].patch).toEqual({ styleTags: [] });
    expect(retag(all, "brand", "arket", "ARKET Home").map((x) => x.patch)).toEqual([{ brand: "ARKET Home" }, { brand: "ARKET Home" }]);
    expect(retag(all, "subcategory", "blouse", "top")[0].patch).toEqual({ subcategory: "top" });
  });
  it("planLabel adds weather and calendar only when present", () => {
    expect(planLabel("Mon", "58F rain", ["10:00 Standup"])).toBe("Mon (weather: 58F rain; calendar: 10:00 Standup)");
    expect(planLabel("Mon")).toBe("Mon");
  });
});
