// Gemini answers backed by Google Search ("grounding"). The reply is plain text (JSON mode can't be combined with tools),
// so callers ask for simple tagged lines and parse them leniently. Sources come from the response's grounding metadata.
import { generateJson, type GeminiConfig } from "./gemini";

export interface Source {
  title: string;
  url: string;
}

export const SEARCH_TOOL = [{ google_search: {} }];

/**
 * The search features (live trends, product options) can use their own model, in case search is allowed on one model but
 * not another. Blank = the main model. Note: on a free key Google currently offers no search on the models new keys can use.
 */
export const searchConfig = (s: { apiKey: string; model: string; searchModel?: string; requestIntervalMs: number }): GeminiConfig => ({
  apiKey: s.apiKey,
  model: s.searchModel?.trim() || s.model,
  requestIntervalMs: s.requestIntervalMs,
});

/** Web sources the model used, deduplicated by address, at most `max`. */
export function groundingSources(json: unknown, max = 6): Source[] {
  const chunks = (json as { candidates?: { groundingMetadata?: { groundingChunks?: unknown[] } }[] } | null)?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const c of chunks) {
    const web = (c as { web?: { uri?: unknown; title?: unknown } })?.web;
    const url = typeof web?.uri === "string" ? web.uri : "";
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({ url, title: (typeof web?.title === "string" && web.title.trim()) || new URL(url).hostname });
    if (out.length >= max) break;
  }
  return out;
}

export async function generateGrounded(cfg: GeminiConfig, prompt: string, fetchImpl?: typeof fetch): Promise<{ text: string; sources: Source[] }> {
  let sources: Source[] = [];
  const text = (await generateJson(cfg, [{ text: prompt }], {
    tools: SEARCH_TOOL,
    raw: true,
    temperature: 0.4,
    fetchImpl,
    onResponse: (j) => (sources = groundingSources(j)),
  })) as string;
  return { text, sources };
}

/** Lines like `TAG: a | b | c` → arrays of trimmed cells (markdown bullets/bold ignored). */
export function parseTagged(text: string, tag: string): string[][] {
  const re = new RegExp(`^\\W*${tag}\\s*:\\s*(.+)$`, "i");
  const rows: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.replace(/\*\*/g, "").match(re);
    if (m) rows.push(m[1].split("|").map((c) => c.trim()));
  }
  return rows;
}

/** Search tool errors are often model-support problems; say so plainly. */
export function groundingHint(message: string): string {
  // Search runs on its own quota. On free keys it is often unavailable even while normal calls work, so a 429 here
  // usually means "search isn't included in this plan", not "you used up today's requests".
  if (/\b429\b|quota|RESOURCE_EXHAUSTED/i.test(message))
    return `${message} Google Search has its own quota, separate from your other Gemini calls, and free keys often get none. Your other features are not affected. Search needs a key with billing enabled.`;
  return /search|ground|tool|not supported|INVALID_ARGUMENT/i.test(message)
    ? `${message} (Your Gemini model or plan may not allow Google Search. Try a different model in Settings.)`
    : message;
}
