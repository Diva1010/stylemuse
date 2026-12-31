import type { Outfit, WardrobeItem, WearLog } from "../types";
import { computeInsights, type Insights } from "./insights";
import { daysBetween, wearStats } from "./wear";

export type Period = 7 | 30 | 90 | "month";

/** How many days back from today (inclusive) a period covers. "month" = the calendar month so far. */
export const periodDays = (p: Period, today: string): number => (p === "month" ? Number(today.slice(8, 10)) : p);

export interface PeriodStats {
  days: number;
  pieces: number;
  outfitsWorn: number; // wear logs in the window
  wornPieces: number; // distinct pieces worn in the window
  utilisation: number | null; // share of pieces worn in the window; null with no pieces
  topCategory: { category: string; share: number } | null;
  ins: Insights; // computed from the window's wears only
}

export function wearsInWindow(wears: WearLog[], today: string, days: number): WearLog[] {
  return wears.filter((w) => {
    const d = daysBetween(w.date, today);
    return d >= 0 && d < days;
  });
}

export function periodStats(items: WardrobeItem[], wears: WearLog[], outfits: Outfit[], today: string, days: number): PeriodStats {
  const inWin = wearsInWindow(wears, today, days);
  const ins = computeInsights(items, inWin, outfits, today);
  const stats = wearStats(inWin);
  const worn = items.filter((i) => (stats.get(i.id)?.count ?? 0) > 0).length;
  const top = ins.byCategory[0];
  return {
    days,
    pieces: items.length,
    outfitsWorn: inWin.length,
    wornPieces: worn,
    utilisation: items.length ? worn / items.length : null,
    topCategory: top ? { category: top.category, share: top.share } : null,
    ins,
  };
}

/** Share of saved or liked looks per aesthetic (top `n`), or null until there are at least `min` such looks. */
export function aestheticShares(outfits: Outfit[], n = 4, min = 3): { name: string; count: number; share: number }[] | null {
  const m = new Map<string, number>();
  let total = 0;
  for (const o of outfits) {
    if (!(o.saved || o.feedback === "like") || o.feedback === "dislike") continue;
    const a = o.aesthetic.trim().toLowerCase();
    if (!a) continue;
    m.set(a, (m.get(a) ?? 0) + 1);
    total++;
  }
  if (total < min) return null;
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([name, count]) => ({ name, count, share: count / total }));
}

export function repetitionLabel(rate: number): string {
  if (rate < 0.3) return "A great variety!";
  if (rate < 0.6) return "A few favourites on repeat";
  return "Mostly the same looks";
}

export const SWATCH: Record<string, string> = {
  cream: "#f3ead3", beige: "#d9c4a3", camel: "#c19a6b", tan: "#d2b48c", ivory: "#f6f1e0", khaki: "#b5a67b", charcoal: "#36454f",
  burgundy: "#6d1f2f", olive: "#6b6b2f", mustard: "#d1a32d", blush: "#f0c9c9", rust: "#b5532a", taupe: "#8b7d6b", denim: "#4a6a95",
  "light blue": "#a9c7e6", "dark blue": "#1f3350", "light grey": "#cfcfcf", "dark grey": "#555", sage: "#9caf88", lavender: "#c9b6e4",
  mauve: "#b08fa0", teal: "#2a7f7f", coral: "#f08a7a", gold: "#c9a227", silver: "#c0c0c0", multi: "#caa6d6",
};
export const swatchColour = (name: string): string => SWATCH[name.toLowerCase()] ?? name.toLowerCase();
