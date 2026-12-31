import { describe, expect, it } from "vitest";
import { chunks, emptyDays, filledDays, rackLooks, tilePieces, wearStreak } from "./monthview";
import type { DayEntry } from "./monthcal";
import type { Outfit, WardrobeItem } from "../types";

const item = (id: string, category: string) => ({ id, category, name: id }) as unknown as WardrobeItem;
const look = (id: string, ids: string[], saved = false) => ({ id, saved, items: ids.map((itemId) => ({ itemId, role: "" })) }) as unknown as Outfit;
const byId = new Map([item("coat", "outerwear"), item("tee", "top"), item("jeans", "bottom"), item("boots", "shoes"), item("bag", "accessory")].map((i) => [i.id, i]));
const worn = (date: string, itemIds: string[]): DayEntry => ({ date, worn: [{ log: { id: date, date, itemIds, createdAt: 0 }, itemIds }] });

describe("month view numbers", () => {
  it("counts a streak through month ends, forgiving an unlogged today", () => {
    expect(wearStreak(["2026-11-30", "2026-12-01", "2026-12-02"], "2026-12-02")).toBe(3);
    expect(wearStreak(["2026-12-01", "2026-12-02"], "2026-12-03")).toBe(2);
    expect(wearStreak(["2026-12-01"], "2026-12-03")).toBe(0);
  });
  it("fills only empty days from today on", () => {
    const days = ["2026-12-29", "2026-12-30", "2026-12-31"];
    const entries = new Map([["2026-12-30", worn("2026-12-30", ["tee"])]]);
    expect(emptyDays(days, entries, "2026-12-30")).toEqual(["2026-12-31"]);
    expect(filledDays(days, entries)).toBe(1);
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
  it("shows the big pieces and the shoes on a tile", () => {
    expect(tilePieces(worn("d", ["bag", "boots", "jeans", "tee", "coat"]), byId).map((i) => i.id)).toEqual(["coat", "tee", "boots"]);
    expect(tilePieces(worn("d", ["bag", "tee"]), byId).map((i) => i.id)).toEqual(["tee", "bag"]);
    expect(tilePieces(undefined, byId)).toEqual([]);
  });
  it("puts saved looks first and leaves out looks with no pieces left", () => {
    expect(rackLooks([look("a", ["tee"]), look("b", ["gone"], true), look("c", ["jeans"], true)], byId).map((o) => o.id)).toEqual(["c", "a"]);
  });
});
