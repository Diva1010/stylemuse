import type { Lens } from "../types";
import { generateGrounded, groundingHint, parseTagged, type Source } from "./grounded";
import type { GeminiConfig } from "./gemini";
import { CATEGORIES, type Category } from "../types";

export interface Trend {
  name: string;
  what: string;
  howToWear: string;
  lookFor: string;
  /** The outfit that shows the trend, 3 to 5 pieces; absent in reports saved before v0.29. */
  pieces?: { category: Category; label: string }[];
  /** Words to search a photo of the look with. */
  photo?: string;
}
export interface TrendReport {
  /** Whose fashion it was asked for; absent in reports saved before v0.33 (= everything). */
  lens?: Lens;
  trends: Trend[];
  sources: Source[];
  createdAt: number;
  key: string;
}

export const MAX_TRENDS = 5;

const LENS_LINE: Record<Lens, string> = {
  women: "Report trends in WOMEN'S fashion only.",
  men: "Report trends in MEN'S fashion only.",
  neutral: "Report trends in gender-neutral, unisex fashion: pieces anyone can wear.",
  all: "",
};

export function buildTrendPrompt(opts: { monthYear: string; place: string; aesthetics: string[]; lens?: Lens }): string {
  return `Use Google Search to find what is currently fashionable for everyday clothing, as of ${opts.monthYear}${opts.place ? `, for someone living in or near ${opts.place}` : ""}.
${opts.aesthetics.length ? `Their taste: ${opts.aesthetics.join(", ")}. Prefer trends that fit it, but include what is genuinely current.` : ""}
Rules:
${opts.lens && LENS_LINE[opts.lens] ? `- ${LENS_LINE[opts.lens]}\n` : ""}- Only report trends that your search results support. If the results are thin or conflicting, return fewer trends. Do not invent trends.
- Keep it practical: pieces and combinations a person can wear with basics they likely already own.
- No brand names, prices or product links.
Reply with at most ${MAX_TRENDS} lines and nothing else, each exactly in this form:
TREND: short name (1 to 3 words, e.g. "Relaxed Denim") | what it is in one sentence | how to wear it with simple basics | what to look for in a wardrobe (e.g. "a cropped trench, wide-leg trousers") | the outfit as 3 to 5 pieces separated by semicolons, each as category: piece, category being one of top, bottom, dress, outerwear, shoes, accessory, the first piece being the one the trend is about (e.g. "bottom: wide-leg jeans; top: fitted tee; shoes: white sneakers") | 3 to 5 words to search a photo of the look`;
}

export function parseTrends(text: string): Trend[] {
  return parseTagged(text, "TREND")
    .filter((c) => c[0] && c[1])
    .slice(0, MAX_TRENDS)
    .map((c) => {
      const t: Trend = { name: c[0].slice(0, 60), what: c[1].slice(0, 240), howToWear: (c[2] ?? "").slice(0, 240), lookFor: (c[3] ?? "").slice(0, 160) };
      const pieces = parsePieces(c[4] ?? "");
      if (pieces.length >= 2) t.pieces = pieces;
      if (c[5]) t.photo = c[5].slice(0, 60);
      return t;
    });
}

/** "bottom: wide-leg jeans; top: fitted tee" -> pieces; a piece with an unknown category is dropped. */
export function parsePieces(text: string): { category: Category; label: string }[] {
  const out: { category: Category; label: string }[] = [];
  for (const part of text.split(/[;]/)) {
    const m = part.match(/^\s*([a-z]+)\s*:\s*(.+)$/i);
    if (!m) continue;
    const category = m[1].toLowerCase() as Category;
    const label = m[2].trim().replace(/\.$/, "").slice(0, 40);
    if ((CATEGORIES as readonly string[]).includes(category) && category !== "other" && label) out.push({ category, label });
  }
  return out.slice(0, 5);
}

export async function fetchTrends(cfg: GeminiConfig, opts: { monthYear: string; place: string; aesthetics: string[]; lens?: Lens }, fetchImpl?: typeof fetch): Promise<TrendReport> {
  let res;
  try {
    res = await generateGrounded(cfg, buildTrendPrompt(opts), fetchImpl);
  } catch (e) {
    throw new Error(groundingHint((e as Error).message));
  }
  const trends = parseTrends(res.text);
  if (trends.length === 0) throw new Error("Search found no clear trends this time, or the reply wasn't in a readable form. Try again later.");
  // Trends without a single supporting source are shown, but the page says so.
  return { lens: opts.lens ?? "all", trends, sources: res.sources, createdAt: Date.now(), key: `${opts.monthYear}|${opts.place}|${opts.aesthetics.join(",")}` };
}
