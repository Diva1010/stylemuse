import { z } from "zod";
import { db, uid } from "../db";
import { generateJson, type GeminiConfig } from "./gemini";
import { normaliseCategory } from "./classify";
import { boxToRect, normaliseBox } from "./scan";
import { cropFiles } from "./image";
import { newItemFrom, processFile } from "./pipeline";
import { itemLine } from "./stylist";
import { localDate } from "./wear";
import type { Category, Outfit, WardrobeItem, WearLog } from "../types";

export type Confidence = "high" | "medium" | "low";
export interface PhotoMatch {
  itemId: string;
  confidence: Confidence;
  seen: string; // what the model says it saw
}
export interface PhotoUnmatched {
  description: string;
  category: Category;
  /** Where the piece is in the photo, [ymin,xmin,ymax,xmax] on a 0..1000 scale (absent when the model couldn't place it). */
  box?: [number, number, number, number];
}
export interface PhotoResult {
  matches: PhotoMatch[];
  unmatched: PhotoUnmatched[];
  dropped: string[]; // what the checks removed, in words
}

const MAX_LINES = 400;
const RANK: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };
const ONE_ONLY = new Set<Category>(["bottom", "dress"]); // you only wear one of these at a time
const MAX_SHOES = 1;

export function buildPhotoPrompt(items: WardrobeItem[]): string {
  return `OUTFIT PHOTO MATCHING. The photo shows an outfit (worn by a person, or laid out). Work out which of the user's own wardrobe pieces appear in it.

RULES
- "matches": only pieces you can actually see, with item_id copied exactly from the list. Match on garment type, colour and pattern. If a piece is hidden (cropped out, covered) leave it out. Never guess to fill gaps.
- "confidence": high = clearly the same piece; medium = same type and colour but you can't be sure it's that exact one; low = a plausible guess.
- "seen": a few words on what you saw (e.g. "cream knit sweater").
- "not_in_wardrobe": visible garments, shoes or accessories that match NOTHING in the list. Short description, a category (top, bottom, dress, outerwear, shoes, accessory, other) and "box_2d": its bounding box [ymin, xmin, ymax, xmax] as integers 0 to 1000 (fractions of image height and width); leave box_2d out if you can't place the piece. At most 6.
- You can match a layered top under outerwear, but only one bottom or dress and one pair of shoes.

WARDROBE (one item per line):
${items.slice(0, MAX_LINES).map(itemLine).join("\n")}

Return JSON only: {"matches":[{"item_id":"<id>","confidence":"high","seen":"..."}],"not_in_wardrobe":[{"description":"...","category":"top","box_2d":[0,0,1000,1000]}]}`;
}

const rawSchema = z.object({
  matches: z.array(z.unknown()).catch([]),
  not_in_wardrobe: z.array(z.unknown()).catch([]),
});
const rawMatch = z.object({ item_id: z.string(), confidence: z.string().catch("low"), seen: z.string().catch("") });
const rawMissing = z.object({ description: z.string(), category: z.string().catch("other"), box_2d: z.unknown().optional() });

const conf = (c: string): Confidence => (c.toLowerCase().startsWith("h") ? "high" : c.toLowerCase().startsWith("m") ? "medium" : "low");

/** Validates the model's answer against the wardrobe: real ids only, no repeats, one bottom/dress and one pair of shoes. */
export function parsePhotoMatches(json: unknown, byId: Map<string, WardrobeItem>): PhotoResult {
  const r = rawSchema.safeParse(json);
  const dropped: string[] = [];
  if (!r.success) return { matches: [], unmatched: [], dropped };
  const seenIds = new Set<string>();
  let cands: PhotoMatch[] = [];
  for (const m of r.data.matches) {
    const p = rawMatch.safeParse(m);
    if (!p.success) continue;
    if (!byId.has(p.data.item_id)) {
      dropped.push(`ignored an id that isn't in your wardrobe (${p.data.seen || "unnamed"})`);
      continue;
    }
    if (seenIds.has(p.data.item_id)) continue;
    seenIds.add(p.data.item_id);
    cands.push({ itemId: p.data.item_id, confidence: conf(p.data.confidence), seen: p.data.seen.trim().slice(0, 60) });
  }
  // keep the most confident of the pieces you can only wear one of
  cands = [...cands].sort((a, b) => RANK[b.confidence] - RANK[a.confidence]);
  const used: Record<string, number> = {};
  const kept: PhotoMatch[] = [];
  for (const m of cands) {
    const cat = byId.get(m.itemId)!.category;
    const cap = ONE_ONLY.has(cat) ? 1 : cat === "shoes" ? MAX_SHOES : Infinity;
    used[cat] = (used[cat] ?? 0) + 1;
    if (used[cat] > cap) dropped.push(`dropped a second ${cat}: ${byId.get(m.itemId)!.name}`);
    else kept.push(m);
  }
  const unmatched: PhotoUnmatched[] = [];
  for (const u of r.data.not_in_wardrobe) {
    const p = rawMissing.safeParse(u);
    if (!p.success || !p.data.description.trim()) continue;
    const box = normaliseBox(p.data.box_2d);
    unmatched.push({ description: p.data.description.trim().slice(0, 80), category: normaliseCategory(p.data.category), ...(box ? { box } : {}) });
    if (unmatched.length >= 6) break;
  }
  return { matches: kept, unmatched, dropped };
}

