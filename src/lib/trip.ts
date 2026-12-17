import { z } from "zod";
import { generateJson, type GeminiConfig } from "./gemini";
import { itemLine, selectCandidates, type StyleContext } from "./stylist";
import { addDays, dayLabel } from "./plan";
import { daysBetween } from "./wear";
import type { PackingPlan, Trip, TripOutfit, WardrobeItem } from "../types";

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export interface CapsuleBudget {
  top: number;
  bottom: number;
  dress: number;
  shoes: number;
  outerwear: number;
  accessory: number;
}

/** How many pieces a trip of `days` days should need. With laundry, long trips are packed like 5-day ones. */
export function capsuleBudget(days: number, laundry: boolean): CapsuleBudget {
  const d = clamp(Math.round(days) || 1, 1, 60);
  const eff = laundry ? Math.min(d, 5) : d;
  return {
    top: clamp(Math.ceil(eff / 2), 2, 8),
    bottom: clamp(Math.ceil(eff / 3), 1, 4),
    dress: clamp(Math.ceil(eff / 3), 0, 4),
    shoes: d <= 2 ? 1 : d <= 6 ? 2 : 3,
    outerwear: d <= 2 ? 1 : 2,
    accessory: clamp(Math.ceil(d / 2) + 1, 2, 6),
  };
}

export const budgetLine = (b: CapsuleBudget) =>
  `at most ${b.top} tops, ${b.bottom} bottoms, ${b.dress} dresses, ${b.shoes} pairs of shoes, ${b.outerwear} outerwear, ${b.accessory} accessories`;

/** Enforces the budget: keeps the first pieces of each category in the model's order, reports what it dropped. */
export function trimCapsule(ids: string[], byId: Map<string, WardrobeItem>, budget: CapsuleBudget): { kept: string[]; dropped: string[] } {
  const used: Record<string, number> = {};
  const kept: string[] = [];
  const dropped: string[] = [];
  for (const id of [...new Set(ids)]) {
    const it = byId.get(id);
    if (!it) continue;
    const cap = (budget as unknown as Record<string, number>)[it.category];
    if (cap === undefined) {
      dropped.push(it.name); // "other" pieces are not packed automatically
      continue;
    }
    used[it.category] = (used[it.category] ?? 0) + 1;
    if (used[it.category] > cap) dropped.push(it.name);
    else kept.push(id);
  }
  return { kept, dropped };
}

/** Base outfits the packed pieces can make (every top with every bottom, plus dresses), before shoes and layers. */
export function capsuleStats(ids: string[], byId: Map<string, WardrobeItem>) {
  const n = (c: string) => ids.filter((id) => byId.get(id)?.category === c).length;
  return { pieces: ids.length, baseOutfits: n("top") * n("bottom") + n("dress"), tops: n("top"), bottoms: n("bottom"), dresses: n("dress"), shoes: n("shoes") };
}

/** The trip details that change what to pack. Name edits don't count. */
export function tripKey(t: Pick<Trip, "destination" | "startDate" | "days" | "activities" | "laundry">): string {
  return JSON.stringify([t.destination.trim().toLowerCase(), t.startDate, t.days, t.activities.trim().toLowerCase(), !!t.laundry]);
}

/** True when a plan exists but the trip was edited after it was made. Plans from before this check have no key and never count as stale. */
export function planIsStale(t: Trip): boolean {
  return !!t.plan?.inputKey && t.plan.inputKey !== tripKey(t);
}

export function tripDates(t: Pick<Trip, "startDate" | "days">): string[] {
  return Array.from({ length: Math.max(1, t.days) }, (_, i) => addDays(t.startDate, i));
}

const str = z.string().catch("");
const rawSchema = z.object({
  capsule: z.array(z.string()).catch([]),
  outfits: z
    .array(z.object({ day: z.coerce.number().catch(0), label: str, item_ids: z.array(z.string()).catch([]), note: str }))
    .catch([]),
  consider_bringing: z.array(z.object({ name: str, why: str, search: str })).catch([]),
  notes: z.array(z.string()).catch([]),
});

