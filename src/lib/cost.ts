import type { WardrobeItem } from "../types";
import type { WearStat } from "./wear";

export const money = (n: number) => `$${n >= 100 ? Math.round(n) : n.toFixed(2).replace(/\.00$/, "")}`;

/** null = can't say yet (no price, or never worn). */
export function costPerWear(price: number | undefined, wears: number): number | null {
  if (price === undefined || !Number.isFinite(price) || price < 0 || wears < 1) return null;
  return price / wears;
}

export function parsePrice(s: string): number | undefined {
  const n = Number(s.replace(/[$,\s]/g, ""));
  return s.trim() !== "" && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
}

export interface ValueSummary {
  pricedCount: number;
  totalSpent: number;
  neverWornSpend: number; // money tied up in priced pieces never worn
  best?: { item: WardrobeItem; cpw: number }; // lowest cost per wear among worn priced pieces
  worst?: { item: WardrobeItem; cpw: number };
}

export function valueSummary(items: WardrobeItem[], stats: Map<string, WearStat>): ValueSummary {
  const priced = items.filter((i) => i.price !== undefined && Number.isFinite(i.price));
  const rated = priced
    .map((item) => ({ item, cpw: costPerWear(item.price, stats.get(item.id)?.count ?? 0) }))
    .filter((r): r is { item: WardrobeItem; cpw: number } => r.cpw !== null)
    .sort((a, b) => a.cpw - b.cpw);
  return {
    pricedCount: priced.length,
    totalSpent: priced.reduce((s, i) => s + (i.price ?? 0), 0),
    neverWornSpend: priced.filter((i) => !stats.get(i.id)?.count).reduce((s, i) => s + (i.price ?? 0), 0),
    best: rated[0],
    worst: rated.length > 1 ? rated.at(-1) : undefined,
  };
}
