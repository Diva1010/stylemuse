// The numbers behind the Insights cards. Everything here is counted from the wardrobe and the wear log.
import { COLOUR_PAIRS } from "../data/colourpairs";
import type { Outfit, WardrobeItem, WearLog } from "../types";
import { PALETTE } from "./colour";
import { periodDays, SWATCH, wearsInWindow, type Period } from "./insightsview";
import { CORE_CATEGORIES, daysBetween, wearStats } from "./wear";
import { weatherChecks } from "./weathercheck";
import type { DayForecast } from "./weather";

/** The stretch just before the chosen one. For "month" it is last month up to the same day. */
export function previousWears(wears: WearLog[], today: string, period: Period): WearLog[] {
  if (period === "month") {
    const [y, m] = today.split("-").map(Number);
    const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
    const day = today.slice(8, 10);
    return wears.filter((w) => w.date.startsWith(prev) && w.date.slice(8, 10) <= day);
  }
  return wears.filter((w) => {
    const d = daysBetween(w.date, today);
    return d >= period && d < period * 2;
  });
}

export const windowWears = (wears: WearLog[], today: string, period: Period) => wearsInWindow(wears, today, periodDays(period, today));

/** Share of pieces worn at least once in these wears, 0..1. */
export function wornShare(items: WardrobeItem[], wears: WearLog[]): number {
  const stats = wearStats(wears);
  return items.length ? items.filter((i) => stats.get(i.id)?.count).length / items.length : 0;
}

export function colourHex(name: string): string | null {
  const n = name.toLowerCase();
  if (SWATCH[n]?.startsWith("#") && SWATCH[n].length === 7) return SWATCH[n].toUpperCase();
  const rgb = PALETTE[n];
  return rgb ? `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`.toUpperCase() : null;
}

export interface ColourShare {
  name: string;
  hex: string | null;
  share: number; // of all wears of pieces that have a colour
}

export function colourShares(items: WardrobeItem[], wears: WearLog[], n = 6): ColourShare[] {
  const stats = wearStats(wears);
  const m = new Map<string, number>();
  let total = 0;
  for (const i of items) {
    const count = stats.get(i.id)?.count ?? 0;
    const c = i.colours[0]?.toLowerCase();
    if (!count || !c) continue;
    m.set(c, (m.get(c) ?? 0) + count);
    total += count;
  }
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([name, k]) => ({ name, hex: colourHex(name), share: k / total }));
}

const WARM_NEUTRALS = new Set(["cream", "ivory", "beige", "tan", "camel", "brown", "khaki", "taupe"]);
const COOL_NEUTRALS = new Set(["black", "white", "grey", "gray", "light grey", "dark grey", "charcoal", "silver", "navy"]);

export function paletteNote(shares: ColourShare[]): string {
  if (!shares.length) return "";
  const sum = (set: Set<string>) => shares.filter((c) => set.has(c.name)).reduce((s, c) => s + c.share, 0);
  if (sum(WARM_NEUTRALS) >= 0.5) return "Warm neutrals lead what you wear";
  if (sum(COOL_NEUTRALS) >= 0.5) return "Cool neutrals lead what you wear";
  return `A mixed palette, with ${shares[0].name} out in front`;
}

export interface Pair {
  top: WardrobeItem;
  bottom: WardrobeItem;
  coloursMatch: boolean;
}

/** A top and bottom you own that never appear together, in the wear log or in any look. Least-worn pieces first. */
export function untriedPair(items: WardrobeItem[], wears: WearLog[], outfits: Outfit[]): Pair | null {
  const together = [...wears.map((w) => w.itemIds), ...outfits.map((o) => o.items.map((r) => r.itemId))].map((ids) => new Set(ids));
  const stats = wearStats(wears);
  const count = (i: WardrobeItem) => stats.get(i.id)?.count ?? 0;
  const match = (a: WardrobeItem, b: WardrobeItem) => {
    const x = a.colours[0]?.toLowerCase();
    const y = b.colours[0]?.toLowerCase();
    return COLOUR_PAIRS.some(([p, q]) => (p === x && q === y) || (p === y && q === x));
  };
  const pairs: Pair[] = [];
  for (const top of items.filter((i) => i.category === "top"))
    for (const bottom of items.filter((i) => i.category === "bottom"))
      if (!together.some((s) => s.has(top.id) && s.has(bottom.id))) pairs.push({ top, bottom, coloursMatch: match(top, bottom) });
  pairs.sort(
    (a, b) =>
      Number(b.coloursMatch) - Number(a.coloursMatch) ||
      count(a.top) + count(a.bottom) - (count(b.top) + count(b.bottom)) ||
      `${a.top.name}${a.bottom.name}`.localeCompare(`${b.top.name}${b.bottom.name}`),
  );
  return pairs[0] ?? null;
}

/**
 * Was what was logged that day suited to the weather? null = can't tell (nothing logged, or not a whole look).
 * On a mild dry day any look counts. Shoes of unknown type are not held against it.
 */
export function dressedFor(items: WardrobeItem[], wears: WearLog[], day: DayForecast & { date: string }): boolean | null {
  const ids = new Set(wears.filter((w) => w.date === day.date).flatMap((w) => w.itemIds));
  const pieces = items.filter((i) => ids.has(i.id));
  const cats = new Set(pieces.filter((i) => CORE_CATEGORIES.has(i.category)).map((i) => i.category));
  if (!cats.has("dress") && !(cats.has("top") && cats.has("bottom"))) return null;
  const checks = weatherChecks(pieces, day);
  const needsLayer = checks.some((c) => c.id === "rain") || checks.some((c) => c.id === "temperature" && day.hi < 72);
  return checks.every((c) => {
    if (c.id === "outer") return c.ok || !needsLayer;
    if (c.id === "rain") return c.ok || c.text === "No shoes" || c.text === "Shoe type unknown";
    return c.ok;
  });
}
