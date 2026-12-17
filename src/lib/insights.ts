import type { Outfit, WardrobeItem, WearLog } from "../types";
import { CORE_CATEGORIES, daysBetween, wearStats } from "./wear";

export interface ComboStat {
  ids: string[]; // the tops/bottoms/dress that make the look
  count: number;
  last: string;
}

export interface Insights {
  wearDays: number; // distinct days with something logged
  worn30: number; // pieces worn in the last 30 days
  worn90: number;
  neverWorn: WardrobeItem[];
  mostWorn: { item: WardrobeItem; count: number }[];
  byCategory: { category: string; wears: number; share: number }[];
  colours: [string, number][]; // primary colour, weighted by wears
  combos: ComboStat[]; // looks worn 2+ times
  repeatRate: number | null; // share of logged looks that repeated an earlier one; null until 2 looks exist
  lookCount: number; // logged full looks (dress, or top + bottom)
  aesthetics: [string, number][]; // from saved or liked looks
}

/** A logged look counts as a "combination" only if it is a dress, or a top and a bottom. */
function comboIds(log: WearLog, byId: Map<string, WardrobeItem>): string[] | null {
  const core = [...new Set(log.itemIds)].filter((id) => CORE_CATEGORIES.has(byId.get(id)?.category ?? "")).sort();
  const cats = core.map((id) => byId.get(id)!.category);
  const full = cats.includes("dress") || (cats.includes("top") && cats.includes("bottom"));
  return full ? core : null;
}

export function computeInsights(items: WardrobeItem[], wears: WearLog[], outfits: Outfit[], today: string): Insights {
  const byId = new Map(items.map((i) => [i.id, i]));
  const stats = wearStats(wears);
  const inWindow = (days: number) => items.filter((i) => {
    const last = stats.get(i.id)?.last;
    return last !== undefined && daysBetween(last, today) < days && daysBetween(last, today) >= 0;
  }).length;

  const cat = new Map<string, number>();
  const col = new Map<string, number>();
  let total = 0;
  for (const it of items) {
    const n = stats.get(it.id)?.count ?? 0;
    if (!n) continue;
    total += n;
    cat.set(it.category, (cat.get(it.category) ?? 0) + n);
    const c = it.colours[0]?.toLowerCase();
    if (c) col.set(c, (col.get(c) ?? 0) + n);
  }

  const ordered = [...wears].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  const seen = new Map<string, ComboStat>();
  let looks = 0;
  let repeats = 0;
  for (const w of ordered) {
    const ids = comboIds(w, byId);
    if (!ids) continue;
    looks++;
    const key = ids.join("|");
    const cur = seen.get(key);
    if (cur) {
      repeats++;
      cur.count++;
      cur.last = w.date;
    } else seen.set(key, { ids, count: 1, last: w.date });
  }

  const aes = new Map<string, number>();
  for (const o of outfits) {
    if (!(o.saved || o.feedback === "like") || o.feedback === "dislike") continue;
    const a = o.aesthetic.trim().toLowerCase();
    if (a) aes.set(a, (aes.get(a) ?? 0) + 1);
  }
  const top = <T,>(m: Map<string, T>, cmp: (a: [string, T], b: [string, T]) => number, n: number) => [...m.entries()].sort(cmp).slice(0, n);

  return {
    wearDays: new Set(wears.map((w) => w.date)).size,
    worn30: inWindow(30),
    worn90: inWindow(90),
    neverWorn: items.filter((i) => !stats.get(i.id)?.count),
    mostWorn: items
      .map((item) => ({ item, count: stats.get(item.id)?.count ?? 0 }))
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count || a.item.name.localeCompare(b.item.name))
      .slice(0, 5),
    byCategory: top(cat, (a, b) => b[1] - a[1], 7).map(([category, wears]) => ({ category, wears, share: total ? wears / total : 0 })),
    colours: top(col, (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]), 5),
    combos: [...seen.values()].filter((c) => c.count >= 2).sort((a, b) => b.count - a.count || b.last.localeCompare(a.last)).slice(0, 5),
    repeatRate: looks >= 2 ? repeats / looks : null,
    lookCount: looks,
    aesthetics: top(aes, (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]), 3),
  };
}
