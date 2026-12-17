import type { Category, WardrobeItem } from "../types";

export const STYLE_TAGS = ["minimalist", "classic", "casual", "chic", "elegant", "edgy", "bohemian", "sporty", "romantic", "preppy", "streetwear", "vintage", "parisian", "glam"];
export const SEASON_TAGS = ["spring", "summer", "autumn", "winter"];
export const OCCASION_TAGS = ["everyday", "work", "dinner", "date night", "brunch", "party", "wedding guest", "travel", "formal event", "weekend", "workout"];

export const SUBCATEGORIES: Record<Category, string[]> = {
  top: ["t-shirt", "blouse", "shirt", "sweater", "tank top", "bodysuit", "hoodie", "turtleneck", "crop top", "polo"],
  bottom: ["jeans", "trousers", "wide-leg trousers", "skirt", "shorts", "leggings", "joggers"],
  dress: ["mini dress", "midi dress", "maxi dress", "slip dress", "shirt dress", "wrap dress", "pinafore dress", "jumpsuit"],
  outerwear: ["blazer", "jacket", "coat", "trench coat", "cardigan", "puffer", "denim jacket", "leather jacket"],
  shoes: ["sneakers", "boots", "heels", "flats", "sandals", "loafers"],
  accessory: ["bag", "belt", "scarf", "jewellery", "necklace", "earrings", "watch", "hat", "sunglasses"],
  other: [],
};

export const splitTags = (s: string): string[] => [...new Set(s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean))];

/** Built-in suggestions first, then anything already used on other pieces, so a tag made once is offered on every piece. */
export function vocabulary(defaults: string[], used: string[][]): string[] {
  const out = [...defaults];
  const have = new Set(defaults);
  const extra = new Map<string, number>();
  for (const list of used) for (const t of list) if (!have.has(t)) extra.set(t, (extra.get(t) ?? 0) + 1);
  return [...out, ...[...extra.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)];
}

export const usedTags = (items: WardrobeItem[], pick: (i: WardrobeItem) => string[], keepCase = false): string[][] =>
  items.map((i) => pick(i).map((t) => (keepCase ? t.trim() : t.trim().toLowerCase())).filter(Boolean));
