import { z } from "zod";
import { generateJson, type GeminiConfig } from "./gemini";
import { uid } from "./util";
import { CORE_CATEGORIES, daysBetween } from "./wear";
import type { Outfit, OutfitItemRef, WardrobeItem } from "../types";
import { layeringProblem } from "./layering";

export interface StyleContext {
  request: string;
  presets: string[];
  occasion: string;
  weather: string; // human summary or ""
  preferences: string;
  count: number;
  pinnedItemId?: string;
  allowIncomplete?: boolean;
  feedback?: { liked: string[]; disliked: string[] };
  avoid?: string[]; // exact combinations not to repeat
  wear?: {
    recentIds: string[];
    neglectedIds: string[];
    combos?: string[][];
    lastWorn?: Record<string, string>; // item id -> YYYY-MM-DD
    today?: string;
    hard?: { recentCoreIds: string[] }; // hard rotation: these tops/bottoms/dresses are taken out of the pool when possible
  }; // wear history hints (rotation)
}

/* ---------- wear history ---------- */

const CORE = CORE_CATEGORIES;
const coreKey = (ids: string[], byId: Map<string, WardrobeItem>) =>
  ids.filter((id) => CORE.has(byId.get(id)?.category ?? "")).sort().join("|");

/** True if these pieces form the same look (same tops/bottoms/dress) as one already worn. Shoes, outerwear and accessories are ignored. */
export function repeatsWornLook(ids: string[], worn: string[][] | undefined, byId: Map<string, WardrobeItem>): boolean {
  const key = coreKey(ids, byId);
  if (!key) return false;
  return (worn ?? []).some((w) => coreKey(w, byId) === key);
}

const REPEAT_PROBLEM = "Repeats a look the user already wore recently";

/* ---------- feedback ---------- */

export function describeCombo(o: Outfit, byId: Map<string, WardrobeItem>): string {
  return o.items
    .map((r) => byId.get(r.itemId)?.name)
    .filter(Boolean)
    .join(" + ");
}

/**
 * `liked` = looks the user already has (👍, saved or favourite, unless disliked); the prompt uses them as combinations to
 * move AWAY from, not as a taste to imitate. `disliked` = rejected looks. Most recent first, capped per side.
 */
export function feedbackSummary(outfits: Outfit[], byId: Map<string, WardrobeItem>, perSide = 6) {
  const recent = [...outfits].sort((a, b) => b.createdAt - a.createdAt);
  const line = (o: Outfit) => {
    const combo = describeCombo(o, byId);
    return combo ? `${o.name}: ${combo}` : "";
  };
  const liked = recent
    .filter((o) => o.feedback === "like" || ((o.saved || o.favourite) && o.feedback !== "dislike"))
    .map(line)
    .filter(Boolean)
    .slice(0, perSide);
  const disliked = recent
    .filter((o) => o.feedback === "dislike")
    .map(line)
    .filter(Boolean)
    .slice(0, perSide);
  return { liked, disliked };
}

/* ---------- manual outfit edits (no LLM) ---------- */

export function swapCandidates(outfit: Outfit, itemId: string, all: WardrobeItem[]): WardrobeItem[] {
  const cur = all.find((i) => i.id === itemId);
  const inOutfit = new Set(outfit.items.map((r) => r.itemId));
  return all.filter((i) => !inOutfit.has(i.id) && (!cur || i.category === cur.category));
}

export function addableItems(outfit: Outfit, all: WardrobeItem[]): WardrobeItem[] {
  const inOutfit = new Set(outfit.items.map((r) => r.itemId));
  return all.filter((i) => !inOutfit.has(i.id) && (i.category === "accessory" || i.category === "outerwear"));
}

const roleFor = (it: WardrobeItem, fallback = "") =>
  it.category === "accessory" ? fallback || it.subcategory || "accessory" : it.category;

export function swapItem(outfit: Outfit, oldId: string, next: WardrobeItem): Outfit {
  return {
    ...outfit,
    items: outfit.items.map((r) => (r.itemId === oldId ? { itemId: next.id, role: roleFor(next, r.role) } : r)),
    stale: true,
  };
}

