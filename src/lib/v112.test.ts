import { describe, expect, it } from "vitest";
import { generateGrounded, groundingSources, parseTagged } from "./grounded";
import { buildTrendPrompt, fetchTrends, parseTrends } from "./trends";
import { buildShopPrompt, fetchOptions, normaliseTier, parseOptions } from "./shopping";

const cfg = { apiKey: "k", model: "m", requestIntervalMs: 0 };
const reply = (text: string, chunks?: unknown[]) =>
  (async (_u: unknown, init?: RequestInit) => {
    (reply as unknown as { last: unknown }).last = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, groundingMetadata: chunks ? { groundingChunks: chunks } : undefined }] }));
  }) as unknown as typeof fetch;
const lastBody = () => (reply as unknown as { last: Record<string, unknown> }).last;

describe("grounding helpers", () => {
  it("collects unique http(s) sources and ignores junk", () => {
    const j = { candidates: [{ groundingMetadata: { groundingChunks: [{ web: { uri: "https://a.com/x", title: "A" } }, { web: { uri: "https://a.com/x", title: "dup" } }, { web: { uri: "javascript:alert(1)", title: "bad" } }, { web: { uri: "https://b.com/y" } }, {}, null] } }] };
    expect(groundingSources(j)).toEqual([{ url: "https://a.com/x", title: "A" }, { url: "https://b.com/y", title: "b.com" }]);
    expect(groundingSources({})).toEqual([]);
    expect(groundingSources(null)).toEqual([]);
  });
  it("caps sources", () => {
    const chunks = Array.from({ length: 12 }, (_, i) => ({ web: { uri: `https://s${i}.com`, title: `S${i}` } }));
    expect(groundingSources({ candidates: [{ groundingMetadata: { groundingChunks: chunks } }] }, 4)).toHaveLength(4);
  });
  it("parses tagged lines through bullets and bold", () => {
    expect(parseTagged("intro\n- **TREND:** a | b | c\nTREND: d|e\nother: x", "TREND")).toEqual([["a", "b", "c"], ["d", "e"]]);
  });
  it("sends the search tool, no JSON mode, and returns text plus sources", async () => {
    const r = await generateGrounded(cfg, "hi", reply("hello", [{ web: { uri: "https://a.com", title: "A" } }]));
    expect(r).toEqual({ text: "hello", sources: [{ url: "https://a.com", title: "A" }] });
    expect(lastBody().tools).toEqual([{ google_search: {} }]);
    expect((lastBody().generationConfig as Record<string, unknown>).responseMimeType).toBeUndefined();
  });
});

describe("trends", () => {
  it("parses up to five, trims, skips malformed", () => {
    const text = Array.from({ length: 7 }, (_, i) => `TREND: T${i} | what ${i} | wear ${i} | look ${i}`).join("\n") + "\nTREND: | nothing |";
    const t = parseTrends(text);
    expect(t).toHaveLength(5);
    expect(t[0]).toEqual({ name: "T0", what: "what 0", howToWear: "wear 0", lookFor: "look 0" });
    expect(parseTrends("TREND: only name")).toEqual([]);
  });
  it("prompt carries date, place, taste and the no-invention rule", () => {
    const p = buildTrendPrompt({ monthYear: "December 2026", place: "San Jose", aesthetics: ["Minimalist"] });
    expect(p).toContain("December 2026");
    expect(p).toContain("San Jose");
    expect(p).toContain("Minimalist");
    expect(p).toContain("Do not invent");
  });
  it("fetchTrends returns sources and errors when nothing is readable", async () => {
    const r = await fetchTrends(cfg, { monthYear: "December 2026", place: "", aesthetics: [] }, reply("TREND: Wide leg | trousers | with tees | wide-leg pants", [{ web: { uri: "https://v.com", title: "Vogue" } }]));
    expect(r.trends[0].name).toBe("Wide leg");
    expect(r.sources[0].title).toBe("Vogue");
    await expect(fetchTrends(cfg, { monthYear: "x", place: "", aesthetics: [] }, reply("Sorry, no."))).rejects.toThrow(/no clear trends/);
  });
  it("explains search-tool failures", async () => {
    const f = (async () => new Response(JSON.stringify({ error: { message: "Search as a tool is not supported" } }), { status: 400 })) as unknown as typeof fetch;
    await expect(fetchTrends(cfg, { monthYear: "x", place: "", aesthetics: [] }, f)).rejects.toThrow(/different model/);
  });
});

