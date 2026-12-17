import type { GeminiConfig } from "./gemini";
import { comboKey } from "./occasions";
import { NoOutfitsError, describeCombo, generateOutfits, type StyleContext } from "./stylist";
import type { Outfit, WardrobeItem } from "../types";

export const SAME_AS_EXISTING = "Same pieces as one of your saved looks: your wardrobe doesn't leave many other options for this";

/**
 * Makes ONE look for a Home collection / inspiration card. Unlike a plain stylist call it
 *  - tells the stylist about every saved look so each card gets a different outfit where the wardrobe allows,
 *  - retries when the stylist returns nothing usable (a transient miss, not a sign the wardrobe is too small),
 *  - keeps a repeated combination only as a last resort, and says so.
 */
export async function createCollectionLook(
  cfg: GeminiConfig,
  items: WardrobeItem[],
  ctx: StyleContext,
  saved: Outfit[],
  opts: { tries?: number; gen?: typeof generateOutfits } = {},
): Promise<Outfit> {
  const tries = opts.tries ?? 3;
  const gen = opts.gen ?? generateOutfits;
  const byId = new Map(items.map((i) => [i.id, i]));
  const taken = new Set(saved.map(comboKey));
  const avoid = [...new Set([...(ctx.avoid ?? []), ...[...saved].sort((a, b) => b.createdAt - a.createdAt).slice(0, 25).map((o) => describeCombo(o, byId))])].filter(Boolean);
  let repeat: Outfit | null = null;
  let miss: unknown = null;
  for (let i = 0; i < tries; i++) {
    try {
      const [look] = await gen(cfg, items, { ...ctx, count: 1, avoid });
      if (!taken.has(comboKey(look))) return look;
      repeat ??= look;
      avoid.push(describeCombo(look, byId));
    } catch (e) {
      if (!(e instanceof NoOutfitsError)) throw e; // network, key, quota: show it as it is
      miss = e;
    }
  }
  if (repeat) return { ...repeat, warnings: [...repeat.warnings, SAME_AS_EXISTING] };
  throw miss;
}