export function removeItem(outfit: Outfit, id: string): Outfit {
  return { ...outfit, items: outfit.items.filter((r) => r.itemId !== id), stale: true };
}

export function addItem(outfit: Outfit, it: WardrobeItem): Outfit {
  return { ...outfit, items: [...outfit.items, { itemId: it.id, role: roleFor(it) }], stale: true };
}

const refreshSchema = z.object({
  why_it_works: z.string().catch(""),
  styling_instructions: z.array(z.string()).catch([]),
  accessory_note: z.string().catch(""),
});

/** Rewrites the explanation after the user swapped pieces. */
export async function refreshNotes(
  cfg: GeminiConfig,
  outfit: Outfit,
  byId: Map<string, WardrobeItem>,
  fetchImpl?: typeof fetch,
): Promise<Pick<Outfit, "whyItWorks" | "stylingInstructions" | "accessoryNote">> {
  const lines = outfit.items
    .map((r) => byId.get(r.itemId))
    .filter((i): i is WardrobeItem => !!i)
    .map(itemLine)
    .join("\n");
  const prompt = `REFRESH NOTES. You are an expert personal stylist. The user adjusted this outfit by hand. Rewrite the explanation for exactly the items below. Mention only these items.
LOOK: ${outfit.name} (${outfit.aesthetic}${outfit.occasion ? ", " + outfit.occasion : ""})
ITEMS:
${lines}
Return JSON only: {"why_it_works":"2-4 sentences on colour, silhouette and aesthetic","styling_instructions":["practical tips"],"accessory_note":"how the accessories contribute, or empty"}`;
  const json = await generateJson(cfg, [{ text: prompt }], { fetchImpl });
  const r = refreshSchema.safeParse(json);
  if (!r.success || !r.data.why_it_works) throw new Error("Couldn't refresh the notes. Try again.");
  return {
    whyItWorks: r.data.why_it_works,
    stylingInstructions: r.data.styling_instructions,
    accessoryNote: r.data.accessory_note,
  };
}

const reinterpretSchema = z.object({
  name: z.string().catch(""),
  why_it_works: z.string().catch(""),
  styling_instructions: z.array(z.string()).catch([]),
  accessory_note: z.string().catch(""),
  optional_additions: z.array(z.string()).catch([]),
});

/** The same pieces styled as a different aesthetic: a new look with the same items and rewritten notes (one model call). */
export async function reinterpretLook(
  cfg: GeminiConfig,
  outfit: Outfit,
  byId: Map<string, WardrobeItem>,
  aesthetic: string,
  fetchImpl?: typeof fetch,
): Promise<Outfit> {
  const lines = outfit.items
    .map((r) => byId.get(r.itemId))
    .filter((i): i is WardrobeItem => !!i)
    .map(itemLine)
    .join("\n");
  const prompt = `RESTYLE. You are an expert personal stylist. Style EXACTLY these pieces, no others from the wardrobe, as a ${aesthetic} look: how to wear, fold, layer and accessorise them to read as ${aesthetic}. Mention only these items.
ORIGINAL LOOK: ${outfit.name} (${outfit.aesthetic}${outfit.occasion ? ", " + outfit.occasion : ""})
ITEMS:
${lines}
Return JSON only: {"name":"a short look name in the ${aesthetic} mood","why_it_works":"2-3 short sentences","styling_instructions":["2-4 short practical tips"],"accessory_note":"one sentence or empty","optional_additions":["up to 3 accessories NOT in the list above that would complete this version"]}`;
  const json = await generateJson(cfg, [{ text: prompt }], { fetchImpl });
  const r = reinterpretSchema.safeParse(json);
  if (!r.success || !r.data.why_it_works) throw new Error(`Couldn't style this as ${aesthetic}. Try again.`);
  return {
    ...outfit,
    id: crypto.randomUUID(),
    name: r.data.name || `${aesthetic} ${outfit.name}`,
    aesthetic,
    whyItWorks: r.data.why_it_works,
    stylingInstructions: r.data.styling_instructions,
    accessoryNote: r.data.accessory_note,
    optionalAdditions: r.data.optional_additions,
    warnings: [],
    saved: false,
    feedback: null,
    notes: "",
    elevation: undefined,
    collectionIds: undefined,
    stale: false,
    request: `${aesthetic} take on ${outfit.name}`,
    createdAt: Date.now(),
  };
}

