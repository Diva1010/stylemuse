import { normaliseProfile } from "./profile";
import type { HomeCard, Outfit, Settings, WardrobeItem } from "../types";

/** The reusable look collections shown on Home. (Later: user-editable.) */
export interface LookCategory {
  id: string;
  label: string;
  /** Short name used in sentences: "a saved <noun> look". */
  noun: string;
  occasion: string; // one of OCCASIONS, sent to the stylist
  request: string;
  keywords: string[]; // matched against a look's occasion text and name (or its aesthetic, see `field`)
  field?: "aesthetic"; // match on the look's aesthetic instead of occasion/name
}

export const LOOK_CATEGORIES: LookCategory[] = [
  { id: "work", label: "Work Days", noun: "work day", occasion: "Work", request: "A polished, comfortable outfit for a day at work", keywords: ["work", "office", "business", "meeting"] },
  { id: "evening", label: "Evenings", noun: "dinner & evening", occasion: "Dinner", request: "A dinner or evening-out outfit", keywords: ["dinner", "evening", "cocktail", "night out", "party"] },
  { id: "weekend", label: "Casual Weekends", noun: "casual weekend", occasion: "Everyday", request: "An easy, put-together casual weekend look", keywords: ["weekend", "casual", "everyday", "brunch", "errand"] },
  { id: "date", label: "Date Night", noun: "date night", occasion: "Date", request: "A date night outfit", keywords: ["date"] },
];

/** A "Style inspiration" card as a collection: looks whose aesthetic contains its name. */
export const aestheticCategory = (name: string): LookCategory => ({
  id: `aes:${name}`,
  label: name,
  noun: name.toLowerCase(),
  occasion: "",
  request: `A ${name.toLowerCase()} look`,
  keywords: [name.toLowerCase()],
  field: "aesthetic",
});

export const categoryById = (id: string): LookCategory | undefined =>
  id.startsWith("aes:") ? (id.length > 4 ? aestheticCategory(id.slice(4)) : undefined) : LOOK_CATEGORIES.find((c) => c.id === id);

export const DEFAULT_INSPIRATION = ["Chic", "Quiet Luxury", "Elegant", "Parisian", "Romantic", "Sporty Chic"];
export const MAX_INSPIRATION = 12;

/** The cards to show: the user's own list, else their favourite aesthetics first, then the defaults. */
export const inspirationList = (s: Settings): string[] =>
  s.inspirationCards ?? [...new Set([...normaliseProfile(s.profile).aesthetics, ...DEFAULT_INSPIRATION])].slice(0, 7);

/** Trim, drop empties and case-insensitive repeats, cap the length. */
export const cleanCards = (xs: string[]): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const x of xs) {
    const v = x.trim().replace(/\s+/g, " ").slice(0, 30);
    if (v && !seen.has(v.toLowerCase())) {
      seen.add(v.toLowerCase());
      out.push(v);
    }
  }
  return out.slice(0, MAX_INSPIRATION);
};

export const matchesCategory = (o: Outfit, c: LookCategory): boolean => {
  const text = (c.field === "aesthetic" ? o.aesthetic : `${o.occasion} ${o.name}`).toLowerCase();
  return c.keywords.some((k) => text.includes(k));
};

/** Same pieces = same look, however it was named or saved. */
export const comboKey = (o: Outfit): string => o.items.map((r) => r.itemId).sort().join("|");

/** Saved looks that belong to a category, newest first, one per combination of pieces. */
export const savedForCategory = (outfits: Outfit[], c: LookCategory): Outfit[] => {
  const seen = new Set<string>();
  return outfits
    .filter((o) => o.saved && matchesCategory(o, c))
    .sort((a, b) => b.createdAt - a.createdAt)
    .filter((o) => {
      const k = comboKey(o);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
};

/** Enough pieces to make a look at all: a dress, or a top and a bottom. */
export const canBuildLook = (items: WardrobeItem[]): boolean =>
  items.some((i) => i.category === "dress") || (items.some((i) => i.category === "top") && items.some((i) => i.category === "bottom"));

/* ---------- editable occasion collections ---------- */

export const defaultOccasionCards = (): HomeCard[] => LOOK_CATEGORIES.map((c) => ({ id: c.id, label: c.label, base: c.id }));
export const occasionCardList = (s: Settings): HomeCard[] => s.occasionCards ?? defaultOccasionCards();

/** Custom collection: looks whose occasion/name contains the label (or one of its longer words). */
export const customCategory = (card: HomeCard): LookCategory => {
  const label = card.label.trim();
  const words = label.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 5);
  return {
    id: card.id,
    label,
    noun: label.toLowerCase(),
    occasion: label,
    request: `An outfit for ${label.toLowerCase()}`,
    keywords: [...new Set([label.toLowerCase(), ...words])],
  };
};

/** The collection a card stands for: a built-in keeps its rules even if renamed. */
export const categoryOfCard = (card: HomeCard): LookCategory => {
  const base = card.base ? LOOK_CATEGORIES.find((c) => c.id === card.base) : undefined;
  if (!base) return customCategory(card);
  const renamed = card.label.trim().toLowerCase() !== base.label.toLowerCase();
  return renamed ? { ...base, id: card.id, label: card.label, noun: card.label.trim().toLowerCase(), occasion: card.label.trim(), keywords: [...new Set([...base.keywords, card.label.trim().toLowerCase()])] } : { ...base, id: card.id };
};

/** Resolves any card id (occasion or aesthetic) using the user's current cards. */
export const categoryFor = (id: string, s: Settings): LookCategory | undefined => {
  if (id.startsWith("aes:")) return categoryById(id);
  const card = occasionCardList(s).find((c) => c.id === id);
  return card ? categoryOfCard(card) : undefined;
};

export const OCCASION_SUGGESTIONS = ["Brunch", "Travel Days", "Wedding Guest", "Gym & Active", "Party Nights", "Interviews", "Errands", "Holiday Events"];
