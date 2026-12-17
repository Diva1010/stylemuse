import { z } from "zod";
import { generateJson, type GeminiConfig, type Part } from "./gemini";
import { CATEGORIES, type Category } from "../types";

export interface ClassifyInput {
  id: string;
  base64Jpeg: string;
}

const strArr = z.array(z.string()).catch([]);
const s = z.string().catch("");

const rawItem = z.object({
  image: z.coerce.number(),
  name: s,
  category: s,
  subcategory: s,
  pattern: s,
  material: s,
  fit: s,
  silhouette: s,
  colours: strArr,
  style_tags: strArr,
  season_tags: strArr,
  occasion_tags: strArr,
});

const rawResponse = z.object({ items: z.array(rawItem) });

export interface Classified {
  name: string;
  category: Category;
  subcategory: string;
  pattern: string;
  material: string;
  fit: string;
  silhouette: string;
  colours: string[];
  styleTags: string[];
  seasonTags: string[];
  occasionTags: string[];
}

const clean = (a: string[]) => [...new Set(a.map((x) => x.trim().toLowerCase()).filter(Boolean))].slice(0, 8);

export function normaliseCategory(v: string): Category {
  const x = v.trim().toLowerCase();
  if ((CATEGORIES as readonly string[]).includes(x)) return x as Category;
  if (/(shoe|boot|sneaker|heel|loafer|sandal|flat)/.test(x)) return "shoes";
  if (/(bag|belt|jewel|scarf|hat|watch|sunglass|accessor)/.test(x)) return "accessory";
  if (/(jacket|coat|blazer|cardigan|outer)/.test(x)) return "outerwear";
  if (/(dress|jumpsuit)/.test(x)) return "dress";
  if (/(jean|trouser|pant|skirt|short|legging|bottom)/.test(x)) return "bottom";
  if (/(shirt|tee|top|blouse|sweater|knit|hoodie|bodysuit|tank)/.test(x)) return "top";
  return "other";
}

export function parseClassification(json: unknown, count: number): (Classified | null)[] {
  const parsed = rawResponse.safeParse(json);
  const out: (Classified | null)[] = Array.from({ length: count }, () => null);
  if (!parsed.success) return out;
  for (const r of parsed.data.items) {
    const idx = r.image - 1;
    if (idx < 0 || idx >= count) continue;
    out[idx] = {
      name: r.name.trim() || r.subcategory.trim() || "Untitled item",
      category: normaliseCategory(r.category),
      subcategory: r.subcategory.trim().toLowerCase(),
      pattern: r.pattern.trim().toLowerCase() || "solid",
      material: r.material.trim().toLowerCase(),
      fit: r.fit.trim().toLowerCase(),
      silhouette: r.silhouette.trim().toLowerCase(),
      colours: clean(r.colours).slice(0, 3),
      styleTags: clean(r.style_tags),
      seasonTags: clean(r.season_tags),
      occasionTags: clean(r.occasion_tags),
    };
  }
  return out;
}

const PROMPT = `You are a fashion cataloguer. Each image below is ONE garment or accessory on a white background, numbered in order (Image 1, Image 2, ...).
For every image return attributes as JSON in this exact shape:
{"items":[{"image":1,"name":"short descriptive name e.g. 'Black satin midi skirt'","category":"top|bottom|dress|outerwear|shoes|accessory|other","subcategory":"e.g. t-shirt, blouse, sweater, jeans, trousers, skirt, blazer, coat, sneakers, boots, heels, loafers, bag, belt, necklace, scarf","pattern":"solid|striped|plaid|floral|graphic|...","material":"best visual guess or empty string if unsure","fit":"fitted|regular|relaxed|oversized|cropped|...","silhouette":"e.g. a-line, straight, wide-leg, boxy, bodycon","colours":["main colour first, max 3, plain names such as black, white, cream, navy, olive, burgundy, tan"],"style_tags":["up to 4 of: minimalist, classic, edgy, romantic, bohemian, sporty, vintage, streetwear, elegant, casual, preppy"],"season_tags":["spring|summer|autumn|winter"],"occasion_tags":["everyday|work|dinner|date|party|formal|travel|lounge|athletic"]}]}
Rules: one entry per image, same numbering. Colours: name the garment's TRUE colours as a person would see them in daylight. The photo may be dim or have yellow/warm lighting or a non-white background: correct for that and ignore the background; do not report a tint caused by the light. If an attribute cannot be determined from the image, use an empty string or empty array rather than guessing. Return JSON only.`;

export async function classifyBatch(
  cfg: GeminiConfig,
  inputs: ClassifyInput[],
  fetchImpl?: typeof fetch,
): Promise<(Classified | null)[]> {
  const parts: Part[] = [{ text: PROMPT }];
  inputs.forEach((inp, i) => {
    parts.push({ text: `Image ${i + 1}:` });
    parts.push({ inline_data: { mime_type: "image/jpeg", data: inp.base64Jpeg } });
  });
  const json = await generateJson(cfg, parts, { temperature: 0.2, fetchImpl });
  return parseClassification(json, inputs.length);
}


const FIT_PROMPT = `You are a fashion cataloguer. The image shows ONE garment. Describe how it fits on the body.
Return JSON only: {"fit":"fitted|regular|relaxed|loose|oversized|cropped","silhouette":"e.g. bodycon, a-line, straight, boxy, wide-leg, slip, sheath, wrap"}
Use "fitted" for anything snug or stretchy that follows the body (bodycon, slim, ribbed, close-fitting). Be strict: judge from the garment, not the hanger.`;

const rawFit = z.object({ fit: s, silhouette: s });

/** Reads just the fit and silhouette of one garment from its photo. Null when the answer was unusable. */
export async function detectFit(cfg: GeminiConfig, base64: string, mime: string, fetchImpl?: typeof fetch): Promise<{ fit: string; silhouette: string } | null> {
  const json = await generateJson(cfg, [{ text: FIT_PROMPT }, { inline_data: { mime_type: mime, data: base64 } }], { temperature: 0.1, fetchImpl });
  const r = rawFit.safeParse(json);
  if (!r.success) return null;
  const fit = r.data.fit.trim().toLowerCase();
  return fit ? { fit, silhouette: r.data.silhouette.trim().toLowerCase() } : null;
}