/* ---------- retrieval ---------- */

export function itemLine(it: WardrobeItem): string {
  const bits = [
    `id=${it.id}`,
    it.name,
    `${it.category}${it.subcategory ? "/" + it.subcategory : ""}`,
    `colours: ${it.colours.join("+") || "?"}`,
    it.pattern && it.pattern !== "solid" ? `pattern: ${it.pattern}` : "",
    it.material ? `material: ${it.material}` : "",
    it.fit ? `fit: ${it.fit}` : "",
    it.silhouette ? `silhouette: ${it.silhouette}` : "",
    it.styleTags.length ? `style: ${it.styleTags.join(",")}` : "",
    it.seasonTags.length ? `season: ${it.seasonTags.join(",")}` : "",
    it.occasionTags.length ? `occasion: ${it.occasionTags.join(",")}` : "",
    it.tags?.length ? `tags: ${it.tags.join(",")}` : "",
    it.favourite ? "favourite" : "",
    it.notes ? `notes: ${it.notes}` : "",
  ];
  return bits.filter(Boolean).join(" | ");
}

/**
 * Plain tag-overlap scoring. Wardrobes up to `cap` items are sent whole; larger ones are
 * trimmed, always keeping the pinned item, shoes and accessories.
 */
export function selectCandidates(items: WardrobeItem[], ctx: StyleContext, cap = 150): WardrobeItem[] {
  if (items.length <= cap) return items;
  const wanted = new Set(
    [...ctx.presets, ctx.occasion, ...ctx.request.toLowerCase().split(/\W+/)]
      .map((x) => x.trim().toLowerCase())
      .filter((x) => x.length > 2),
  );
  const score = (it: WardrobeItem) => {
    let sc = it.favourite ? 1 : 0;
    for (const t of [...it.styleTags, ...it.occasionTags, ...it.seasonTags]) if (wanted.has(t)) sc += 2;
    return sc;
  };
  const keep = new Set<string>();
  if (ctx.pinnedItemId) keep.add(ctx.pinnedItemId);
  for (const it of items) if (it.category === "shoes" || it.category === "accessory") keep.add(it.id);
  const rest = items.filter((i) => !keep.has(i.id)).sort((a, b) => score(b) - score(a));
  for (const it of rest) {
    if (keep.size >= cap) break;
    keep.add(it.id);
  }
  return items.filter((i) => keep.has(i.id));
}

/* ---------- parsing + validation ---------- */

const s = z.string().catch("");
const rawOutfit = z.object({
  name: s,
  aesthetic: s,
  occasion: s,
  items: z.array(z.object({ item_id: z.string(), role: s })).catch([]),
  why_it_works: s,
  styling_instructions: z.array(z.string()).catch([]),
  accessory_note: s,
  optional_additions: z.array(z.string()).catch([]),
});
const rawResponse = z.object({ outfits: z.array(rawOutfit) });

export type RawOutfit = z.infer<typeof rawOutfit>;

export function parseOutfits(json: unknown): RawOutfit[] {
  const r = rawResponse.safeParse(json);
  return r.success ? r.data.outfits : [];
}

export interface Checked {
  items: OutfitItemRef[];
  problems: string[];
}

