import type { Outfit, PlanDay, WardrobeItem, WearLog } from "../types";
import { coreIds } from "./plan";
import { addDays } from "./plan";

/** Same top/bottom/dress combination on two days closer than this many days apart is flagged as a repeat. */
export const REPEAT_WINDOW_DAYS = 21;
/** One top/bottom/dress shared between two days closer than this is flagged as "worn again soon". */
export const CLOSE_DAYS = 2;
export const MAX_BULK_DAYS = 7;

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** Weeks (Sunday first) covering the month, including the days of neighbouring months that fill the first and last row. */
export function monthGrid(year: number, month: number): { date: string; inMonth: boolean }[][] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const weeks: { date: string; inMonth: boolean }[][] = [];
  const cur = new Date(start);
  for (let w = 0; w < 6; w++) {
    const row: { date: string; inMonth: boolean }[] = [];
    for (let d = 0; d < 7; d++) {
      row.push({ date: ymd(cur.getFullYear(), cur.getMonth(), cur.getDate()), inMonth: cur.getMonth() === month });
      cur.setDate(cur.getDate() + 1);
    }
    if (w >= 4 && !row.some((c) => c.inMonth)) break; // no empty trailing row
    weeks.push(row);
  }
  return weeks;
}

export interface DayEntry {
  date: string;
  worn: { log: WearLog; outfit?: Outfit; itemIds: string[] }[];
  planned?: { plan: PlanDay; outfit: Outfit };
}

/** What happened or is planned on each day. A wear log is matched to its look when it has one. */
export function dayEntries(plans: PlanDay[], wears: WearLog[], outfitById: Map<string, Outfit>): Map<string, DayEntry> {
  const out = new Map<string, DayEntry>();
  const entry = (date: string) => {
    let e = out.get(date);
    if (!e) out.set(date, (e = { date, worn: [] }));
    return e;
  };
  for (const w of wears) entry(w.date).worn.push({ log: w, outfit: w.outfitId ? outfitById.get(w.outfitId) : undefined, itemIds: w.itemIds });
  for (const p of plans) {
    const outfit = outfitById.get(p.outfitId);
    if (outfit) entry(p.date).planned = { plan: p, outfit };
  }
  return out;
}

const isCore = (id: string, byId: Map<string, WardrobeItem>) => {
  const c = byId.get(id)?.category;
  return c === "top" || c === "bottom" || c === "dress";
};

/** The top/bottom/dress sets worn or planned on a day (a planned look that was also worn counts once). */
export function dayLooks(e: DayEntry, byId: Map<string, WardrobeItem>): string[][] {
  const sets: string[][] = [];
  const add = (ids: string[]) => {
    const core = [...new Set(ids)].filter((id) => isCore(id, byId)).sort();
    if (core.length && !sets.some((s) => s.join(",") === core.join(","))) sets.push(core);
  };
  for (const w of e.worn) add(w.itemIds);
  if (e.planned) add(coreIds(e.planned.outfit, byId));
  return sets;
}

export interface RepeatWarning {
  kind: "repeat" | "close";
  otherDate: string;
  itemIds: string[]; // the shared pieces
}

const daysApart = (a: string, b: string) => Math.abs(Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000));

/**
 * Repeat warnings per day. "repeat": the same top/bottom/dress combination within REPEAT_WINDOW_DAYS. "close": a single
 * top/bottom/dress shared with a day within CLOSE_DAYS. Only the nearer, more serious warning per other day is kept.
 */
export function repeatWarnings(entries: Map<string, DayEntry>, byId: Map<string, WardrobeItem>): Map<string, RepeatWarning[]> {
  const looks = new Map<string, string[][]>();
  for (const [d, e] of entries) {
    const l = dayLooks(e, byId);
    if (l.length) looks.set(d, l);
  }
  const dates = [...looks.keys()].sort();
  const out = new Map<string, RepeatWarning[]>();
  const push = (date: string, w: RepeatWarning) => out.set(date, [...(out.get(date) ?? []), w]);
  for (const a of dates) {
    for (const b of dates) {
      if (a === b) continue;
      const gap = daysApart(a, b);
      if (gap > REPEAT_WINDOW_DAYS) continue;
      let warning: RepeatWarning | null = null;
      for (const la of looks.get(a)!) {
        for (const lb of looks.get(b)!) {
          if (la.join(",") === lb.join(",")) warning = { kind: "repeat", otherDate: b, itemIds: la };
          else if (!warning && gap <= CLOSE_DAYS) {
            const shared = la.filter((id) => lb.includes(id));
            if (shared.length) warning = { kind: "close", otherDate: b, itemIds: shared };
          }
        }
      }
      if (warning) push(a, warning);
    }
  }
  return out;
}

/** Combinations (as names) around the given days: given to the stylist as things not to repeat. */
export function nearbyCombos(entries: Map<string, DayEntry>, dates: string[], byId: Map<string, WardrobeItem>, window = REPEAT_WINDOW_DAYS): string[] {
  const lo = addDays(dates[0], -window);
  const hi = addDays(dates[dates.length - 1], window);
  const names = new Set<string>();
  for (const [d, e] of entries) {
    if (d < lo || d > hi || dates.includes(d)) continue;
    for (const set of dayLooks(e, byId)) names.add(set.map((id) => byId.get(id)?.name).filter((n): n is string => !!n).sort().join(" + "));
  }
  return [...names].filter(Boolean);
}

/** One day's line for the stylist: its name, then its forecast and calendar entries when there are any. */
export function planLabel(label: string, weather?: string, eventLines: string[] = []): string {
  const bits = [weather ? `weather: ${weather}` : "", eventLines.length ? `calendar: ${eventLines.slice(0, 4).join("; ")}` : ""].filter(Boolean);
  return bits.length ? `${label} (${bits.join("; ")})` : label;
}

export function bulkRequest(dates: string[], labels: string[], occasion: string): string {
  return [
    `Plan outfits for ${dates.length} different days, one look per day, in this order: ${labels.join("; ")}.`,
    `Return exactly ${dates.length} looks. No two looks may share a top, bottom or dress, and none may repeat a listed combination.`,
    "Vary the mood and formality across the days; make each one something the user will want to wear. Where a day lists weather or calendar entries, dress for them.",
    occasion.trim() ? `Occasion for all of them: ${occasion.trim()}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
