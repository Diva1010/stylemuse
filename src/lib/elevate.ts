import { z } from "zod";
import { generateJson, type GeminiConfig } from "./gemini";
import { addItem, itemLine, removeItem } from "./stylist";
import type { Elevation, Outfit, OutfitItemRef, WardrobeItem } from "../types";

export const shopSearchUrl = (query: string) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(query)}`;

export const imageSearchUrl = (query: string) => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}`;

const OWNED_ADDABLE = new Set(["accessory", "outerwear"]);
const MAX_ADDS = 3;
const MAX_MISSING = 3;

/** Owned pieces the stylist may suggest adding: accessories and outerwear not already in the look. */
export function elevateCandidates(outfit: Outfit, all: WardrobeItem[]): WardrobeItem[] {
  const inLook = new Set(outfit.items.map((r) => r.itemId));
  return all.filter((i) => !inLook.has(i.id) && OWNED_ADDABLE.has(i.category));
}

const str = z.string().catch("");
const strList = z.array(z.string()).catch([]);
const rawSchema = z.object({
  verdict: str,
  add: z.array(z.object({ item_id: z.string(), reason: str })).catch([]),
  remove: z.array(z.object({ item_id: z.string(), reason: str })).catch([]),
  styling_adjustments: strList,
  hair_makeup: strList,
  missing_items: z.array(z.object({ name: str, why: str, search: str })).catch([]),
});

export function buildElevatePrompt(
  outfit: Outfit,
  inLook: WardrobeItem[],
  candidates: WardrobeItem[],
  opts: { preferences: string; hairMakeup: boolean; allowMissing: boolean },
): string {
  return `You are an expert personal stylist. ELEVATE THIS LOOK: judge the outfit below, then say how to make it better. Wardrobe first: use owned pieces before suggesting anything to buy.

LOOK: ${outfit.name} (${outfit.aesthetic || "no aesthetic given"}${outfit.occasion ? ", " + outfit.occasion : ""})
USER PREFERENCES: ${opts.preferences || "none"}

PIECES IN THE LOOK (owned):
${inLook.map(itemLine).join("\n") || "(none)"}

OWNED ACCESSORIES AND OUTERWEAR YOU MAY ADD (owned, not in the look yet):
${candidates.map(itemLine).join("\n") || "(none owned)"}

RULES
- "add": up to ${MAX_ADDS} pieces, ONLY ids from the add-list above, copied exactly. Add only what clearly improves the look; an empty list is fine if the look is already complete.
- "remove": ids from PIECES IN THE LOOK that are accessories or outerwear weighing the look down. Usually empty. Never remove a top, bottom, dress or shoes.
- "styling_adjustments": 2-5 practical moves with no new pieces (tuck, roll sleeves, layer, belt placement, proportions, shoe swap advice).
- ${opts.hairMakeup ? '"hair_makeup": 2-4 short, optional finishing touches (hair, makeup).' : '"hair_makeup": return an empty array.'}
- ${opts.allowMissing ? `"missing_items": at most ${MAX_MISSING} pieces the user does NOT own that would clearly lift this look. Each needs a short name, why it helps, and a plain shopping search phrase (type, colour, material; no brand or store, no prices). Empty array if nothing is really needed.` : '"missing_items": return an empty array.'}
- Never invent ids. Never put non-owned pieces in "add".

Return JSON only: {"verdict":"2-3 honest sentences on what works and what holds the look back","add":[{"item_id":"<id>","reason":"why"}],"remove":[{"item_id":"<id>","reason":"why"}],"styling_adjustments":["..."],"hair_makeup":["..."],"missing_items":[{"name":"...","why":"...","search":"..."}]}`;
}