describe("shopping options", () => {
  it("normalises tiers", () => {
    expect(normaliseTier("Budget")).toBe("budget");
    expect(normaliseTier("mid-range")).toBe("mid");
    expect(normaliseTier("Premium / invest")).toBe("premium");
    expect(normaliseTier("weird")).toBeNull();
  });
  it("parses, caps at two per tier and five total, orders by tier, defaults the price", () => {
    const text = [
      "OPTION: premium | Silk shirt | Shop A | $240 | soft",
      "OPTION: budget | Tee 1 | Shop B | $15 | basic",
      "OPTION: budget | Tee 2 | Shop B | $18 | basic",
      "OPTION: budget | Tee 3 | Shop B | $19 | third is dropped",
      "OPTION: mid | Shirt | Shop C",
      "OPTION: nonsense | x | y | z | w",
      "OPTION: mid | Shirt 2 | Shop D | $60 | ok",
      "OPTION: mid | Shirt 3 | Shop E | $70 | dropped",
    ].join("\n");
    const o = parseOptions(text);
    expect(o.map((x) => x.name)).toEqual(["Tee 1", "Tee 2", "Shirt", "Shirt 2", "Silk shirt"]);
    expect(o.find((x) => x.name === "Shirt")!.price).toBe("price not shown");
  });
  it("prompt forbids invention and includes the budget", () => {
    const p = buildShopPrompt({ name: "White shirt", why: "pairs with everything", query: "white shirt" }, { budget: "under $80", preferences: "" });
    expect(p).toContain("under $80");
    expect(p).toContain("Do not invent");
  });
  it("fetchOptions errors when nothing is found", async () => {
    await expect(fetchOptions(cfg, { name: "x", why: "y", query: "z" }, { budget: "", preferences: "" }, reply(""))).rejects.toThrow();
    await expect(fetchOptions(cfg, { name: "x", why: "y", query: "z" }, { budget: "", preferences: "" }, reply("no results"))).rejects.toThrow(/no specific products/);
  });
});

import { normaliseBox } from "./scan";
import { parsePhotoMatches } from "./photolog";
describe("unmatched piece boxes", () => {
  it("normalises, clamps, swaps and rejects", () => {
    expect(normaliseBox([100, 200, 600, 700])).toEqual([100, 200, 600, 700]);
    expect(normaliseBox([600, 700, 100, 200])).toEqual([100, 200, 600, 700]);
    expect(normaliseBox([-50, -5, 1200, 2000])).toEqual([0, 0, 1000, 1000]);
    expect(normaliseBox(["100", "100", "500", "500"])).toEqual([100, 100, 500, 500]);
    expect(normaliseBox([0, 0, 5, 5])).toBeNull();
    expect(normaliseBox([1, 2, 3])).toBeNull();
    expect(normaliseBox("nope")).toBeNull();
    expect(normaliseBox([1, 2, NaN, 4])).toBeNull();
  });
  it("keeps a box on unmatched pieces only when it is usable", () => {
    const r = parsePhotoMatches(
      { matches: [], not_in_wardrobe: [{ description: "cardigan", category: "outerwear", box_2d: [10, 10, 500, 500] }, { description: "hat", category: "accessory", box_2d: [0, 0, 1, 1] }, { description: "scarf", category: "accessory" }] },
      new Map(),
    );
    expect(r.unmatched.map((u) => !!u.box)).toEqual([true, false, false]);
    expect(r.unmatched[0].box).toEqual([10, 10, 500, 500]);
  });
});
