// What the "New trip" page shows before any plan exists: activity chips and a rough suitcase. No React.
import { capsuleBudget } from "./trip";
import { addDays } from "./plan";
import { daysBetween } from "./wear";
import type { Lens, WardrobeItem } from "../types";

export const ACTIVITIES = [
  { label: "City Walking", emoji: "👟" },
  { label: "Nice Dinners", emoji: "🍷" },
  { label: "Beach Day", emoji: "🏖️" },
  { label: "Hiking", emoji: "🥾" },
  { label: "Business", emoji: "💼" },
  { label: "Wedding", emoji: "💍" },
  { label: "Sightseeing", emoji: "📷" },
  { label: "Skiing", emoji: "🎿" },
];

/** The stylist gets the chips and whatever else was typed as one line of text. */
export const activitiesText = (chips: string[], other: string) => [...chips, other.trim()].filter(Boolean).join(", ");

export const tripLength = (start: string, end: string) => Math.min(30, Math.max(1, daysBetween(start, end) + 1));
export const returnDate = (start: string, days: number) => addDays(start, Math.max(1, days) - 1);

export type PieceKey = "coat" | "top" | "bottom" | "dress" | "suit" | "shoes" | "bag" | "glasses" | "watch" | "briefcase";

export interface Piece {
  key: PieceKey;
  art: string;
  count: number;
  label: string;
}

const KG: Record<PieceKey, number> = { coat: 1.1, top: 0.25, bottom: 0.6, dress: 0.4, suit: 1.3, shoes: 0.9, bag: 0.5, glasses: 0.1, watch: 0.1, briefcase: 0.9 };
const CASE_KG = 2.5;
const CARRY_ON_KG = 10;
const NAMES: Record<PieceKey, [string, string]> = {
  coat: ["Layer", "Layers"], top: ["Top", "Tops"], bottom: ["Bottom", "Bottoms"], dress: ["Dress", "Dresses"], suit: ["Suit", "Suits"],
  shoes: ["Pair shoes", "Pairs shoes"], bag: ["Bag", "Bags"], glasses: ["Sunglasses", "Sunglasses"], watch: ["Watch", "Watches"], briefcase: ["Briefcase", "Briefcases"],
};
const ART: Record<PieceKey, string> = { coat: "coat", top: "tshirt", bottom: "jeans", dress: "dress", suit: "suit", shoes: "sneaker", bag: "bag", glasses: "glasses", watch: "watch", briefcase: "briefcase" };

/**
 * A rough idea of the bag, within the same limits the packing planner uses (capsuleBudget). The real list is chosen
 * from the wardrobe when the trip is planned. Every piece is returned, with count 0 when it is not wanted.
 */
export function previewPieces(days: number, laundry: boolean, activities: string[], lens: Lens = "all"): Piece[] {
  const b = capsuleBudget(days, laundry);
  const has = (...a: string[]) => a.some((x) => activities.includes(x));
  const dressy = has("Nice Dinners", "Wedding");
  const man = lens === "men";
  const formal = dressy ? Math.min(b.dress, has("Wedding") && has("Nice Dinners") ? 2 : 1) : 0;
  const wanted: [PieceKey, boolean][] = [
    ["bag", true],
    ["glasses", has("Beach Day", "Sightseeing")],
    ["watch", has("Nice Dinners", "Business", "Wedding")],
    ["briefcase", has("Business")],
  ];
  const extras = new Set(wanted.filter(([, on]) => on).slice(0, b.accessory).map(([k]) => k));
  const counts: Record<PieceKey, number> = {
    coat: has("Hiking", "Skiing") ? b.outerwear : 1,
    top: b.top,
    bottom: b.bottom,
    dress: man ? 0 : formal,
    suit: man ? Math.max(formal, has("Business") ? 1 : 0) : has("Business") ? 1 : 0,
    shoes: Math.min(b.shoes, 1 + Number(has("City Walking", "Hiking", "Skiing")) + Number(dressy)),
    bag: Number(extras.has("bag")),
    glasses: Number(extras.has("glasses")),
    watch: Number(extras.has("watch")),
    briefcase: Number(extras.has("briefcase")),
  };
  return (Object.keys(counts) as PieceKey[]).map((key) => ({ key, art: `/art/items/item-${ART[key]}.webp`, count: counts[key], label: `${counts[key]} ${NAMES[key][counts[key] === 1 ? 0 : 1]}` }));
}

export function previewStats(pieces: Piece[]) {
  const n = (k: PieceKey) => pieces.find((p) => p.key === k)?.count ?? 0;
  const items = pieces.reduce((s, p) => s + p.count, 0);
  const kg = Math.round((CASE_KG + pieces.reduce((s, p) => s + p.count * KG[p.key], 0)) * 10) / 10;
  return {
    items,
    outfits: n("top") * n("bottom") + n("dress") + n("suit"),
    kg,
    full: Math.min(100, Math.round((kg / CARRY_ON_KG) * 100)),
    weight: kg <= 7 ? "Light" : kg <= CARRY_ON_KG ? "Medium" : "Heavy",
    carryOn: kg <= CARRY_ON_KG,
  };
}

/** How many percent fewer pieces laundry means for this trip. Short trips pack the same either way. */
export function laundrySaving(days: number, activities: string[], lens?: Lens): number {
  const without = previewStats(previewPieces(days, false, activities, lens)).items;
  const withIt = previewStats(previewPieces(days, true, activities, lens)).items;
  return Math.round(((without - withIt) / without) * 100);
}

/** The wardrobe's most common clothing colours, or a neutral suggestion when it has none yet. */
export function wardrobeShades(items: WardrobeItem[], n = 3): { shades: string[]; own: boolean } {
  const seen = new Map<string, number>();
  for (const i of items) {
    const c = ["top", "bottom", "outerwear", "dress"].includes(i.category) ? i.colours[0]?.toLowerCase() : undefined;
    if (c && c !== "multi") seen.set(c, (seen.get(c) ?? 0) + 1);
  }
  const top = [...seen].sort((a, b) => b[1] - a[1]).slice(0, n).map(([c]) => c);
  return top.length ? { shades: top, own: true } : { shades: ["camel", "cream", "navy"], own: false };
}
