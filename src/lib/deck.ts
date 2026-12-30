// Today's Style Deck: the day's saved looks, where each piece sits on a card, and what can be added. No React here.
import { addableItems } from "./stylist";
import { COLD_BELOW, RAIN_AT } from "./weathercheck";
import type { DayForecast } from "./weather";
import type { Lens, Outfit, WardrobeItem } from "../types";

export const DECK_STORE = "stylemuse.deck"; // localStorage only: not part of backup/restore

export interface Deck {
  looks: Outfit[];
  /** Which card is in front; looks.length when all have been seen. */
  at: number;
  /** Why the last generation failed. Nothing is retried until the user asks. */
  error?: string;
}

/** One deck per day, place and "whose fashion". The weather is deliberately not part of it. */
export const deckKey = (date: string, city: string, lens: Lens) => `${date}|${city.trim().toLowerCase()}|${lens}`;

/* ---------- store ---------- */

let memory: Record<string, Deck> | null = null; // also covers a browser that refuses to store anything
let version = 0;
const listeners = new Set<() => void>();
const running = new Map<string, Promise<void>>();

function all(): Record<string, Deck> {
  if (memory) return memory;
  try {
    const j = JSON.parse(localStorage.getItem(DECK_STORE) ?? "{}");
    memory = j && typeof j === "object" ? j : {};
  } catch {
    memory = {};
  }
  return memory!;
}
const changed = () => {
  version++;
  listeners.forEach((l) => l());
};

export const subscribeDeck = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const deckVersion = () => version;
export const readDeck = (key: string): Deck | undefined => {
  const d = all()[key];
  return d && Array.isArray(d.looks) ? d : undefined;
};

export function writeDeck(key: string, deck: Deck) {
  const day = key.split("|")[0];
  memory = Object.fromEntries(Object.entries(all()).filter(([k]) => k.startsWith(`${day}|`))); // older days are dropped
  memory[key] = deck;
  try {
    localStorage.setItem(DECK_STORE, JSON.stringify(memory));
  } catch {
    /* kept in memory only */
  }
  changed();
}

export const isRunning = (key: string) => running.has(key);

/** Runs `job` unless one is already running for this deck, so leaving Home and coming back never asks twice. */
export function runFor(key: string, job: () => Promise<void>): Promise<void> {
  let p = running.get(key);
  if (!p) {
    p = job().finally(() => {
      running.delete(key);
      changed();
    });
    running.set(key, p);
    changed();
  }
  return p;
}

/** For tests. */
export function resetDeckStore() {
  memory = null;
  running.clear();
}

/* ---------- looks ---------- */

/** False once any of the look's pieces has been deleted. */
export const isComplete = (look: Outfit, byId: Map<string, WardrobeItem>) => look.items.length > 0 && look.items.every((r) => byId.has(r.itemId));

export const piecesOf = (look: Outfit, byId: Map<string, WardrobeItem>) => look.items.map((r) => byId.get(r.itemId)).filter((i): i is WardrobeItem => !!i);

/** The piece to pin in the Stylist: the dress, else the outer layer, else the top. */
export function mainPiece(pieces: WardrobeItem[]): WardrobeItem | undefined {
  return pieces.find((i) => i.category === "dress") ?? pieces.find((i) => i.category === "outerwear") ?? pieces.find((i) => i.category === "top") ?? pieces[0];
}

export function styleRequest(pieces: WardrobeItem[], pinned: WardrobeItem): string {
  const rest = pieces.filter((i) => i.id !== pinned.id).map((i) => i.name);
  return rest.length ? `Keep these pieces too: ${rest.join(", ")}` : "";
}

export const isBag = (i: WardrobeItem) => /\b(bags?|tote|clutch|purse|handbag|backpack|briefcase|crossbody)\b/i.test(`${i.subcategory} ${i.name}`);
const COLD_ACCESSORY = /\b(scarf|scarves|beanie|gloves?|mittens?|hat|shawl)\b/i;
const RAIN_ACCESSORY = /\b(umbrella)\b/i;

function rank(i: WardrobeItem, f: DayForecast | null): number {
  if (!f) return 0;
  const t = `${i.subcategory} ${i.name}`;
  let n = 0;
  if (f.rain >= RAIN_AT && (RAIN_ACCESSORY.test(t) || /\b(rain|trench|waterproof|parka)/i.test(t))) n += 4;
  if (f.hi < COLD_BELOW) n += (COLD_ACCESSORY.test(t) ? 3 : 0) + (i.category === "outerwear" ? 2 : 0) + (i.seasonTags.includes("winter") ? 1 : 0);
  else if (i.seasonTags.includes("summer")) n += 1;
  return n;
}
const byWeather = (f: DayForecast | null) => (a: WardrobeItem, b: WardrobeItem) => rank(b, f) - rank(a, f) || Number(b.favourite) - Number(a.favourite);

/** Owned outer layers and accessories that can go on this look: never a second coat or a second bag. Best for today first. */
export function addChoices(look: Outfit, items: WardrobeItem[], f: DayForecast | null): WardrobeItem[] {
  const worn = piecesOf(look, new Map(items.map((i) => [i.id, i])));
  const hasCoat = worn.some((i) => i.category === "outerwear");
  const hasBag = worn.some(isBag);
  return addableItems(look, items)
    .filter((i) => !(hasCoat && i.category === "outerwear") && !(hasBag && isBag(i)))
    .sort(byWeather(f));
}

export const accessoryChoices = (look: Outfit, items: WardrobeItem[], f: DayForecast | null, n = 4) => addChoices(look, items, f).filter((i) => i.category === "accessory").slice(0, n);

/* ---------- flat-lay ---------- */

export interface Slot {
  id: string;
  x: number; // percent of the flat-lay area
  y: number;
  w: number;
  h: number;
}

/** Where each piece goes, by role: outer layer, top, bottom, shoes, then bag and accessories. */
export function flatLay(pieces: WardrobeItem[]): Slot[] {
  const first = (c: string) => pieces.find((i) => i.category === c);
  const dress = first("dress");
  const outer = first("outerwear");
  const top = first("top");
  const bottom = first("bottom");
  const shoes = first("shoes");
  const out: Slot[] = [];
  const put = (i: WardrobeItem | undefined, x: number, y: number, w: number, h: number) => i && out.push({ id: i.id, x, y, w, h });

  const main = dress ?? bottom ?? top;
  if (outer) {
    put(outer, 1, 1, 48, 68);
    if (dress) put(dress, 50, 2, 49, 96);
    else {
      put(top, 50, 1, 49, 44);
      put(bottom, 52, 40, 45, 59);
    }
  } else if (dress) put(dress, 4, 1, 60, 98);
  else {
    put(top, 2, 1, 58, 46);
    put(bottom, 8, 43, 48, 56);
  }
  put(shoes, outer ? 1 : 66, 70, outer ? 30 : 32, 29);

  // everything else: bags first, down the free side
  const used = new Set([outer, main, dress ? undefined : top, dress ? undefined : bottom, shoes].map((i) => i?.id));
  const extras = pieces.filter((i) => !used.has(i.id)).sort((a, b) => Number(isBag(b)) - Number(isBag(a)));
  extras.forEach((i, n) => {
    if (outer) put(i, n === 0 ? 31 : 1 + (n - 1) * 14, n === 0 ? 70 : 62, n === 0 ? 20 : 14, n === 0 ? 26 : 14);
    else {
      const h = Math.min(30, 66 / Math.max(1, extras.length));
      put(i, 68, 2 + n * (66 / Math.max(2, extras.length)), 30, h);
    }
  });
  return out;
}
