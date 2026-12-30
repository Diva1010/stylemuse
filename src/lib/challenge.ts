// The Daily Challenge: which one today, what it asks, whether a look meets it, and the streak. No React, no network.
import { COLOUR_PAIRS } from "../data/colourpairs";
import { isBag } from "./deck";
import { neglectedPieces, ROTATION_CATEGORIES } from "./rotation";
import { daysBetween, wearStats } from "./wear";
import { RAIN_AT, COLD_BELOW, WARM_FROM } from "./weathercheck";
import type { DayForecast } from "./weather";
import type { Challenge, ChallengeType, WardrobeItem, WearLog } from "../types";

export const CHALLENGE_TYPES: ChallengeType[] = ["unworn", "weather", "colour", "three", "occasion"];
export const MAX_CORE = 3;

export interface ChallengeContext {
  items: WardrobeItem[];
  wears: WearLog[];
  forecast: DayForecast | null;
  /** Occasions from the user's Home collections, as short names ("work day"). */
  occasions: string[];
}

/** A small stable number from text (FNV-1a), so a date always gives the same choices. */
export function seed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
const pick = <T>(xs: T[], n: number): T => xs[n % xs.length];

/** The order the types are tried in on a date. */
export function typeOrder(date: string): ChallengeType[] {
  const left = [...CHALLENGE_TYPES];
  const out: ChallengeType[] = [];
  let n = seed(date);
  while (left.length) {
    out.push(...left.splice(n % left.length, 1));
    n = seed(`${date}:${n}`);
  }
  return out;
}

/* ---------- what the wardrobe can do ---------- */

/** Why no look could ever be submitted, or null. */
export function challengeBlocker(items: WardrobeItem[]): string | null {
  const has = (c: string) => items.some((i) => i.category === c);
  if (!has("dress") && !(has("top") && has("bottom"))) return "Add a dress, or a top and a bottom, to take on challenges.";
  return has("shoes") ? null : "Add a pair of shoes to take on challenges.";
}

/** The most-worn pair, only when there is another pair to wear instead. */
export function goToShoes(items: WardrobeItem[], wears: WearLog[]): WardrobeItem | undefined {
  const shoes = items.filter((i) => i.category === "shoes");
  if (shoes.length < 2) return undefined;
  const stats = wearStats(wears);
  const worn = shoes.filter((i) => (stats.get(i.id)?.count ?? 0) > 0);
  return worn.sort((a, b) => stats.get(b.id)!.count - stats.get(a.id)!.count || stats.get(b.id)!.last!.localeCompare(stats.get(a.id)!.last!))[0];
}

export const hasColour = (i: WardrobeItem, colour: string) => i.colours.some((c) => c.trim().toLowerCase() === colour);

/** Can two pieces be in one look? */
function together(a: WardrobeItem, b: WardrobeItem): boolean {
  if (a.id === b.id) return false;
  const [x, y] = [a.category, b.category];
  if (x === "other" || y === "other") return false; // there is no slot to put it in
  if (x === "accessory" || y === "accessory") return !(isBag(a) && isBag(b));
  if (x === y) return false;
  return !((x === "dress" && (y === "top" || y === "bottom")) || (y === "dress" && (x === "top" || x === "bottom")));
}

export function colourPairs(items: WardrobeItem[]): [string, string][] {
  return COLOUR_PAIRS.filter(([a, b]) => {
    const second = items.filter((i) => hasColour(i, b));
    return items.some((i) => hasColour(i, a) && second.some((j) => together(i, j)));
  });
}

/** The challenge of one type for a date, or null when the wardrobe (or weather) cannot support it. */
export function challengeOfType(type: ChallengeType, date: string, c: ChallengeContext): Challenge | null {
  const n = seed(`${date}:${type}`);
  const base = { date, type, itemIds: [] as string[] };
  if (type === "three") return base;
  if (type === "weather") {
    if (!c.forecast) return null;
    const banned = goToShoes(c.items, c.wears);
    return banned ? { ...base, bannedId: banned.id } : base;
  }
  if (type === "colour") {
    const pairs = colourPairs(c.items);
    return pairs.length ? { ...base, colours: pick(pairs, n) } : null;
  }
  if (type === "unworn") {
    const idle = neglectedPieces(c.items, c.wears, date)[0];
    if (idle) return { ...base, itemIds: [idle.item.id], heroId: idle.item.id, heroWhy: "idle", idleDays: idle.days, neverWorn: idle.neverWorn };
    const stats = wearStats(c.wears);
    const count = (i: WardrobeItem) => stats.get(i.id)?.count ?? 0;
    const pool = c.items.filter((i) => ROTATION_CATEGORIES.has(i.category));
    if (!pool.length) return null;
    const least = Math.min(...pool.map(count));
    const hero = pick(pool.filter((i) => count(i) === least), n);
    return { ...base, itemIds: [hero.id], heroId: hero.id, heroWhy: "least-worn" };
  }
  if (!c.occasions.length) return null;
  const tops = c.items.filter((i) => i.category === "top");
  const favourites = tops.filter((i) => i.favourite);
  const pool = favourites.length ? favourites : tops.length ? tops : c.items.filter((i) => i.category === "dress");
  if (!pool.length) return null;
  const hero = pick(pool, n);
  return { ...base, itemIds: [hero.id], heroId: hero.id, heroWhy: favourites.length ? "favourite" : "any", occasion: pick(c.occasions, seed(`${date}:occasion`)) };
}

