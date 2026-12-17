import type { Outfit, WardrobeItem } from "../types";

/** Accessory words the stylist uses, with the wardrobe pieces they could mean. */
const GROUPS: { id: string; emoji: string; words: RegExp; exclusive?: boolean }[] = [
  { id: "shoes", emoji: "👟", words: /\b(shoes?|trainers?|sneakers?|boots?|heels?|loafers?|sandals?|flats?|pumps?|mules?)\b/i, exclusive: true },
  { id: "bag", emoji: "👜", words: /\b(bags?|tote|clutch|purse|handbag|crossbody)\b/i, exclusive: true },
  { id: "watch", emoji: "⌚", words: /\b(watch)\b/i },
  { id: "necklace", emoji: "📿", words: /\b(necklaces?|pendant|chain)\b/i },
  { id: "earrings", emoji: "✨", words: /\b(earrings?|hoops?|studs?)\b/i },
  { id: "ring", emoji: "💍", words: /\b(rings?|bracelets?|bangle|jewell?ery)\b/i },
  { id: "belt", emoji: "🪢", words: /\b(belts?)\b/i },
  { id: "scarf", emoji: "🧣", words: /\b(scarf|scarves|shawl)\b/i },
  { id: "hat", emoji: "🧢", words: /\b(hat|cap|beret)\b/i },
  { id: "sunglasses", emoji: "🕶️", words: /\b(sunglasses|shades)\b/i },
  { id: "coat", emoji: "🧥", words: /\b(coat|jacket|blazer|cardigan|trench|waistcoat|vest)\b/i },
];

const itemText = (it: WardrobeItem) => `${it.category} ${it.subcategory} ${it.name}`;
const isGroup = (g: (typeof GROUPS)[number], it: WardrobeItem) =>
  (g.id === "shoes" && it.category === "shoes") || (g.id === "coat" && it.category === "outerwear") || g.words.test(itemText(it));

export interface AccessoryCard {
  text: string;
  emoji: string;
  owned: WardrobeItem | null;
}

/** Emoji for a suggested piece, and a wardrobe piece you already own that fits it (not already in the look). */
export function accessoryCard(text: string, outfit: Outfit, all: WardrobeItem[]): AccessoryCard {
  const g = GROUPS.find((x) => x.words.test(text));
  if (!g) return { text, emoji: "🛍️", owned: null };
  const inLook = new Set(outfit.items.map((r) => r.itemId));
  const have = all.filter((i) => inLook.has(i.id));
  if (g.exclusive && have.some((i) => isGroup(g, i))) return { text, emoji: g.emoji, owned: null }; // already wearing one: this would be a swap
  const owned = all.find((i) => !inLook.has(i.id) && (i.category === "accessory" || i.category === "outerwear" || g.exclusive) && isGroup(g, i)) ?? null;
  return { text, emoji: g.emoji, owned };
}

/** Splits an explanation into at most `n` short reasons. */
export function shortReasons(text: string, n = 3): string[] {
  return (text.match(/[^.!?]+[.!?]?/g) ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length > 1)
    .slice(0, n);
}

/** Aesthetics to offer for the same pieces, leaving out the one the look already has. */
export function altAesthetics(current: string, n = 4): string[] {
  const all = ["Smart Casual", "Minimal Chic", "Parisian", "Sporty Chic", "Edgy", "Romantic", "Quiet Luxury"];
  const cur = current.toLowerCase();
  return all.filter((a) => !cur.includes(a.toLowerCase()) && !a.toLowerCase().includes(cur || "\u0000")).slice(0, n);
}

/** An emoji for a styling tip, from the words in it. */
export function tipEmoji(tip: string): string {
  const s = tip.toLowerCase();
  const map: [RegExp, string][] = [
    [/tuck|half-tuck/, "👚"], [/roll|cuff|sleeve/, "💪"], [/belt|waist|cinch/, "🪢"], [/layer|blazer|jacket|coat|cardigan/, "🧥"],
    [/shoe|boot|loafer|trainer|sneaker|heel|sandal|flat/, "👟"], [/bag|tote|clutch/, "👜"], [/gold|silver|jewel|hoop|necklace|earring|ring|bracelet|watch/, "💍"],
    [/scarf/, "🧣"], [/hat|cap|beret/, "🧢"], [/sunglass/, "🕶️"], [/hair|bun|ponytail|braid/, "💇"], [/colour|color|palette|pop/, "🎨"], [/button|unbutton|open/, "✨"],
  ];
  return map.find(([r]) => r.test(s))?.[1] ?? "✦";
}
