import { describe, expect, it, vi } from "vitest";
import { groundingHint, searchConfig } from "./grounded";
import { fetchTrends } from "./trends";

const base = { apiKey: "k", model: "main-model", requestIntervalMs: 0 };

describe("search model", () => {
  it("is the main model unless a search model is set", () => {
    expect(searchConfig(base).model).toBe("main-model");
    expect(searchConfig({ ...base, searchModel: "  " }).model).toBe("main-model");
    expect(searchConfig({ ...base, searchModel: " gemini-x " }).model).toBe("gemini-x");
  });
  it("keeps the key and interval", () => {
    expect(searchConfig({ ...base, requestIntervalMs: 99 })).toMatchObject({ apiKey: "k", requestIntervalMs: 99 });
  });
  it("live trends call the chosen model's endpoint with the search tool", async () => {
    const f = vi.fn(async (_u: RequestInfo | URL, _i?: RequestInit) =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "TREND: Wide leg | trousers | with tees | wide-leg trousers" }] }, groundingMetadata: { groundingChunks: [{ web: { uri: "https://a.com", title: "A" } }] } }] }), { status: 200 }),
    );
    const rep = await fetchTrends(searchConfig({ ...base, searchModel: "search-model" }), { monthYear: "December 2026", place: "", aesthetics: [] }, f as unknown as typeof fetch);
    expect(String(f.mock.calls[0][0])).toContain("/models/search-model:generateContent");
    expect(JSON.parse(String(f.mock.calls[0][1]?.body)).tools).toEqual([{ google_search: {} }]);
    expect(rep.trends).toHaveLength(1);
  });
  it("explains a 429 on search as its own quota", () => {
    const m = groundingHint("Gemini rate/daily quota hit (429). You exceeded your current quota");
    expect(m).toMatch(/own quota/);
    expect(m).toMatch(/other features are not affected/);
    expect(groundingHint("plain failure")).toBe("plain failure");
  });
});