/** Today's challenge: the first type in the date's order that works, never yesterday's unless nothing else does. */
export function chooseChallenge(date: string, c: ChallengeContext, yesterday?: ChallengeType): Challenge | null {
  if (challengeBlocker(c.items)) return null;
  const order = typeOrder(date);
  for (const type of [...order.filter((t) => t !== yesterday), ...order.filter((t) => t === yesterday)]) {
    const found = challengeOfType(type, date, c);
    if (found) return found;
  }
  return null;
}

/** An unfinished day whose challenge can no longer be met as written (its piece or colours were deleted). */
export function isBroken(ch: Challenge, items: WardrobeItem[]): boolean {
  if (ch.outfitId) return false; // a finished day stays finished
  if (ch.heroId && !items.some((i) => i.id === ch.heroId)) return true;
  return !!ch.colours && !colourPairs(items).some(([a, b]) => a === ch.colours![0] && b === ch.colours![1]);
}

/* ---------- the banner ---------- */

/** Says exactly what was chosen: rain only when the forecast says rain, "least-worn" when that is the reason. */
export function bannerText(ch: Challenge, byId: Map<string, WardrobeItem>, forecast: DayForecast | null): string {
  const hero = byId.get(ch.heroId ?? "")?.name ?? "this piece";
  if (ch.type === "unworn") {
    if (ch.heroWhy === "least-worn") return `Build a look around your ${hero}, one of your least-worn pieces.`;
    return ch.neverWorn ? `Build a look around your ${hero}. It hasn't had an outing yet.` : `Build a look around your ${hero}: it has been resting for ${ch.idleDays} days.`;
  }
  if (ch.type === "weather") {
    const shoes = byId.get(ch.bannedId ?? "")?.name;
    const what = !forecast ? "a weather-ready look" : forecast.rain >= RAIN_AT ? "a rain-ready look" : forecast.hi < COLD_BELOW ? "a cosy look for the cold" : forecast.hi >= WARM_FROM ? "a light look for the warmth" : `a look for ${forecast.hi}°F`;
    return `Weather twist: style ${what}${shoes ? ` without your go-to ${shoes}` : ""}.`;
  }
  if (ch.type === "colour") return `Colour of the day: ${ch.colours![0]} + ${ch.colours![1]}. Wear both in one look.`;
  if (ch.type === "three") return "3-piece rule: three core pieces at most, shoes included, plus any accessories. A dress counts as one.";
  return `Dress your ${ch.heroWhy === "favourite" ? "favourite " : ""}${hero} as a ${ch.occasion} look.`;
}

/* ---------- is the look good enough ---------- */

export interface Line {
  id: string;
  label: string;
  ok: boolean;
  optional?: boolean;
}

export function checklist(pieces: WardrobeItem[]): Line[] {
  const has = (c: string) => pieces.some((i) => i.category === c);
  const slots = has("dress") ? [{ id: "dress", label: "Dress", ok: true }] : [{ id: "top", label: "Top", ok: has("top") }, { id: "bottom", label: "Bottom", ok: has("bottom") }];
  return [{ id: "outer", label: "Outer layer", ok: has("outerwear"), optional: true }, ...slots, { id: "shoes", label: "Shoes", ok: has("shoes") }, { id: "bag", label: "Bag", ok: pieces.some(isBag), optional: true }];
}

/** The challenge's own rules, each in plain words about what is still missing. */
export function rules(ch: Challenge, pieces: WardrobeItem[], byId: Map<string, WardrobeItem>): Line[] {
  const out: Line[] = [];
  const name = (id: string) => byId.get(id)?.name ?? "piece";
  if (ch.heroId) {
    const ok = pieces.some((i) => i.id === ch.heroId);
    out.push({ id: "hero", ok, label: ok ? `${name(ch.heroId)} is in` : `Put your ${name(ch.heroId)} back in` });
  }
  if (ch.bannedId && byId.has(ch.bannedId)) {
    const ok = !pieces.some((i) => i.id === ch.bannedId);
    out.push({ id: "banned", ok, label: ok ? `Without your ${name(ch.bannedId)}` : `Swap out your ${name(ch.bannedId)}: they're off today` });
  }
  if (ch.colours) {
    const [a, b] = ch.colours;
    const second = pieces.filter((i) => hasColour(i, b));
    const ok = pieces.some((i) => hasColour(i, a) && second.some((j) => j.id !== i.id));
    const missing = [a, b].filter((c) => !pieces.some((i) => hasColour(i, c)));
    out.push({ id: "colours", ok, label: ok ? `Both colours: ${a} and ${b}` : missing.length ? `Add something ${missing.join(" and something ")}` : `Use one piece for ${a} and another for ${b}` });
  }
  if (ch.type === "three") {
    const core = pieces.filter((i) => i.category !== "accessory").length;
    const ok = core <= MAX_CORE;
    out.push({ id: "three", ok, label: ok ? `${core} of ${MAX_CORE} core pieces` : `Take out ${core - MAX_CORE}: ${MAX_CORE} core pieces at most` });
  }
  return out;
}

export function canSubmit(ch: Challenge, pieces: WardrobeItem[], byId: Map<string, WardrobeItem>): boolean {
  return checklist(pieces).every((l) => l.ok || l.optional) && rules(ch, pieces, byId).every((l) => l.ok);
}

/* ---------- streak ---------- */

/**
 * Consecutive local days with a finished challenge, ending today, or ending yesterday (still alive until midnight).
 * `done` holds local YYYY-MM-DD dates; repeats count once.
 */
export function streak(done: string[], today: string): number {
  const ago = new Set(done.map((d) => daysBetween(d, today)));
  let at = ago.has(0) ? 0 : 1;
  let n = 0;
  while (ago.has(at)) {
    n++;
    at++;
  }
  return n;
}