/** Validates the model's answer against the real wardrobe: unknown ids, wrong categories and duplicates are dropped. */
export function parseElevation(
  json: unknown,
  outfit: Outfit,
  all: WardrobeItem[],
  now = Date.now(),
): Elevation | null {
  const r = rawSchema.safeParse(json);
  if (!r.success) return null;
  const byId = new Map(all.map((i) => [i.id, i]));
  const allowedAdds = new Set(elevateCandidates(outfit, all).map((i) => i.id));
  const inLook = new Set(outfit.items.map((x) => x.itemId));

  const seen = new Set<string>();
  const adds = r.data.add
    .filter((a) => allowedAdds.has(a.item_id) && !seen.has(a.item_id) && !!seen.add(a.item_id))
    .slice(0, MAX_ADDS)
    .map((a) => ({ itemId: a.item_id, reason: a.reason }));
  const removes = r.data.remove
    .filter((a) => inLook.has(a.item_id) && OWNED_ADDABLE.has(byId.get(a.item_id)?.category ?? ""))
    .map((a) => ({ itemId: a.item_id, reason: a.reason }));
  const missing = r.data.missing_items
    .filter((m) => m.name.trim())
    .slice(0, MAX_MISSING)
    .map((m) => ({ name: m.name.trim(), why: m.why, query: (m.search || m.name).trim() }));
  const adjustments = r.data.styling_adjustments.filter((x) => x.trim());
  const hairMakeup = r.data.hair_makeup.filter((x) => x.trim());

  if (!r.data.verdict && !adds.length && !removes.length && !adjustments.length && !missing.length) return null;
  return { verdict: r.data.verdict, adds, removes, adjustments, hairMakeup, missing, createdAt: now };
}

export async function elevateLook(
  cfg: GeminiConfig,
  outfit: Outfit,
  all: WardrobeItem[],
  opts: { preferences: string; hairMakeup: boolean; allowMissing?: boolean },
  fetchImpl?: typeof fetch,
): Promise<Elevation> {
  const byId = new Map(all.map((i) => [i.id, i]));
  const inLook = outfit.items.map((r) => byId.get(r.itemId)).filter((i): i is WardrobeItem => !!i);
  const candidates = elevateCandidates(outfit, all).slice(0, 80);
  const prompt = buildElevatePrompt(outfit, inLook, candidates, {
    preferences: opts.preferences,
    hairMakeup: opts.hairMakeup,
    allowMissing: opts.allowMissing ?? true,
  });
  const json = await generateJson(cfg, [{ text: prompt }], { fetchImpl });
  const el = parseElevation(json, outfit, all);
  if (!el) throw new Error("The stylist didn't return usable suggestions. Try again.");
  // a look the model didn't leave hair/makeup for stays free of it unless asked
  if (!opts.hairMakeup) el.hairMakeup = [];
  return el;
}

/** Puts a suggested owned piece on the look (no LLM). */
export const applyAdd = (outfit: Outfit, it: WardrobeItem): Outfit =>
  outfit.items.some((r) => r.itemId === it.id) ? outfit : addItem(outfit, it);

export const applyRemove = (outfit: Outfit, id: string): Outfit => removeItem(outfit, id);

const roleOf = (it: WardrobeItem) => (it.category === "accessory" ? it.subcategory || "accessory" : it.category);

export interface PreviewPlan {
  keep: OutfitItemRef[]; // stays in the look
  remove: OutfitItemRef[]; // in the look now, suggested off
  add: OutfitItemRef[]; // owned, suggested on
  missing: Elevation["missing"]; // not owned: shown as placeholders
}

/** What the look would become, split so the board can draw each group differently. Skips pieces that no longer exist. */
export function previewPlan(outfit: Outfit, el: Elevation, byId: Map<string, WardrobeItem>): PreviewPlan {
  const off = new Set(el.removes.map((r) => r.itemId));
  const inLook = new Set(outfit.items.map((r) => r.itemId));
  return {
    keep: outfit.items.filter((r) => !off.has(r.itemId)),
    remove: outfit.items.filter((r) => off.has(r.itemId)),
    add: el.adds
      .filter((a) => !inLook.has(a.itemId) && byId.has(a.itemId))
      .map((a) => ({ itemId: a.itemId, role: roleOf(byId.get(a.itemId)!) })),
    missing: el.missing,
  };
}

/** One tap: put on everything suggested, take off everything suggested off. */
export function applyAll(outfit: Outfit, el: Elevation, byId: Map<string, WardrobeItem>): Outfit {
  let o = outfit;
  for (const a of el.adds) {
    const it = byId.get(a.itemId);
    if (it) o = applyAdd(o, it);
  }
  for (const r of el.removes) if (o.items.some((x) => x.itemId === r.itemId)) o = applyRemove(o, r.itemId);
  return o;
}
