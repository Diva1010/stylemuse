import type { Outfit, PlanDay, WardrobeItem } from "../types";
import { CORE_CATEGORIES } from "./wear";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Parses YYYY-MM-DD as a local calendar day (noon, so DST can't shift it). */
export const parseDay = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};

export function addDays(date: string, n: number): string {
  const d = parseDay(date);
  d.setDate(d.getDate() + n);
  return iso(d);
}

export const weekDates = (today: string, n = 7): string[] => Array.from({ length: n }, (_, i) => addDays(today, i));

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function dayLabel(date: string, today: string): string {
  const d = parseDay(date);
  const base = `${DOW[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}`;
  return date === today ? `Today · ${base}` : date === addDays(today, 1) ? `Tomorrow · ${base}` : base;
}

/** The tops, bottoms and dresses of a look (shoes, layers and accessories repeat freely). */
export const coreIds = (o: Outfit, byId: Map<string, WardrobeItem>): string[] =>
  [...new Set(o.items.map((r) => r.itemId))].filter((id) => CORE_CATEGORIES.has(byId.get(id)?.category ?? ""));

export interface Conflict {
  itemId: string;
  dates: string[];
}

/** Core pieces planned on more than one day of the window. */
export function planConflicts(plans: PlanDay[], outfits: Map<string, Outfit>, byId: Map<string, WardrobeItem>, dates: string[]): Conflict[] {
  const inWindow = new Set(dates);
  const use = new Map<string, string[]>();
  for (const p of plans) {
    const o = outfits.get(p.outfitId);
    if (!o || !inWindow.has(p.date)) continue;
    for (const id of coreIds(o, byId)) use.set(id, [...(use.get(id) ?? []), p.date]);
  }
  return [...use.entries()]
    .filter(([, d]) => d.length > 1)
    .map(([itemId, d]) => ({ itemId, dates: [...d].sort() }))
    .sort((a, b) => a.dates[0].localeCompare(b.dates[0]) || a.itemId.localeCompare(b.itemId));
}

/** Names of core pieces already planned on other days, so a new look for `date` can steer clear of them. */
export function plannedElsewhere(date: string, plans: PlanDay[], outfits: Map<string, Outfit>, byId: Map<string, WardrobeItem>, dates: string[]): string[] {
  const names = new Set<string>();
  for (const p of plans) {
    if (p.date === date || !dates.includes(p.date)) continue;
    const o = outfits.get(p.outfitId);
    if (o) for (const id of coreIds(o, byId)) names.add(byId.get(id)!.name);
  }
  return [...names];
}

/** Signature of a day's calendar entries; changes when an entry is added, removed or edited. */
export function eventsKey(events: { title: string; time?: string; location?: string; allDay?: boolean }[]): string {
  return events
    .map((e) => `${e.time ?? ""}|${e.title}|${e.location ?? ""}`)
    .sort()
    .join("\n");
}

/** True when the day's look was styled against different calendar entries than it has now. */
export function lookNeedsRestyle(p: { eventsKey?: string } | undefined, current: string): boolean {
  return !!p && p.eventsKey !== undefined && p.eventsKey !== current;
}

const CORE = new Set(["top", "bottom", "dress"]);
/** Two looks are the same when they use the same tops/bottoms/dresses (shoes and extras don't count). */
export function sameCoreLook(a: { items: { itemId: string }[] }, b: { items: { itemId: string }[] }, byId: Map<string, { category: string }>): boolean {
  const core = (o: { items: { itemId: string }[] }) =>
    o.items
      .map((r) => r.itemId)
      .filter((id) => CORE.has(byId.get(id)?.category ?? ""))
      .sort()
      .join(",");
  const x = core(a);
  return x !== "" && x === core(b);
}

/** Ids of tops/bottoms/dresses in `look` that are already planned on another day of the week. */
export function clashingIds(look: Outfit, date: string, plans: PlanDay[], outfits: Map<string, Outfit>, byId: Map<string, WardrobeItem>, dates: string[]): string[] {
  const used = new Set<string>();
  for (const p of plans) {
    if (p.date === date || !dates.includes(p.date)) continue;
    const o = outfits.get(p.outfitId);
    if (o) for (const id of coreIds(o, byId)) used.add(id);
  }
  return coreIds(look, byId).filter((id) => used.has(id));
}
