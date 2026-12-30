// Which closet pictures a person sees, and which section of the closet each of their pieces belongs in.
import type { Lens, WardrobeItem } from "../types";

export type ClosetSet = "women" | "men" | "neutral";

export const closetSet = (lens: Lens | undefined): ClosetSet => (lens === "women" || lens === "men" ? lens : "neutral");

export type SectionId = "coats" | "tops" | "shirts" | "skirts-pants" | "trousers" | "bottoms" | "suits" | "dresses" | "shoes" | "bags" | "accessories" | "bags-accessories" | "other";

export const SECTION_LABEL: Record<SectionId, string> = {
  coats: "Coats & Jackets",
  tops: "Tops & Blouses",
  shirts: "Shirts & Tops",
  "skirts-pants": "Skirts & Pants",
  trousers: "Trousers",
  bottoms: "Bottoms",
  suits: "Suits",
  dresses: "Dresses",
  shoes: "Shoes",
  bags: "Bags",
  accessories: "Accessories",
  "bags-accessories": "Bags & Accessories",
  other: "Other",
};

/** The sections that have a place in each set's picture, in reading order. */
export const PICTURE_SECTIONS: Record<ClosetSet, SectionId[]> = {
  women: ["coats", "tops", "skirts-pants", "dresses", "shoes", "bags-accessories"],
  men: ["coats", "shirts", "trousers", "suits", "shoes", "accessories"],
  neutral: ["coats", "tops", "bottoms", "dresses", "shoes", "bags", "accessories"],
};

/** Sections that stay a blank bay (no label, no button) until they hold something. */
const ONLY_WHEN_FILLED: Partial<Record<ClosetSet, SectionId[]>> = { neutral: ["dresses", "bags"] };

/** "suit" or "tuxedo" as a garment of its own: not a swimsuit, tracksuit, jumpsuit or bodysuit. */
const SUIT = /(?<!\b(?:swim|bathing|track|wet|body|jump|snow|space)[ -]?)\b(?:suits?|tuxedos?)\b/i;
const BAG = /\b(bags?|handbags?|tote|clutch|purse|backpack|crossbody|satchel|briefcase)\b/i;

type Sortable = Pick<WardrobeItem, "category" | "subcategory" | "name">;

/** The one section this item belongs in. */
export function sectionFor(item: Sortable, set: ClosetSet): SectionId {
  const words = `${item.subcategory} ${item.name}`;
  const c = item.category;
  if (set === "men" && c !== "shoes" && c !== "accessory" && c !== "dress" && SUIT.test(words)) return "suits";
  switch (c) {
    case "outerwear":
      return "coats";
    case "top":
      return set === "men" ? "shirts" : "tops";
    case "bottom":
      return set === "women" ? "skirts-pants" : set === "men" ? "trousers" : "bottoms";
    case "dress":
      return "dresses";
    case "shoes":
      return "shoes";
    case "accessory":
      if (set === "women") return "bags-accessories";
      // the subcategory decides; the name only helps when there is no subcategory
      return set === "neutral" && BAG.test(item.subcategory || item.name) ? "bags" : "accessories";
    default:
      return "other";
  }
}

export interface ClosetSection<T> {
  id: SectionId;
  label: string;
  items: T[];
}

export interface ClosetPlan<T> {
  /** Shown in the picture, with a label (and an Add button when empty). */
  inPicture: ClosetSection<T>[];
  /** Filled sections the picture has no place for: buttons below it. */
  extras: ClosetSection<T>[];
}

export function planCloset<T extends Sortable>(items: T[], set: ClosetSet): ClosetPlan<T> {
  const bySection = new Map<SectionId, T[]>();
  for (const it of items) {
    const id = sectionFor(it, set);
    bySection.set(id, [...(bySection.get(id) ?? []), it]);
  }
  const make = (id: SectionId): ClosetSection<T> => ({ id, label: SECTION_LABEL[id], items: bySection.get(id) ?? [] });
  const places = PICTURE_SECTIONS[set];
  return {
    inPicture: places.map(make).filter((s) => s.items.length > 0 || !ONLY_WHEN_FILLED[set]?.includes(s.id)),
    extras: [...bySection.keys()].filter((id) => !places.includes(id)).map(make),
  };
}
