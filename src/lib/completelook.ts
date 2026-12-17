import type { Climate, Garment } from "../data/trends";
import type { Category, Lens, WardrobeItem } from "../types";
import { hasTerm, itemText, trendsForClimate } from "./curatedtrends";

export interface Suggestion {
  id: string;
  label: string;
  garment: Garment;
  categories: Category[];
  groups: string[][];
  /** What it finishes: used to show what in the wardrobe it would go with. */
  pairsWith: Category[];
  /** Search words for the Explore link. */
  search: string;
  /** Trends that call for it (ids in data/trends). */
  trends: string[];
  /** Weather that favours it. */
  climate: Climate[];
}

export const SUGGESTIONS: Suggestion[] = [
  { id: "sneakers", label: "Sneakers", garment: "sneakers", categories: ["shoes"], groups: [["sneaker", "sneakers", "trainer", "trainers"]], pairsWith: ["bottom", "dress"], search: "white leather sneakers", trends: ["loose-jeans"], climate: ["mild", "warm"] },
  { id: "boots", label: "Boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots", "bootie"]], pairsWith: ["bottom", "dress"], search: "ankle boots", trends: ["fur-trim", "plaid", "skirts"], climate: ["cold"] },
  { id: "bag", label: "Bag", garment: "bag", categories: ["accessory"], groups: [["bag", "tote", "handbag", "purse", "crossbody", "satchel", "clutch"]], pairsWith: ["top", "dress", "outerwear"], search: "handbag", trends: ["skirts", "loose-jeans"], climate: [] },
  { id: "earrings", label: "Earrings", garment: "earrings", categories: ["accessory"], groups: [["earring", "earrings", "hoop", "hoops", "stud", "studs"]], pairsWith: ["top", "dress"], search: "gold hoop earrings", trends: [], climate: [] },
  { id: "sunglasses", label: "Sunglasses", garment: "sunglasses", categories: ["accessory"], groups: [["sunglasses", "shades"]], pairsWith: ["top", "dress"], search: "sunglasses", trends: [], climate: ["warm", "mild"] },
  { id: "belt", label: "Belt", garment: "belt", categories: ["accessory"], groups: [["belt"]], pairsWith: ["bottom", "dress", "outerwear"], search: "leather belt", trends: ["waist-belts"], climate: [] },
  { id: "scarf", label: "Scarf", garment: "scarf", categories: ["accessory"], groups: [["scarf", "scarves", "shawl"]], pairsWith: ["outerwear", "top"], search: "wool scarf", trends: ["colour-back", "fur-trim"], climate: ["cold"] },
  { id: "necklace", label: "Necklace", garment: "necklace", categories: ["accessory"], groups: [["necklace", "pendant", "chain"]], pairsWith: ["top", "dress"], search: "gold pendant necklace", trends: [], climate: [] },
];

export interface LookIdea {
  s: Suggestion;
  /** One short reason. */
  why: string;
  score: number;
}

const ownedFor = (items: WardrobeItem[], s: Suggestion): WardrobeItem | null =>
  items
    .filter((it) => s.categories.includes(it.category) && s.groups.every((g) => g.some((t) => hasTerm(itemText(it), t))))
    .sort((a, b) => Number(b.favourite) - Number(a.favourite))[0] ?? null;

/**
 * Up to `n` finishing pieces the wardrobe does NOT have (anything you own is left out: the section is for what to add),
 * ranked by today's trends, the weather and whether the wardrobe has something for it to go with.
 */
export function completeYourLook(items: WardrobeItem[], band: Climate, n = 5, lens: Lens = "all"): LookIdea[] {
  const trending = trendsForClimate(band, lens);
  const live = new Set(trending.slice(0, 4).map((t) => t.id));
  const trendName = new Map(trending.map((t) => [t.id, t.name]));
  const ideas = SUGGESTIONS.filter((s) => !ownedFor(items, s)).map((s): LookIdea => {
    const trend = s.trends.find((t) => live.has(t));
    const partners = items.filter((i) => s.pairsWith.includes(i.category)).length;
    let score = 3;
    if (trend) score += 2;
    if (s.climate.includes(band)) score += 1;
    else if (s.climate.length > 0) score -= 2; // a scarf in a heatwave, sunglasses in a cold snap: only if nothing else fits
    if (partners >= 2) score += 1;
    else if (partners === 0) score -= 2;
    const why = trend ? `Trending: ${trendName.get(trend)}` : s.climate.includes(band) ? "Suits today's weather" : "Not in your wardrobe yet";
    return { s, why, score };
  });
  return ideas.sort((a, b) => b.score - a.score).slice(0, n);
}

/** Pieces of the wardrobe the suggestion would finish, favourites first. */
export const goesWith = (items: WardrobeItem[], s: Suggestion, n = 4): WardrobeItem[] =>
  items.filter((i) => s.pairsWith.includes(i.category)).sort((a, b) => Number(b.favourite) - Number(a.favourite)).slice(0, n);
