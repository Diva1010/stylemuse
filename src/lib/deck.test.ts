import { beforeEach, describe, expect, it, vi } from "vitest";
import { accessoryChoices, addChoices, deckKey, flatLay, isComplete, mainPiece, readDeck, resetDeckStore, runFor, styleRequest, writeDeck, DECK_STORE } from "./deck";
import type { Outfit, WardrobeItem } from "../types";

const item = (id: string, category: string, name = id, more: Partial<WardrobeItem> = {}): WardrobeItem => ({ id, category, name, subcategory: "", material: "", seasonTags: [], favourite: false, ...more }) as WardrobeItem;
const look = (ids: string[]): Outfit => ({ id: "l", items: ids.map((itemId) => ({ itemId, role: "x" })) }) as Outfit;
const cold = { hi: 45, lo: 38, rain: 80, wind: 5, text: "" };

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
beforeEach(() => {
  store.clear();
  resetDeckStore();
});

describe("cache key", () => {
  it("is the local date, city and lens", () => expect(deckKey("2026-12-29", " Fremont, California ", "women")).toBe("2026-12-29|fremont, california|women"));
  it("changes with the day, the city and the lens", () => {
    const k = deckKey("2026-12-29", "Oakland", "all");
    expect(deckKey("2026-12-30", "Oakland", "all")).not.toBe(k);
    expect(deckKey("2026-12-29", "Lisbon", "all")).not.toBe(k);
    expect(deckKey("2026-12-29", "Oakland", "men")).not.toBe(k);
  });
});

describe("store", () => {
  const deck = { looks: [look(["a"])], at: 0 };
  it("keeps today's decks across a reload and drops older days", () => {
    writeDeck("2026-12-28|x|all", deck);
    writeDeck("2026-12-29|x|all", deck);
    writeDeck("2026-12-29|y|all", deck);
    resetDeckStore();
    expect(readDeck("2026-12-28|x|all")).toBeUndefined();
    expect(readDeck("2026-12-29|x|all")?.looks).toHaveLength(1);
    expect(readDeck("2026-12-29|y|all")).toBeDefined();
  });
  it("survives broken or blocked storage", () => {
    store.set(DECK_STORE, "not json");
    expect(readDeck("k")).toBeUndefined();
  });
  it("runs one job at a time per deck", async () => {
    let calls = 0;
    let finish!: () => void;
    const job = () => new Promise<void>((r) => ((calls++, (finish = r))));
    const a = runFor("k", job);
    expect(runFor("k", job)).toBe(a);
    finish();
    await a;
    expect(calls).toBe(1);
  });
});

describe("looks", () => {
  const items = [item("top", "top"), item("jeans", "bottom"), item("coat", "outerwear"), item("parka", "outerwear"), item("boots", "shoes"), item("tote", "accessory", "Tote bag"), item("clutch", "accessory", "Clutch"), item("scarf", "accessory", "Wool scarf"), item("ring", "accessory", "Ring", { favourite: true })];
  const byId = new Map(items.map((i) => [i.id, i]));
  it("a look with a deleted piece is incomplete", () => {
    expect(isComplete(look(["top", "jeans"]), byId)).toBe(true);
    expect(isComplete(look(["top", "gone"]), byId)).toBe(false);
  });
  it("pins the dress, else the outer layer, else the top", () => {
    const d = item("d", "dress");
    expect(mainPiece([item("c", "outerwear"), d])).toBe(d);
    expect(mainPiece([items[0], items[2]])).toBe(items[2]);
    expect(mainPiece([items[1], items[0]])).toBe(items[0]);
  });
  it("names the other pieces in the request", () => expect(styleRequest([items[0], items[1], items[4]], items[0])).toBe("Keep these pieces too: jeans, boots"));
  it("never offers a second coat or bag, and puts today's weather first", () => {
    const ids = addChoices(look(["top", "coat", "tote"]), items, cold).map((i) => i.id);
    expect(ids).toEqual(["scarf", "ring"]);
    expect(addChoices(look(["top"]), items, cold)[0].id).toBe("parka"); // cold and wet: the parka first
    expect(accessoryChoices(look(["top"]), items, null)[0].id).toBe("ring");
  });
  it("offers nothing when nothing suitable is owned", () => expect(addChoices(look(["top"]), [items[0], items[1]], cold)).toEqual([]));
});

describe("flat-lay", () => {
  const all = [item("o", "outerwear"), item("t", "top"), item("b", "bottom"), item("s", "shoes"), item("g", "accessory", "Bag"), item("h", "accessory", "Hat"), item("t2", "top")];
  for (const [name, pieces] of Object.entries({
    "with a coat": all,
    "without a coat": all.slice(1),
    "a dress": [item("d", "dress"), item("s", "shoes"), item("g", "accessory")],
    "a coat over a dress": [item("o", "outerwear"), item("d", "dress"), item("s", "shoes")],
  }))
    it(`places every piece inside the card ${name}`, () => {
      const slots = flatLay(pieces);
      expect(slots.map((s) => s.id).sort()).toEqual(pieces.map((p) => p.id).sort());
      for (const s of slots) {
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.x + s.w).toBeLessThanOrEqual(100);
        expect(s.y + s.h).toBeLessThanOrEqual(100);
      }
    });
  it("puts the coat on the left, the top above the bottom and shoes low", () => {
    const at = Object.fromEntries(flatLay(all).map((s) => [s.id, s]));
    expect(at.o.x).toBeLessThan(at.t.x);
    expect(at.t.y).toBeLessThan(at.b.y);
    expect(at.s.y).toBeGreaterThan(60);
  });
});
