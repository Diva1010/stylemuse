import type { Outfit, WardrobeItem, WearLog } from "../types";
import { daysBetween, isNeglected, localDate, wearStats } from "./wear";

export const QUICK_STYLES = [
  { id: "work", label: "Work Days", request: "A polished, comfortable outfit for a day at work", occasion: "Work" },
  { id: "evening", label: "Evenings", request: "A dinner or evening-out outfit", occasion: "Dinner" },
  { id: "weekend", label: "Casual Weekends", request: "An easy, put-together weekend look", occasion: "Everyday" },
  { id: "date", label: "Date Night", request: "A date night outfit", occasion: "Date" },
] as const;

export interface HomeSummary {
  recent: Outfit[]; // newest looks, saved or not
  favourites: Outfit[]; // looks the user gave a 👍
  idle: WardrobeItem[]; // not worn in 30+ days, longest idle first
  wears30: number; // distinct item-wears in the last 30 days
  mostWorn: { item: WardrobeItem; count: number }[];
}

export function homeSummary(items: WardrobeItem[], wears: WearLog[], outfits: Outfit[], today: string): HomeSummary {
  const stats = wearStats(wears);
  const newest = [...outfits].sort((a, b) => b.createdAt - a.createdAt);
  const lastRef = (i: WardrobeItem) => stats.get(i.id)?.last ?? localDate(new Date(i.createdAt));
  return {
    recent: newest.slice(0, 3),
    favourites: newest.filter((o) => o.feedback === "like").slice(0, 3),
    idle: items.filter((i) => isNeglected(i, stats.get(i.id), today)).sort((a, b) => lastRef(a).localeCompare(lastRef(b))).slice(0, 6),
    wears30: wears.filter((w) => daysBetween(w.date, today) >= 0 && daysBetween(w.date, today) < 30).reduce((n, w) => n + w.itemIds.length, 0),
    mostWorn: items
      .map((item) => ({ item, count: stats.get(item.id)?.count ?? 0 }))
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3),
  };
}
