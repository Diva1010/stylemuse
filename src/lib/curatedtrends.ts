import { CURATED_AS_OF, CURATED_TRENDS, type Audience, type Climate, type CuratedTrend, type LookPiece } from "../data/trends";
import { daysBetween, localDate } from "./wear";
import type { Lens, WardrobeItem } from "../types";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Everything an item says about itself, lower-cased. */
export const itemText = (it: WardrobeItem): string =>
  [it.name, it.subcategory, it.material, it.pattern, it.fit, it.silhouette, it.notes, ...it.colours, ...it.styleTags, ...(it.tags ?? [])].join(" ").toLowerCase();

export const hasTerm = (text: string, term: string) => new RegExp(`\\b${esc(term.toLowerCase())}s?\\b`).test(text);

export function matchesTrend(it: WardrobeItem, t: CuratedTrend): boolean {
  const { categories, groups } = t.match;
  if (categories && !categories.includes(it.category)) return false;
  const text = itemText(it);
  return groups.every((g) => g.some((term) => hasTerm(text, term)));
}

/** The wardrobe pieces that stand for one piece of a trend's outfit, favourites first. */
export function piecesFor(items: WardrobeItem[], p: LookPiece): WardrobeItem[] {
  return items
    .filter((it) => {
      if (!p.categories.includes(it.category)) return false;
      const text = itemText(it);
      return p.groups.every((g) => g.some((term) => hasTerm(text, term)));
    })
    .sort((a, b) => Number(b.favourite) - Number(a.favourite));
}

export interface LookRow {
  piece: LookPiece;
  /** The best owned match, if any. */
  owned: WardrobeItem | null;
  /** When nothing matches fully: an owned piece of the same kind that shares a word with it (plain jeans for wide-leg jeans). */
  close: WardrobeItem | null;
}

export interface LookStatus {
  rows: LookRow[];
  have: number;
  total: number;
  /** The few missing pieces worth adding: the trend's own piece first, at most two. */
  worthAdding: LookPiece[];
}

/** A trend's outfit laid against the wardrobe. A single item never stands for two pieces. */
export function lookStatus(items: WardrobeItem[], t: CuratedTrend): LookStatus {
  const used = new Set<string>();
  const rows = t.look.map((piece) => {
    const owned = piecesFor(items, piece).find((i) => !used.has(i.id)) ?? null;
    if (owned) used.add(owned.id);
    return { piece, owned, close: null as WardrobeItem | null };
  });
  for (const r of rows) {
    if (r.owned || r.piece.groups.length === 0) continue;
    const words = r.piece.groups[0];
    r.close = items.find((i) => !used.has(i.id) && r.piece.categories.includes(i.category) && words.some((w) => hasTerm(itemText(i), w))) ?? null;
    if (r.close) used.add(r.close.id);
  }
  const missing = rows.filter((r) => !r.owned).map((r) => r.piece);
  missing.sort((a, b) => Number(!!b.hero) - Number(!!a.hero));
  return { rows, have: rows.length - missing.length, total: rows.length, worthAdding: missing.slice(0, 2) };
}

export interface TrendWithPieces {
  trend: CuratedTrend;
  pieces: WardrobeItem[];
}

/** Trends you can already wear first (most pieces, favourites leading), then the rest in list order. */
export function trendsForWardrobe(items: WardrobeItem[], trends: CuratedTrend[] = CURATED_TRENDS): TrendWithPieces[] {
  const rows = trends.map((trend, i) => ({
    trend,
    i,
    pieces: items.filter((it) => matchesTrend(it, trend)).sort((a, b) => Number(b.favourite) - Number(a.favourite)),
  }));
  rows.sort((a, b) => Number(b.pieces.length > 0) - Number(a.pieces.length > 0) || b.pieces.length - a.pieces.length || a.i - b.i);
  return rows.map(({ trend, pieces }) => ({ trend, pieces }));
}

/** Pieces that are close to a trend without matching it exactly: same kind of garment, at least one of its words, not already an exact match. */
export function similarPieces(items: WardrobeItem[], t: CuratedTrend): WardrobeItem[] {
  const strict = new Set(items.filter((i) => matchesTrend(i, t)).map((i) => i.id));
  const terms = t.match.groups.flat();
  return items.filter((it) => {
    if (strict.has(it.id)) return false;
    if (t.match.categories && !t.match.categories.includes(it.category)) return false;
    const text = itemText(it);
    return terms.some((term) => hasTerm(text, term));
  });
}

export interface Climate_ {
  band: Climate;
  /** Short line for the Home header, e.g. "Oakland today: high 58°F". Empty when there is no weather. */
  label: string;
  fromWeather: boolean;
  /** Today's high in °F, when there is weather. */
  high?: number;
}

/** Warm/mild/cold from today's weather text (as the Home header shows it), else from the month (northern hemisphere). */
export function climateNow(weather: string, today = localDate()): Climate_ {
  const hi = /high (-?\d+)/.exec(weather);
  if (hi) {
    const t = Number(hi[1]);
    const place = weather.split(":")[0]?.trim();
    return { band: t < 55 ? "cold" : t < 72 ? "mild" : "warm", label: `${place ? `${place} today` : "Today"}: high ${t}°F`, fromWeather: true, high: t };
  }
  const m = Number(today.slice(5, 7));
  return { band: [12, 1, 2].includes(m) ? "cold" : [6, 7, 8].includes(m) ? "warm" : "mild", label: "", fromWeather: false };
}

/** Whose fashion a trend comes from: its own audience, or (unisex) the lens when that is a single gender. */
export const forAudience = (t: CuratedTrend, lens: Lens): Audience[] => (t.audience && t.audience.length > 0 ? t.audience : lens === "women" ? ["women"] : lens === "men" ? ["men"] : ["women", "men"]);

/**
 * Trends for the person and the weather, NOT for the wardrobe: what you own, or lack, never changes what is trending.
 * The lens picks whose fashion (women's, men's, gender-neutral = unisex first, or everything); the weather puts trends that
 * suit it first and drops those for another climate unless that would leave fewer than four. Otherwise list order.
 */
export function trendsForClimate(band: Climate, lens: Lens = "all", trends: CuratedTrend[] = CURATED_TRENDS): CuratedTrend[] {
  const isFor = (t: CuratedTrend) => lens === "women" || lens === "men" ? !t.audience || t.audience.length === 0 || t.audience.includes(lens) : true;
  const unisex = (t: CuratedTrend) => (!t.audience || t.audience.length === 0 || t.audience.length === 2 ? 0 : 1);
  const fit = (t: CuratedTrend) => (t.climate.length === 0 ? 1 : t.climate.includes(band) ? 0 : 2);
  const rows = trends.map((t, i) => ({ t, i })).filter(({ t }) => isFor(t));
  const kept = rows.filter(({ t }) => fit(t) < 2);
  const pool = kept.length >= 4 ? kept : rows;
  pool.sort((a, b) => (lens === "neutral" ? unisex(a.t) - unisex(b.t) : 0) || fit(a.t) - fit(b.t) || a.i - b.i);
  return pool.map(({ t }) => t);
}

/** Days since the list was last checked; the card warns once it is older than STALE_DAYS. */
export const STALE_DAYS = 100;
export const curatedAge = (today = localDate()) => daysBetween(CURATED_AS_OF, today);
export const curatedIsStale = (today = localDate()) => curatedAge(today) > STALE_DAYS;
