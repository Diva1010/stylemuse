import { generateGrounded, groundingHint, parseTagged, type Source } from "./grounded";
import type { GeminiConfig } from "./gemini";

export type Tier = "budget" | "mid" | "premium";
export interface ShopOption {
  tier: Tier;
  name: string;
  store: string;
  price: string; // as stated in search results; never verified
  note: string;
}
export interface ShopResult {
  options: ShopOption[];
  sources: Source[];
  createdAt: number;
}

export const TIER_ORDER: Tier[] = ["budget", "mid", "premium"];

export function normaliseTier(s: string): Tier | null {
  const t = s.toLowerCase();
  if (/budget|cheap|low|afford|under/.test(t)) return "budget";
  if (/mid|moderate|medium/.test(t)) return "mid";
  if (/premium|high|luxury|splurge|invest/.test(t)) return "premium";
  return null;
}

export function buildShopPrompt(gap: { name: string; why: string; query: string }, opts: { budget: string; preferences: string }): string {
  return `The user's wardrobe is missing: "${gap.name}" (${gap.why}). Use Google Search to find real, currently sold examples they could consider.
${opts.budget ? `Budget note: ${opts.budget}.` : ""}${opts.preferences ? `\nStyle preferences: ${opts.preferences}` : ""}
Rules:
- Only list items that appear in your search results. Do not invent products, stores or prices. If you can't find any, reply with nothing at all.
- Give the price only as it appears in the results, with its currency; if no price is shown write "price not shown".
- At most 2 options per tier, at most 5 in total; fewer is better than weak ones.
- No affiliate or tracking links; do not put links in the lines.
Reply with lines only, each exactly in this form (tier is budget, mid or premium):
OPTION: tier | product name | store or brand | price as shown | one short reason it suits the gap`;
}

export function parseOptions(text: string): ShopOption[] {
  const out: ShopOption[] = [];
  const perTier: Record<string, number> = {};
  for (const c of parseTagged(text, "OPTION")) {
    const tier = normaliseTier(c[0] ?? "");
    if (!tier || !c[1]) continue;
    if ((perTier[tier] ?? 0) >= 2) continue;
    perTier[tier] = (perTier[tier] ?? 0) + 1;
    out.push({ tier, name: c[1].slice(0, 100), store: (c[2] ?? "").slice(0, 60), price: (c[3] ?? "price not shown").slice(0, 40), note: (c[4] ?? "").slice(0, 160) });
    if (out.length >= 5) break;
  }
  return out.sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier));
}

export async function fetchOptions(
  cfg: GeminiConfig,
  gap: { name: string; why: string; query: string },
  opts: { budget: string; preferences: string },
  fetchImpl?: typeof fetch,
): Promise<ShopResult> {
  let res;
  try {
    res = await generateGrounded(cfg, buildShopPrompt(gap, opts), fetchImpl);
  } catch (e) {
    throw new Error(groundingHint((e as Error).message));
  }
  const options = parseOptions(res.text);
  if (options.length === 0) throw new Error("Search found no specific products to list. Use the shopping search link instead.");
  return { options, sources: res.sources, createdAt: Date.now() };
}
