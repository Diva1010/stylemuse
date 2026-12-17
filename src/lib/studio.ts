import type { Outfit, WardrobeItem } from "../types";
import { describeCombo } from "./stylist";

/** Combinations the piece already appears in (worn, saved or previously suggested), newest first: the studio never repeats them. */
export function seenWithItem(outfits: Outfit[], itemId: string, byId: Map<string, WardrobeItem>, cap = 15): string[] {
  const seen: string[] = [];
  for (const o of [...outfits].sort((a, b) => b.createdAt - a.createdAt)) {
    if (!o.items.some((r) => r.itemId === itemId)) continue;
    const d = describeCombo(o, byId);
    if (d && !seen.includes(d)) seen.push(d);
    if (seen.length >= cap) break;
  }
  return seen;
}

/** The instruction that turns "style my X" into "show me ways to wear X I haven't tried". */
export function studioRequest(item: WardrobeItem, mood: string, count: number): string {
  return [
    `Show ${count} clearly different ways to wear my ${item.name}, which is the pinned piece.`,
    "Each look must change the rest of the outfit substantially: different bottom or layering, different shoes, a different mood or formality, and no two looks sharing more than the pinned piece and at most one other item.",
    "Include at least one pairing the user may not have tried, as long as it genuinely works. Do not fall back on the most obvious combination for this piece.",
    mood.trim() ? `Mood or occasion to aim for: ${mood.trim()}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const key = (combo: string) => combo.split(" + ").map((x) => x.trim().toLowerCase()).sort().join(" + ");

/** True when a generated look repeats a combination already seen with this piece, whatever order the pieces are listed in. */
export function repeatsSeen(o: Outfit, byId: Map<string, WardrobeItem>, seen: string[]): boolean {
  const k = key(describeCombo(o, byId));
  return !!k && seen.some((s) => key(s) === k);
}
