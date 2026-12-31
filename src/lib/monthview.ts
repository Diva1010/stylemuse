// What the Month view draws beside and inside the calendar. No React.
import { addDays } from "./plan";
import { boardItems } from "./boardimage";
import type { DayEntry } from "./monthcal";
import type { Outfit, WardrobeItem } from "../types";

/** Days in a row with something logged, ending today (or yesterday, if today is not logged yet). */
export function wearStreak(dates: string[], today: string): number {
  const logged = new Set(dates);
  let day = logged.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (logged.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** Days of the month from today on with nothing planned or worn: what "Auto-Plan Month" fills. */
export function emptyDays(monthDates: string[], entries: Map<string, DayEntry>, today: string): string[] {
  return monthDates.filter((d) => d >= today && !entries.get(d)?.planned && !entries.get(d)?.worn.length);
}

export const filledDays = (monthDates: string[], entries: Map<string, DayEntry>) => monthDates.filter((d) => entries.get(d)?.planned || entries.get(d)?.worn.length).length;

export const chunks = <T,>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

const ORDER = ["outerwear", "dress", "top", "bottom", "shoes"];

/** Up to three pieces that show a day at a glance: the big ones first, then shoes. */
export function tilePieces(entry: DayEntry | undefined, byId: Map<string, WardrobeItem>): WardrobeItem[] {
  if (!entry) return [];
  const items = entry.planned
    ? boardItems(entry.planned.outfit, byId)
    : (entry.worn[0]?.itemIds ?? []).map((id) => byId.get(id)).filter((i): i is WardrobeItem => !!i);
  const rank = (i: WardrobeItem) => (ORDER.indexOf(i.category) + 1 || ORDER.length + 1);
  const sorted = [...items].sort((a, b) => rank(a) - rank(b));
  const shoes = sorted.find((i) => i.category === "shoes");
  const rest = sorted.filter((i) => i !== shoes).slice(0, shoes ? 2 : 3);
  return shoes ? [...rest, shoes] : rest;
}

/** The looks offered on the rack: saved ones first, then the newest. */
export const rackLooks = (outfits: Outfit[], byId: Map<string, WardrobeItem>, n = 10): Outfit[] =>
  [...outfits.filter((o) => o.saved), ...outfits.filter((o) => !o.saved)].filter((o) => boardItems(o, byId).length > 0).slice(0, n);
