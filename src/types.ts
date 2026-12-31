export const CATEGORIES = ["top", "bottom", "dress", "outerwear", "shoes", "accessory", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface WardrobeItem {
  id: string;
  name: string;
  category: Category;
  subcategory: string;
  colours: string[]; // first = primary
  pattern: string;
  material: string;
  fit: string;
  silhouette: string;
  styleTags: string[];
  seasonTags: string[];
  occasionTags: string[];
  notes: string;
  brand: string;
  tags?: string[]; // user-defined tags (e.g. "wedding guest")
  price?: number; // what it cost, USD
  purchaseDate?: string; // YYYY-MM-DD
  favourite: boolean;
  needsReview: boolean; // AI-classified but not yet confirmed by the user
  image: Blob; // background-removed cutout (webp/png)
  thumb: Blob;
  original?: Blob; // the photo as taken (max 1600 px JPEG), when "keep originals" was on
  sourceUrl?: string; // product page it was imported from
  createdAt: number;
  updatedAt: number;
}

export interface OutfitItemRef {
  itemId: string;
  role: string;
}

export interface Elevation {
  verdict: string;
  adds: { itemId: string; reason: string }[]; // owned accessories/outerwear to put on
  removes: { itemId: string; reason: string }[]; // owned pieces in the look that weigh it down
  adjustments: string[]; // practical styling moves (tuck, roll, layer...)
  hairMakeup: string[]; // only when requested
  missing: { name: string; why: string; query: string }[]; // NOT owned; optional
  createdAt: number;
}

export interface Outfit {
  id: string;
  name: string;
  aesthetic: string;
  occasion: string;
  items: OutfitItemRef[];
  whyItWorks: string;
  stylingInstructions: string[];
  accessoryNote: string;
  optionalAdditions: string[]; // NOT owned items, clearly separate
  warnings: string[];
  saved: boolean;
  favourite?: boolean; // a go-to outfit (separate from saved and from worn)
  feedback: "like" | "dislike" | null;
  notes: string;
  request: string;
  elevation?: Elevation;
  collectionIds?: string[]; // user collections this look belongs to
  stale?: boolean; // pieces were swapped by the user; explanation may no longer match
  createdAt: number;
}

export interface Collection {
  id: string;
  name: string;
  createdAt: number;
}

export interface PlanDay {
  date: string; // YYYY-MM-DD, primary key
  outfitId: string;
  /** Signature of that day's calendar entries when the look was styled (absent for hand-picked looks). */
  eventsKey?: string;
  /** Occasion chosen in "Plan this day" (Work, Dinner...). */
  occasion?: string;
}

export interface TripOutfit {
  day: number; // 1-based
  label: string;
  itemIds: string[]; // all inside the trip's capsule
  note: string;
  /** The look record opened from this day (created on first open) so Elevate, Save and the rest work like anywhere else. */
  outfitId?: string;
}

export interface PackingPlan {
  capsuleIds: string[];
  outfits: TripOutfit[];
  extras: { name: string; why: string; query: string }[]; // NOT owned, optional
  notes: string[];
  trimmed: string[]; // names the model over-packed and the app dropped to respect the budget
  weather: string; // what the stylist was told ("" if none)
  inputKey?: string; // the trip details this plan was made for (to notice later edits)
  createdAt: number;
}

export interface Trip {
  id: string;
  name: string;
  destination: string;
  destinationPlace?: Place;
  startDate: string; // YYYY-MM-DD
  days: number;
  activities: string;
  laundry: boolean;
  plan?: PackingPlan;
  packed: string[]; // item ids ticked off
  createdAt: number;
}

export type ChallengeType = "unworn" | "weather" | "colour" | "three" | "occasion";

/** One Daily Challenge per local day. `outfitId` marks it done. */
export interface Challenge {
  date: string; // YYYY-MM-DD, primary key
  type: ChallengeType;
  itemIds: string[]; // the picks while building, then the pieces of the saved look
  outfitId?: string;
  heroId?: string;
  /** Why that piece: the banner says the same. */
  heroWhy?: "idle" | "least-worn" | "favourite" | "any";
  idleDays?: number;
  neverWorn?: boolean;
  bannedId?: string; // the go-to shoes, off limits
  colours?: [string, string];
  occasion?: string;
}

export interface WearLog {
  id: string;
  date: string; // local calendar day, YYYY-MM-DD
  itemIds: string[];
  outfitId?: string; // set when logged from a look
  createdAt: number;
}

/** Whose fashion the person wants trends from. "all" = everything, "neutral" = gender-neutral first. Never asked for: the default is "all". */
export type Lens = "women" | "men" | "neutral" | "all";
export const LENSES: { id: Lens; label: string; hint: string }[] = [
  { id: "women", label: "Womenswear", hint: "Trends from women's fashion" },
  { id: "men", label: "Menswear", hint: "Trends from men's fashion" },
  { id: "neutral", label: "Gender-neutral", hint: "Pieces that work for anyone first, then the rest" },
  { id: "all", label: "Show everything", hint: "Women's and men's trends together" },
];

/** Chosen in the avatar editor (ids in lib/avataroptions). Saved for when there are pictures to show them. */
export interface AvatarStyle {
  hair: string;
  hairColour: string;
  eyes: string;
  mood: string;
}

export interface StyleProfile {
  /** Which fashion the Home trends come from. Not used for anything else. */
  lens?: Lens;
  aesthetics: string[]; // favourite presets
  likeColours: string; // free list, e.g. "cream, navy, olive"
  avoidColours: string;
  comfort: string[]; // keys from COMFORT_RULES
  budget: string; // shopping budget note, e.g. "under $80 per piece"
}

export const EMPTY_PROFILE: StyleProfile = { aesthetics: [], likeColours: "", avoidColours: "", comfort: [], budget: "" };

import type { Place } from "./lib/places";

/** A Home occasion collection. `base` keeps a built-in's matching rules when it is renamed. */
export interface HomeCard {
  id: string;
  label: string;
  base?: string;
}

export interface Settings {
  apiKey: string;
  model: string;
  /** Model used only for the Google Search features (live trends, product options). Blank = `model`. */
  searchModel?: string;
  /** Free Pexels API key: real photos on Home (trends, Complete your look). Blank = stickers only. */
  pexelsKey?: string;
  /** Free Serper.dev key: real product photos for the pieces of a trend. Blank = stickers. */
  shopKey?: string;
  /** Optional address of your own relay for the shopping search, if the browser blocks direct calls. Blank = Serper directly. */
  shopUrl?: string;
  bgModel: string;
  /** Optional https address of a self-hosted copy of the background-removal model; empty = the built-in default. */
  bgHost?: string;
  requestIntervalMs: number;
  googleClientId: string; // OAuth client ID for the optional Google Calendar connection (not a secret)
  keepOriginals: boolean; // keep the uncut photo next to the cutout
  city: string; // display label, e.g. "Oakland, California, United States"
  cityPlace?: Place; // coordinates of the picked suggestion (valid only while it matches `city`)
  weatherEnabled?: boolean; // use the location for weather suggestions (default on)
  profile: StyleProfile; // structured style preferences
  avatarStyle?: AvatarStyle;
  avatarSkin?: string; // the avatar's skin tone (lib/skin); unset keeps its pictures as drawn
  preferences: string; // free text: anything else
  rotationMode: "off" | "soft" | "hard"; // wardrobe rotation in the stylist (off unless the person turns it on)
  rotationDefaultOff?: boolean; // set once the one-time move to "off by default" has been applied
  rotationDays: number; // don't repeat tops/bottoms/dresses worn within this many days
  occasionCards?: HomeCard[]; // Home occasion collections, in order (unset = the four defaults)
  /** Site theme id (see src/themes). Unset = winter. */
  theme?: string;
  inspirationCards?: string[]; // Home "Style inspiration" aesthetics, in order (unset = default list)
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  model: "gemini-flash-lite-latest",
  bgModel: "briaai/RMBG-1.4",
  requestIntervalMs: 4500,
  googleClientId: "",
  keepOriginals: true,
  city: "",
  profile: EMPTY_PROFILE,
  preferences: "",
  rotationMode: "off",
  rotationDays: 7,
};

export const STYLE_PRESETS = [
  "Chic",
  "Effortless Chic",
  "Minimalist",
  "Quiet Luxury",
  "Old Money",
  "Parisian",
  "Elegant",
  "Evening",
  "Feminine",
  "Romantic",
  "Dark Feminine",
  "Edgy",
  "Bohemian",
  "Vintage",
  "Streetwear",
  "Sporty Chic",
  "Business Casual",
  "Modern Classic",
] as const;

export const OCCASIONS = [
  "Everyday",
  "Work",
  "Dinner",
  "Date",
  "Brunch",
  "Party",
  "Wedding",
  "Travel",
  "Shopping",
  "Formal event",
] as const;