export function checkOutfit(
  raw: RawOutfit,
  byId: Map<string, WardrobeItem>,
  ctx: Pick<StyleContext, "allowIncomplete" | "pinnedItemId" | "wear">,
): Checked {
  const problems: string[] = [];
  const seen = new Set<string>();
  const items: OutfitItemRef[] = [];
  for (const ref of raw.items) {
    const it = byId.get(ref.item_id);
    if (!it) {
      problems.push(`Unknown item id "${ref.item_id}" (not in the wardrobe)`);
      continue;
    }
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    items.push({ itemId: it.id, role: it.category === "accessory" ? ref.role || "accessory" : it.category });
  }
  const cats = items.map((r) => byId.get(r.itemId)!.category);
  const n = (c: string) => cats.filter((x) => x === c).length;
  if (!ctx.allowIncomplete) {
    if (!(n("dress") >= 1 || (n("top") >= 1 && n("bottom") >= 1))) problems.push("Outfit needs a dress, or a top and a bottom");
    if (n("shoes") < 1) problems.push("Outfit needs shoes");
  }
  if (n("bottom") > 1) problems.push("More than one bottom");
  if (n("shoes") > 1) problems.push("More than one pair of shoes");
  if (n("dress") >= 1 && n("bottom") >= 1) problems.push("A dress and a bottom were combined");
  for (const d of items.map((r) => byId.get(r.itemId)!).filter((x) => x.category === "dress")) {
    for (const t of items.map((r) => byId.get(r.itemId)!).filter((x) => x.category === "top")) {
      const lp = layeringProblem(t, d);
      if (lp) problems.push(lp);
    }
  }
  if (ctx.pinnedItemId && !seen.has(ctx.pinnedItemId)) problems.push("Outfit must include the selected item");
  if (repeatsWornLook([...seen], ctx.wear?.combos, byId)) problems.push(REPEAT_PROBLEM);
  return { items, problems };
}

/* ---------- prompting ---------- */

