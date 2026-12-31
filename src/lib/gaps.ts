import { z } from "zod";
import { generateJson, type GeminiConfig } from "./gemini";
import { itemLine } from "./stylist";
import { shopSearchUrl } from "./elevate";
import { CATEGORIES, type WardrobeItem } from "../types";

export { shopSearchUrl };

const NEUTRALS = new Set(["black", "white", "grey", "gray", "beige", "cream", "ivory", "navy", "brown", "tan", "camel", "khaki", "charcoal"]);

export interface Coverage {
  total: number;
  byCategory: Record<string, number>;
  neutralShare: number; // 0..1 of items whose primary colour is neutral
  colourCounts: [string, number][];
  seasons: Record<string, number>;
  occasions: Record<string, number>;
  /** How many different top + bottom pairs plus dresses the wardrobe offers (every pair counted; says nothing about taste). */
  basePairs: number;
  shoeCount: number;
  missingCategories: string[];
}

const SEASONS = ["spring", "summer", "autumn", "winter"];
const bump = (m: Record<string, number>, k: string) => (m[k] = (m[k] ?? 0) + 1);

export function wardrobeCoverage(items: WardrobeItem[]): Coverage {
  const byCategory: Record<string, number> = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  const colours = new Map<string, number>();
  const seasons: Record<string, number> = {};
  const occasions: Record<string, number> = {};
  let neutral = 0;
  for (const it of items) {
    byCategory[it.category]++;
    const c = (it.colours[0] ?? "").toLowerCase();
    if (c) {
      colours.set(c, (colours.get(c) ?? 0) + 1);
      if (NEUTRALS.has(c)) neutral++;
    }
    for (const s of it.seasonTags) bump(seasons, s.toLowerCase());
    for (const o of it.occasionTags) bump(occasions, o.toLowerCase());
  }
  const missingCategories = (["top", "bottom", "shoes", "outerwear", "accessory"] as const).filter((c) => byCategory[c] === 0);
  return {
    total: items.length,
    byCategory,
    neutralShare: items.length ? neutral / items.length : 0,
    colourCounts: [...colours.entries()].sort((a, b) => b[1] - a[1]),
    seasons,
    occasions,
    basePairs: byCategory.top * byCategory.bottom + byCategory.dress,
    shoeCount: byCategory.shoes,
    missingCategories,
  };
}

/** Plain facts about the wardrobe, shown without any AI. */
export function coverageFacts(c: Coverage): string[] {
  const out: string[] = [];
  if (c.total === 0) return ["The wardrobe is empty."];
  out.push(`${c.total} pieces: ${CATEGORIES.filter((k) => c.byCategory[k]).map((k) => `${c.byCategory[k]} ${k}`).join(", ")}.`);
  out.push(`${c.basePairs} possible top + bottom / dress bases before shoes and layers.`);
  for (const m of c.missingCategories) out.push(`No ${m === "accessory" ? "accessories" : m === "shoes" ? "shoes" : m} yet.`);
  if (c.colourCounts.length) out.push(`Most common colours: ${c.colourCounts.slice(0, 4).map(([k, n]) => `${k} (${n})`).join(", ")}.`);
  const weak = SEASONS.filter((s) => !c.seasons[s]);
  if (Object.keys(c.seasons).length && weak.length) out.push(`Nothing tagged for ${weak.join(", ")}.`);
  return out;
}

const str = z.string().catch("");
const rawSchema = z.object({
  summary: str,
  gaps: z
    .array(
      z.object({
        name: str,
        why: str,
        priority: z.enum(["essential", "useful", "nice"]).catch("useful"),
        pairs_with: z.array(z.string()).catch([]),
        search: str,
      }),
    )
    .catch([]),
  keep_in_mind: z.array(z.string()).catch([]),
});

export interface Gap {
  name: string;
  why: string;
  priority: "essential" | "useful" | "nice";
  pairsWith: string[]; // validated owned item ids
  query: string;
}
export interface GapReport {
  summary: string;
  gaps: Gap[];
  notes: string[];
  createdAt: number;
}

const ORDER = { essential: 0, useful: 1, nice: 2 } as const;

export function buildGapPrompt(items: WardrobeItem[], cov: Coverage, ctx: { preferences: string; budget: string }): string {
  return `You are an expert personal stylist doing a WARDROBE GAP ANALYSIS. The goal is to make the existing wardrobe more versatile, never to encourage buying for its own sake. Recommend only genuine gaps; if the wardrobe is already versatile, return few or no gaps.

USER PREFERENCES: ${ctx.preferences || "none"}
BUDGET NOTE: ${ctx.budget || "none given"}
FACTS: ${coverageFacts(cov).join(" ")}

WARDROBE (owned):
${items.slice(0, 150).map(itemLine).join("\n")}

RULES
- At most 5 gaps, most valuable first. Each is something NOT owned (do not suggest a duplicate of something already in the list).
- "priority": essential (many looks blocked without it), useful, or nice (optional extra).
- "pairs_with": ids of owned items it would work with, copied exactly from the list (up to 8). Never invent ids.
- "search": a plain shopping search phrase (type, colour, material; no brand or store, no prices).
- "why": one or two sentences, honest about whether it is genuinely needed.
- "keep_in_mind": 0-3 short observations (e.g. colour palette imbalance, a season with little coverage).

Return JSON only: {"summary":"2-3 sentences on how versatile the wardrobe is","gaps":[{"name":"...","why":"...","priority":"essential|useful|nice","pairs_with":["<id>"],"search":"..."}],"keep_in_mind":["..."]}`;
}

export function parseGapReport(json: unknown, items: WardrobeItem[], now = Date.now()): GapReport | null {
  const r = rawSchema.safeParse(json);
  if (!r.success) return null;
  const ids = new Set(items.map((i) => i.id));
  const gaps: Gap[] = r.data.gaps
    .filter((g) => g.name.trim())
    .slice(0, 5)
    .map((g) => ({
      name: g.name.trim(),
      why: g.why,
      priority: g.priority,
      pairsWith: [...new Set(g.pairs_with.filter((id) => ids.has(id)))].slice(0, 8),
      query: (g.search || g.name).trim(),
    }))
    .sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);
  if (!r.data.summary && gaps.length === 0) return null;
  return { summary: r.data.summary, gaps, notes: r.data.keep_in_mind.filter((x) => x.trim()).slice(0, 3), createdAt: now };
}

export async function analyseGaps(
  cfg: GeminiConfig,
  items: WardrobeItem[],
  ctx: { preferences: string; budget: string },
  fetchImpl?: typeof fetch,
): Promise<GapReport> {
  if (items.length < 5) throw new Error("Add at least 5 pieces before running a gap analysis.");
  const cov = wardrobeCoverage(items);
  const json = await generateJson(cfg, [{ text: buildGapPrompt(items, cov, ctx) }], { fetchImpl, temperature: 0.4 });
  const rep = parseGapReport(json, items);
  if (!rep) throw new Error("The stylist didn't return a usable analysis. Try again.");
  return rep;
}

export const GAP_STORE = "stylemuse.gaps";
/** The last gap analysis, if one was run in this browser. */
export function loadGapReport(): GapReport | null {
  try {
    return JSON.parse(localStorage.getItem(GAP_STORE) ?? "null");
  } catch {
    return null;
  }
}
