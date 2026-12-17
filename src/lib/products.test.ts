import { beforeEach, describe, expect, it, vi } from "vitest";
import { cachedProduct, pickProduct, pieceQuery, productFor, searchProduct, ShoppingError, SERPER_URL } from "./products";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() });

const body = { shopping: [{ title: "Leopard coat", source: "Nordstrom", link: "https://shop/x", imageUrl: "http://insecure/a.jpg" }, { title: "Leopard Faux Fur Coat", source: "Zara", link: "https://shop/y", imageUrl: "https://encrypted-tbn0.gstatic.com/a.jpg" }] };
const reply = (status: number, json: unknown = body) => vi.fn(async () => new Response(JSON.stringify(json), { status })) as unknown as typeof fetch;
const calls = (f: typeof fetch) => (f as unknown as ReturnType<typeof vi.fn>).mock.calls;

beforeEach(() => localStorage.clear());

describe("shopping product photos", () => {
  it("posts the query with the key and returns the first https product image", async () => {
    const f = reply(200);
    const p = await searchProduct(" KEY ", "leopard coat", undefined, f);
    expect(p).toEqual({ image: "https://encrypted-tbn0.gstatic.com/a.jpg", title: "Leopard Faux Fur Coat", source: "Zara", link: "https://shop/y" });
    const [url, init] = calls(f)[0] as [string, RequestInit];
    expect(url).toBe(SERPER_URL);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "X-API-KEY": "KEY" });
    expect(JSON.parse(String(init.body)).q).toBe("leopard coat");
  });
  it("uses a relay address when given", async () => {
    const f = reply(200);
    await searchProduct("k", "x", "https://relay.example/s", f);
    expect(calls(f)[0][0]).toBe("https://relay.example/s");
  });
  it("explains a bad key, used-up searches, a browser block, and finds nothing gracefully", async () => {
    await expect(searchProduct("k", "x", undefined, reply(403, {}))).rejects.toMatchObject({ status: 403 });
    await expect(searchProduct("k", "x", undefined, reply(400, {}))).rejects.toThrow(/used up/);
    const blocked = vi.fn(async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch;
    await expect(searchProduct("k", "x", undefined, blocked)).rejects.toMatchObject({ status: 0 });
    await expect(searchProduct("k", "x", undefined, blocked)).rejects.toBeInstanceOf(ShoppingError);
    expect(await searchProduct("k", "x", undefined, reply(200, { shopping: [] }))).toBeNull();
  });
  it("remembers a product and a miss so each piece is searched once; errors are not remembered", async () => {
    const f = reply(200);
    await productFor("k", "Leopard  Coat", undefined, f);
    await productFor("k", "leopard coat", undefined, f);
    expect(calls(f).length).toBe(1);
    expect(cachedProduct("LEOPARD COAT")?.source).toBe("Zara");
    await productFor("k", "nothing", undefined, reply(200, { shopping: [] }));
    expect(cachedProduct("nothing")).toBeNull();
    expect(cachedProduct("never asked")).toBeUndefined();
    await expect(productFor("k", "boots", undefined, reply(429, {}))).rejects.toThrow();
    expect(cachedProduct("boots")).toBeUndefined();
  });
});

describe("choosing the right product", () => {
  const r = (title: string, n = 1) => ({ title, source: "S", link: "https://l", imageUrl: `https://img/${n}.jpg` });
  it("skips results that are the wrong kind of garment", () => {
    const got = pickProduct([r("Wide Leg Trousers", 1), r("Leopard Print Faux Fur Coat", 2)], "leopard coat", "coat");
    expect(got?.image).toBe("https://img/2.jpg");
  });
  it("prefers the result matching most of the words", () => {
    const got = pickProduct([r("Black Coat", 1), r("Leopard Print Coat", 2)], "leopard print coat", "coat");
    expect(got?.image).toBe("https://img/2.jpg");
  });
  it("finds nothing rather than a wrong garment", () => {
    expect(pickProduct([r("Wide Leg Trousers")], "leopard coat", "coat")).toBeNull();
  });
  it("with no garment given, takes the best word match", () => {
    expect(pickProduct([r("Black Coat", 1), r("Leopard Coat", 2)], "leopard coat")?.image).toBe("https://img/2.jpg");
  });
  it("words a query the way a shop does", () => {
    expect(pieceQuery("White tee")).toBe("white t-shirt".replace("white", "White"));
    expect(pieceQuery("Plain knit")).toBe("Plain knit sweater");
    expect(pieceQuery("Plum or pink accent", "plum scarf")).toBe("plum scarf");
  });
});

import { audienceWord, lensWord } from "./products";
describe("audience word for shopping searches", () => {
  it("uses the trend's own single audience, else a single-gender lens, else nothing", () => {
    expect(audienceWord(["men"], "women")).toBe("men's");
    expect(audienceWord(["women"], "all")).toBe("women's");
    expect(audienceWord(["women", "men"], "men")).toBe("men's");
    expect(audienceWord(undefined, "all")).toBe("");
    expect(audienceWord(["women", "men"], "neutral")).toBe("");
    expect(lensWord("women")).toBe("women's");
    expect(lensWord("neutral")).toBe("");
  });
});
