import type { WardrobeItem, WearLog } from "../types";
import { NEGLECTED_DAYS, daysBetween, isNeglected, localDate, wearStats } from "./wear";

export const ROTATION_CATEGORIES = new Set(["top", "bottom", "dress", "outerwear", "shoes"]);
export const ROTATION_MAX = 3;

export interface Neglected {
  item: WardrobeItem;
  days: number; // days since it was last worn (or since it was added, if never worn)
  neverWorn: boolean;
}

/** Pieces nobody has worn in a while, longest idle first. Accessories are left out: they follow the look, they don't lead it. */
export function neglectedPieces(items: WardrobeItem[], wears: WearLog[], today = localDate(), days = NEGLECTED_DAYS): Neglected[] {
  const stats = wearStats(wears);
  return items
    .filter((i) => ROTATION_CATEGORIES.has(i.category) && isNeglected(i, stats.get(i.id), today, days))
    .map((item) => {
      const last = stats.get(item.id)?.last;
      const ref = last ?? localDate(new Date(item.createdAt));
      return { item, days: daysBetween(ref, today), neverWorn: !last };
    })
    .sort((a, b) => b.days - a.days);
}

export function rotationRequest(n: Neglected): string {
  const idle = n.neverWorn ? "has never been worn" : `has not been worn for ${n.days} days`;
  return [
    `Build ONE complete, wearable look around my ${n.item.name}, which ${idle} and is the pinned piece.`,
    "Make it a look the user will actually want to put on today: balanced, current and easy to wear.",
    "Do not use the most obvious pairing; pick a combination that gives this piece a fresh reason to come out of the wardrobe.",
  ].join(" ");
}