export async function matchOutfitPhoto(cfg: GeminiConfig, items: WardrobeItem[], b64Jpeg: string, fetchImpl?: typeof fetch): Promise<PhotoResult> {
  if (items.length === 0) throw new Error("Add some clothes to your wardrobe first, so there is something to match against.");
  const json = await generateJson(cfg, [{ text: buildPhotoPrompt(items) }, { inline_data: { mime_type: "image/jpeg", data: b64Jpeg } }], { fetchImpl, temperature: 0.1 });
  return parsePhotoMatches(json, new Map(items.map((i) => [i.id, i])));
}

/** Pre-ticked matches: the sure ones. Low-confidence guesses are shown but unticked. */
export const preselected = (m: PhotoMatch[]): string[] => m.filter((x) => x.confidence !== "low").map((x) => x.itemId);

/**
 * Logs the pieces as worn on `date`. With `asLook` a saved look is created too and the wear is attached to it.
 * Returns null when exactly this set of pieces is already logged that day.
 */
export async function logWornPieces(
  ids: string[],
  items: Map<string, WardrobeItem>,
  opts: { date?: string; asLook: boolean; name?: string },
): Promise<{ log: WearLog; outfit?: Outfit } | null> {
  const date = opts.date ?? localDate();
  const chosen = [...new Set(ids)].filter((id) => items.has(id));
  if (!chosen.length) return null;
  const key = [...chosen].sort().join("|");
  const todays = await db.wears.where("date").equals(date).toArray();
  if (todays.some((w) => [...new Set(w.itemIds)].sort().join("|") === key)) return null;
  let outfit: Outfit | undefined;
  if (opts.asLook) {
    outfit = {
      id: uid(),
      name: (opts.name || `Worn ${date}`).trim().slice(0, 60),
      aesthetic: "",
      occasion: "",
      items: chosen.map((itemId) => ({ itemId, role: items.get(itemId)!.category })),
      whyItWorks: "",
      stylingInstructions: [],
      accessoryNote: "",
      optionalAdditions: [],
      warnings: [],
      saved: true,
      feedback: null,
      notes: "Logged from an outfit photo.",
      request: "outfit photo",
      createdAt: Date.now(),
    };
    await db.outfits.add(outfit);
  }
  const log: WearLog = { id: uid(), date, itemIds: chosen, ...(outfit ? { outfitId: outfit.id } : {}), createdAt: Date.now() };
  await db.wears.add(log);
  return { log, outfit };
}

const sentence = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/**
 * Cuts a piece the matcher couldn't find in the wardrobe out of the outfit photo and adds it as a new item.
 * Name and category come from the matcher's description; colours are read from the pixels. No further Gemini call.
 * The item is marked for review. `photo` is the full-resolution file and `size` its pixel size.
 */
export async function addUnmatchedPiece(
  photo: Blob,
  size: { width: number; height: number },
  piece: PhotoUnmatched,
  opts: { removeBg: boolean; bgModel: string; keepOriginal?: boolean },
): Promise<WardrobeItem> {
  if (!piece.box) throw new Error("The stylist couldn't tell where this piece is in the photo. Photograph it on its own in My Wardrobe → Add clothes.");
  const [file] = await cropFiles(photo, "outfit-photo", [boxToRect(piece.box, size.width, size.height)]);
  const p = await processFile(file, { removeBg: opts.removeBg, bgModel: opts.bgModel, keepOriginal: opts.keepOriginal });
  const item: WardrobeItem = {
    ...newItemFrom(p),
    name: sentence(piece.description).slice(0, 60),
    category: piece.category,
    notes: "Added from an outfit photo.",
  };
  await db.items.add(item);
  return item;
}