export function buildPackingPrompt(
  trip: Pick<Trip, "destination" | "startDate" | "days" | "activities" | "laundry">,
  items: WardrobeItem[],
  budget: CapsuleBudget,
  weather: string,
  preferences: string,
): string {
  const dates = tripDates(trip);
  return `You are an expert personal stylist and packing planner. PACKING PLAN: choose a small capsule from the user's OWN wardrobe for this trip, then say what to wear each day using only the capsule.

DESTINATION: ${trip.destination || "unspecified"}
DATES: ${dates[0]} to ${dates[dates.length - 1]} (${trip.days} day${trip.days === 1 ? "" : "s"})
ACTIVITIES: ${trip.activities || "not specified"}
LAUNDRY AVAILABLE: ${trip.laundry ? "yes" : "no"}
WEATHER: ${weather || "no forecast available; use typical climate for the destination and dates, and say so in notes"}
USER PREFERENCES: ${preferences || "none"}

CAPSULE BUDGET: ${budgetLine(budget)}. Pick pieces that mix and match: a tight colour palette, every top works with every bottom, shoes that suit the activities. Fewer is better if the days are covered.

RULES
- "capsule" holds item ids copied exactly from the list. Never invent ids.
- "outfits": one per day (day 1 to ${trip.days}), "item_ids" using ONLY capsule ids. A look is a dress, or a top + a bottom, plus shoes; add layers/accessories when useful. Repeating a bottom or shoes on several days is fine; avoid repeating the same top + bottom pair back to back.
- "consider_bringing": at most 2 things the user does NOT own that would clearly help (plain search phrase, no brands or prices). Empty array if nothing is needed.
- "notes": up to 4 short practical tips (laundry day, layering for temperature swings, what to wear while travelling).

WARDROBE (one item per line):
${items.map(itemLine).join("\n")}

Return JSON only: {"capsule":["<id>"],"outfits":[{"day":1,"label":"short label e.g. Arrival + city walk","item_ids":["<id>"],"note":"one tip"}],"consider_bringing":[{"name":"...","why":"...","search":"..."}],"notes":["..."]}`;
}

/** Validates the model's plan against the wardrobe and the budget. Returns null if nothing usable came back. */
export function parsePackingPlan(
  json: unknown,
  trip: Pick<Trip, "days" | "laundry">,
  byId: Map<string, WardrobeItem>,
  weather: string,
  now = Date.now(),
): PackingPlan | null {
  const r = rawSchema.safeParse(json);
  if (!r.success) return null;
  const budget = capsuleBudget(trip.days, trip.laundry);
  const { kept, dropped } = trimCapsule(r.data.capsule.filter((id) => byId.has(id)), byId, budget);
  if (kept.length === 0) return null;
  const inCapsule = new Set(kept);
  const seenDay = new Set<number>();
  const outfits: TripOutfit[] = [];
  for (const o of r.data.outfits) {
    const day = Math.round(o.day);
    if (day < 1 || day > trip.days || seenDay.has(day)) continue;
    const itemIds = [...new Set(o.item_ids)].filter((id) => inCapsule.has(id));
    if (itemIds.length === 0) continue;
    seenDay.add(day);
    outfits.push({ day, label: o.label.trim().slice(0, 60), itemIds, note: o.note });
  }
  outfits.sort((a, b) => a.day - b.day);
  return {
    capsuleIds: kept,
    outfits,
    extras: r.data.consider_bringing
      .filter((e) => e.name.trim())
      .slice(0, 2)
      .map((e) => ({ name: e.name.trim(), why: e.why, query: (e.search || e.name).trim() })),
    notes: r.data.notes.filter((n) => n.trim()).slice(0, 4),
    trimmed: dropped,
    weather,
    createdAt: now,
  };
}

export async function generatePackingPlan(
  cfg: GeminiConfig,
  items: WardrobeItem[],
  trip: Pick<Trip, "destination" | "startDate" | "days" | "activities" | "laundry">,
  weather: string,
  preferences: string,
  fetchImpl?: typeof fetch,
): Promise<PackingPlan> {
  if (items.length < 4) throw new Error("Add a few more pieces first (at least 4) so there is something to pack.");
  // same trimming rule as the stylist: big wardrobes are cut down, keeping shoes and accessories
  const ctx = { request: trip.activities, presets: [], occasion: "Travel", weather: "", preferences: "", count: 1 } as StyleContext;
  const candidates = selectCandidates(items, ctx);
  const byId = new Map(candidates.map((i) => [i.id, i]));
  const budget = capsuleBudget(trip.days, trip.laundry);
  const json = await generateJson(cfg, [{ text: buildPackingPrompt(trip, candidates, budget, weather, preferences) }], { fetchImpl });
  const plan = parsePackingPlan(json, trip, byId, weather);
  if (!plan) throw new Error("The stylist didn't return a usable packing plan. Try again.");
  return { ...plan, inputKey: tripKey(trip) };
}

/** "Mon 3/2 – Fri 3/6" style label for a trip card. */
export function tripRange(t: Pick<Trip, "startDate" | "days">): string {
  const d = tripDates(t);
  return d.length === 1 ? dayLabel(d[0], "") : `${dayLabel(d[0], "")} – ${dayLabel(d[d.length - 1], "")}`;
}

/** How many forecast days to request so the trip's dates are covered: 0 when the trip is past or starts beyond Open-Meteo's 16-day horizon. */
export function forecastDaysNeeded(today: string, trip: Pick<Trip, "startDate" | "days">): number {
  const last = addDays(trip.startDate, Math.max(1, trip.days) - 1);
  if (daysBetween(today, last) < 0 || daysBetween(today, trip.startDate) > 15) return 0;
  return Math.min(16, daysBetween(today, last) + 1);
}

/** One line per trip day that has a forecast; days beyond the forecast window are skipped. */
export function tripWeatherText(byDate: Record<string, string>, dates: string[]): string {
  return dates
    .filter((d) => byDate[d])
    .map((d) => `${dayLabel(d, "")}: ${byDate[d]}`)
    .join("\n");
}
