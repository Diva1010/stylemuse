import { beforeEach, describe, expect, it, vi } from "vitest";
import { cachedPhoto, photoFor, PexelsError, searchPhoto } from "./pexels";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() });

const body = { photos: [{ url: "https://www.pexels.com/photo/1/", photographer: "Ann Lee", photographer_url: "https://www.pexels.com/@ann", src: { portrait: "https://images.pexels.com/p.jpg", medium: "https://images.pexels.com/m.jpg" } }] };
const reply = (status: number, json: unknown = body) => vi.fn(async () => new Response(JSON.stringify(json), { status })) as unknown as typeof fetch;

beforeEach(() => localStorage.clear());

describe("pexels photos", () => {
  it("searches with the key and returns the photo and its credit", async () => {
    const f = reply(200);
    const p = await searchPhoto(" KEY ", "leopard coat", f);
    expect(p).toMatchObject({ url: "https://images.pexels.com/p.jpg", thumb: "https://images.pexels.com/m.jpg", photographer: "Ann Lee", pageUrl: "https://www.pexels.com/photo/1/" });
    const call = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(call[0])).toContain("query=leopard%20coat");
    expect((call[1] as RequestInit).headers).toEqual({ Authorization: "KEY" });
  });
  it("says so for a bad key or a rate limit, and finds nothing gracefully", async () => {
    await expect(searchPhoto("k", "x", reply(401, {}))).rejects.toMatchObject({ status: 401 });
    await expect(searchPhoto("k", "x", reply(429, {}))).rejects.toBeInstanceOf(PexelsError);
    expect(await searchPhoto("k", "x", reply(200, { photos: [] }))).toBeNull();
  });
  it("remembers a photo, and a miss, so the same search is made once", async () => {
    const f = reply(200);
    await photoFor("k", "Maxi  Skirt", f);
    await photoFor("k", "maxi skirt", f);
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1);
    expect(cachedPhoto("MAXI SKIRT")?.photographer).toBe("Ann Lee");
    const none = reply(200, { photos: [] });
    await photoFor("k", "nothing", none);
    expect(cachedPhoto("nothing")).toBeNull();
    expect(cachedPhoto("never asked")).toBeUndefined();
  });
  it("does not remember an error", async () => {
    await expect(photoFor("k", "boots", reply(429, {}))).rejects.toThrow();
    expect(cachedPhoto("boots")).toBeUndefined();
  });
});
