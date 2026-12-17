import { db } from "../db";
import { uid } from "./util";
import type { Outfit, WardrobeItem, WearLog } from "../types";

export const CORE_CATEGORIES = new Set(["top", "bottom", "dress"]);
export const NEGLECTED_DAYS = 30;
export const RECENT_DAYS = 7;

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar day as YYYY-MM-DD (not UTC, so "today" matches the wall clock). */
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole days between two YYYY-MM-DD strings (b - a). Uses UTC midnights, so DST can't skew it. */
export function daysBetween(a: string, b: string): number {
  const t = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86_400_000);
}

export interface WearStat {
  count: number; // distinct days worn
  last?: string; // most recent YYYY-MM-DD
}

export function wearStats(wears: WearLog[]): Map<string, WearStat> {
  const days = new Map<string, Set<string>>();
  for (const w of wears) {
    for (const id of w.itemIds) {
      if (!days.has(id)) days.set(id, new Set());
      days.get(id)!.add(w.date);
    }
  }
  const out = new Map<string, WearStat>();
  for (const [id, set] of days) out.set(id, { count: set.size, last: [...set].sort().at(-1) });
  return out;
}

/** "never worn" / "worn today" / "worn 3× · 12 days ago" */
export function wearLabel(stat: WearStat | undefined, today = localDate()): string {
  if (!stat || !stat.last) return "never worn";
  const d = daysBetween(stat.last, today);
  const when = d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
  return `worn ${stat.count}× · ${when}`;
}

const dayOf = (ts: number) => localDate(new Date(ts));

/**
 * Pieces not worn in `days` days. A piece that was never worn counts from the day it was added,
 * so something added yesterday is not "neglected".
 */
export function isNeglected(it: WardrobeItem, stat: WearStat | undefined, today = localDate(), days = NEGLECTED_DAYS): boolean {
  const ref = stat?.last ?? dayOf(it.createdAt);
  return daysBetween(ref, today) >= days;
}

export function wearHints(
  items: WardrobeItem[],
  wears: WearLog[],
  today = localDate(),
  recentDays = RECENT_DAYS,
): { recentIds: string[]; neglectedIds: string[] } {
  const stats = wearStats(wears);
  const recentIds: string[] = [];
  const neglectedIds: string[] = [];
  for (const it of items) {
    const st = stats.get(it.id);
    if (st?.last && daysBetween(st.last, today) < recentDays) recentIds.push(it.id);
    else if (isNeglected(it, st, today)) neglectedIds.push(it.id);
  }
  return { recentIds, neglectedIds };
}

/* ---------- writes ---------- */

/** Log an outfit as worn on `date`. Returns the new log, or null if this outfit is already logged that day. */
export async function logOutfitWorn(outfit: Outfit, date = localDate()): Promise<WearLog | null> {
  const existing = await db.wears.where("outfitId").equals(outfit.id).toArray();
  if (existing.some((w) => w.date === date)) return null;
  const log: WearLog = { id: uid(), date, itemIds: outfit.items.map((r) => r.itemId), outfitId: outfit.id, createdAt: Date.now() };
  await db.wears.add(log);
  return log;
}

export async function logItemWorn(itemId: string, date = localDate()): Promise<WearLog | null> {
  const same = (await db.wears.where("date").equals(date).toArray()).find((w) => !w.outfitId && w.itemIds.length === 1 && w.itemIds[0] === itemId);
  if (same) return null;
  const log: WearLog = { id: uid(), date, itemIds: [itemId], createdAt: Date.now() };
  await db.wears.add(log);
  return log;
}

export async function undoWornToday(outfitId: string, date = localDate()): Promise<void> {
  const ids = (await db.wears.where("outfitId").equals(outfitId).toArray()).filter((w) => w.date === date).map((w) => w.id);
  await db.wears.bulkDelete(ids);
}

/** Takes one piece out of today's entries, whether it was logged alone or as part of a look. */
export async function undoItemWornToday(itemId: string, date = localDate()): Promise<void> {
  const logs = (await db.wears.where("date").equals(date).toArray()).filter((w) => w.itemIds.includes(itemId));
  for (const w of logs) await removeItemFromWear(w.id, itemId);
}

/** Remove a whole wear entry (any day). */
export async function deleteWear(logId: string): Promise<void> {
  await db.wears.delete(logId);
}

/** Remove one piece from a wear entry; deletes the entry if nothing is left. */
export async function removeItemFromWear(logId: string, itemId: string): Promise<void> {
  const w = await db.wears.get(logId);
  if (!w) return;
  const rest = w.itemIds.filter((id) => id !== itemId);
  if (rest.length) await db.wears.update(logId, { itemIds: rest });
  else await db.wears.delete(logId);
}

/** Item-id lists of multi-piece looks worn within the last `days` days (today counts). */
export function recentCombos(wears: WearLog[], today = localDate(), days = RECENT_DAYS): string[][] {
  return wears
    .filter((w) => w.itemIds.length >= 2 && daysBetween(w.date, today) >= 0 && daysBetween(w.date, today) < days)
    .map((w) => w.itemIds);
}

/** Tops, bottoms and dresses worn within the last `days` days. */
export function recentCoreIds(items: WardrobeItem[], wears: WearLog[], today = localDate(), days = RECENT_DAYS): string[] {
  const stats = wearStats(wears);
  return items
    .filter((it) => CORE_CATEGORIES.has(it.category))
    .filter((it) => {
      const last = stats.get(it.id)?.last;
      return !!last && daysBetween(last, today) >= 0 && daysBetween(last, today) < days;
    })
    .map((it) => it.id);
}

/** id -> most recent wear date */
export function lastWornMap(wears: WearLog[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, st] of wearStats(wears)) if (st.last) out[id] = st.last;
  return out;
}