export function buildPrompt(ctx: StyleContext, candidates: WardrobeItem[], fixes: string[] = []): string {
  const lines = candidates.map(itemLine).join("\n");
  const pinned = ctx.pinnedItemId ? candidates.find((c) => c.id === ctx.pinnedItemId) : undefined;
  const fb = ctx.feedback;
  const inList = new Set(candidates.map((c) => c.id));
  const named = (ids: string[] | undefined) =>
    (ids ?? [])
      .filter((id) => inList.has(id) && id !== ctx.pinnedItemId)
      .map((id) => {
        const last = ctx.wear?.lastWorn?.[id];
        const ago = last && ctx.wear?.today ? `, worn ${daysBetween(last, ctx.wear.today) || "today"}${daysBetween(last, ctx.wear.today) ? " days ago" : ""}` : "";
        return `${candidates.find((c) => c.id === id)!.name} (id=${id}${ago})`;
      })
      .slice(0, 30);
  const recentWorn = named(ctx.wear?.recentIds);
  const neglected = named(ctx.wear?.neglectedIds);
  const wornLooks = (ctx.wear?.combos ?? [])
    .map((ids) => ids.filter((id) => inList.has(id)).map((id) => candidates.find((c) => c.id === id)!.name))
    .filter((names) => names.length >= 2)
    .map((names) => names.join(" + "))
    .slice(0, 8);
  const extra = [
    wornLooks.length ? `LOOKS ALREADY WORN RECENTLY (never suggest the same top/bottom/dress combination again):\n- ${wornLooks.join("\n- ")}` : "",
    recentWorn.length ? `RECENTLY WORN (avoid these unless nothing else works; prefer the ones worn longest ago; a soft preference, not a ban):\n- ${recentWorn.join("\n- ")}` : "",
    neglected.length ? `NOT WORN IN A WHILE (use some of these when they genuinely suit the look; do not force a bad match):\n- ${neglected.join("\n- ")}` : "",
    fb?.liked.length ? `LOOKS THE USER ALREADY HAS (they know these work; do not repeat them or their top/bottom pairings, show something new):\n- ${fb.liked.join("\n- ")}` : "",
    fb?.disliked.length ? `LOOKS THE USER REJECTED (never suggest these combinations or close variants):\n- ${fb.disliked.join("\n- ")}` : "",
    ctx.avoid?.length ? `DO NOT REPEAT THESE EXACT COMBINATIONS:\n- ${ctx.avoid.join("\n- ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return `You are an expert personal stylist. Build complete outfits using ONLY the wardrobe items listed below (the user's own clothes).

REQUEST: ${ctx.request || "(none; use the style and occasion below)"}
STYLE / AESTHETIC: ${ctx.presets.length ? ctx.presets.join(" + ") : "stylist's choice"}
OCCASION: ${ctx.occasion || "unspecified"}
WEATHER: ${ctx.weather || "unknown / not provided"}
USER PREFERENCES: ${ctx.preferences || "none"}
${pinned ? `MUST INCLUDE: ${pinned.name} (id=${pinned.id}) in every outfit.\n` : ""}HOW MANY OUTFITS: ${ctx.count}. They must be genuinely distinct looks (different key pieces and mood), not one swapped accessory.
${extra ? "\n" + extra + "\n" : ""}
RULES
- Use only item ids that appear in the list. Never invent items. Copy ids exactly.
- A complete outfit has: a dress, or a top + a bottom; plus shoes. Add outerwear when weather or style calls for it. Add accessories (bag, jewellery, belt, scarf, etc.) from the list when they improve the look.${ctx.allowIncomplete ? " (The user allows incomplete outfits.)" : ""}
- Your job is to widen what the user can do with their clothes, not to repeat what they already wear. Prefer pairings, layers and proportions they may not have tried, as long as they genuinely work.
- LAYERING: a top may only go with a dress as a layer. Over a dress it must be loose, oversized, cropped or open (shirt, cardigan, oversized knit); a fitted or tight top NEVER goes over a fitted dress. Under a dress it must be a thin fitted layer and the dress must be sleeveless, strappy, pinafore or slip. Check each piece's "fit" in the list. If you combine a top with a dress, say which way it layers in the styling instructions.
- Consider colour harmony, proportions and silhouette balance, layering, texture, formality, weather and comfort.
- Anything the user does not own goes ONLY in "optional_additions" as short suggestions. Never put non-owned pieces in "items".
${fixes.length ? `\nYOUR PREVIOUS ATTEMPT HAD PROBLEMS. FIX THEM:\n- ${fixes.join("\n- ")}\n` : ""}
WARDROBE (one item per line):
${lines}

Return JSON only, exactly this shape:
{"outfits":[{"name":"short look name","aesthetic":"e.g. minimalist chic","occasion":"e.g. dinner","items":[{"item_id":"<id>","role":"top|bottom|dress|outerwear|shoes|bag|jewellery|belt|scarf|accessory"}],"why_it_works":"2-4 sentences on colour, silhouette and aesthetic","styling_instructions":["practical tips: tuck, roll sleeves, layer, belt, etc."],"accessory_note":"how the accessories contribute (or empty)","optional_additions":["optional pieces not owned, or empty array"]}]}`;
}

/* ---------- orchestration ---------- */

export function wardrobeIsStylable(items: WardrobeItem[]): string | null {
  const has = (c: string) => items.some((i) => i.category === c);
  if (items.length < 3) return "Add at least a few items first (a top, a bottom or dress, and shoes).";
  if (!has("dress") && !(has("top") && has("bottom"))) return "You need a dress, or at least one top and one bottom, to build outfits.";
  return null;
}

export class NoOutfitsError extends Error {}

/**
 * Hard rotation: first build looks only from tops/bottoms/dresses not worn in the window. If that can't fill the
 * requested count (small wardrobe), top up from the whole wardrobe and label what was reused.
 */
export async function generateOutfits(
  cfg: GeminiConfig,
  allItems: WardrobeItem[],
  ctx: StyleContext,
  fetchImpl?: typeof fetch,
): Promise<Outfit[]> {
  const hard = ctx.wear?.hard;
  if (!hard) return generateOnce(cfg, allItems, ctx, fetchImpl);

  const stale = new Set(hard.recentCoreIds);
  const fresh = allItems.filter((i) => !stale.has(i.id) || i.id === ctx.pinnedItemId || !CORE_CATEGORIES.has(i.category));
  let out: Outfit[] = [];
  if (stale.size > 0 && wardrobeIsStylable(fresh) === null) {
    try {
      out = await generateOnce(cfg, fresh, { ...ctx, wear: { ...ctx.wear!, hard: undefined } }, fetchImpl);
    } catch (e) {
      if (!(e instanceof NoOutfitsError)) throw e;
    }
  } else if (stale.size === 0) {
    return generateOnce(cfg, allItems, { ...ctx, wear: { ...ctx.wear!, hard: undefined } }, fetchImpl);
  }
  if (out.length >= ctx.count) return out;

  const byId = new Map(allItems.map((i) => [i.id, i]));
  const need = ctx.count - out.length;
  let extra: Outfit[] = [];
  try {
    extra = await generateOnce(
      cfg,
      allItems,
      {
        ...ctx,
        count: need,
        avoid: [...(ctx.avoid ?? []), ...out.map((o) => describeCombo(o, byId))],
        request: `${ctx.request ? ctx.request + ". " : ""}Not enough unworn pieces for every look: reuse the pieces worn longest ago.`,
        wear: { ...ctx.wear!, hard: undefined },
      },
      fetchImpl,
    );
  } catch (e) {
    if (!(e instanceof NoOutfitsError) || out.length === 0) throw e;
  }
  for (const o of extra) {
    const reused = o.items
      .map((r) => byId.get(r.itemId))
      .filter((it): it is WardrobeItem => !!it && stale.has(it.id) && it.id !== ctx.pinnedItemId)
      .map((it) => {
        const last = ctx.wear?.lastWorn?.[it.id];
        const d = last && ctx.wear?.today ? daysBetween(last, ctx.wear.today) : null;
        return d === null ? it.name : `${it.name} (worn ${d === 0 ? "today" : d === 1 ? "yesterday" : d + " days ago"})`;
      });
    if (reused.length) o.warnings = [...o.warnings, `Reuses ${reused.join(", ")}: not enough unworn pieces`];
  }
  return [...out, ...extra];
}

async function generateOnce(
  cfg: GeminiConfig,
  allItems: WardrobeItem[],
  ctx: StyleContext,
  fetchImpl?: typeof fetch,
): Promise<Outfit[]> {
  const blocker = wardrobeIsStylable(allItems);
  if (blocker && !ctx.allowIncomplete) throw new Error(blocker);

  const candidates = selectCandidates(allItems, ctx);
  const byId = new Map(candidates.map((c) => [c.id, c]));

  let fixes: string[] = [];
  let best: { raw: RawOutfit; checked: Checked }[] = [];

  for (let attempt = 0; attempt < 2; attempt++) {
    const json = await generateJson(cfg, [{ text: buildPrompt(ctx, candidates, fixes) }], { fetchImpl });
    const raws = parseOutfits(json).slice(0, Math.max(ctx.count, 1));
    best = raws.map((raw) => ({ raw, checked: checkOutfit(raw, byId, ctx) }));
    const hasProblems = best.some((b) => b.checked.problems.length > 0) || best.length === 0;
    if (!hasProblems) break;
    fixes = best.length
      ? best.flatMap((b, i) => b.checked.problems.map((p) => `Outfit ${i + 1} ("${b.raw.name}"): ${p}`))
      : ["The response had no valid outfits array"];
  }

  // A look that repeats something already worn is dropped when there are other options; kept (with a warning) if it is all we have.
  const fresh = best.filter((b) => !b.checked.problems.includes(REPEAT_PROBLEM) && b.checked.items.length > 0);
  if (fresh.length > 0) best = fresh;

  const now = Date.now();
  const out: Outfit[] = [];
  for (const { raw, checked } of best) {
    if (checked.items.length === 0) continue;
    out.push({
      id: uid(),
      name: raw.name || "Untitled look",
      aesthetic: raw.aesthetic,
      occasion: raw.occasion || ctx.occasion,
      items: checked.items,
      whyItWorks: raw.why_it_works,
      stylingInstructions: raw.styling_instructions,
      accessoryNote: raw.accessory_note,
      optionalAdditions: raw.optional_additions,
      warnings: checked.problems,
      saved: false,
      feedback: null,
      notes: "",
      request: ctx.request,
      createdAt: now,
    });
  }
  if (out.length === 0) {
    const detail = best.length === 0 ? "Gemini returned no looks at all" : "none of the pieces it chose could be matched to your wardrobe";
    throw new NoOutfitsError(`The stylist did not return any usable outfits (${detail}). Try rephrasing the request.`);
  }
  return out;
}
