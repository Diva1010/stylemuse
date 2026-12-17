import { CURATED_TRENDS, type Audience, type CuratedTrend, type Garment, type LookPiece } from "../data/trends";
import type { Category, Lens } from "../types";
import type { TrendReport } from "./trends";

export const LIVE_KEY = "stylemuse.trends";
const PREF_KEY = "stylemuse.trends.live"; // "0" = the person chose the curated list
export const LIVE_MAX_DAYS = 21;

export function loadLive(): TrendReport | null {
  try {
    const r = JSON.parse(localStorage.getItem(LIVE_KEY) ?? "null");
    return r && Array.isArray(r.trends) && Array.isArray(r.sources) ? r : null;
  } catch {
    return null;
  }
}
export const liveWanted = (): boolean => localStorage.getItem(PREF_KEY) !== "0";
export const setLiveWanted = (on: boolean) => {
  try {
    localStorage.setItem(PREF_KEY, on ? "1" : "0");
  } catch {
    /* not remembered */
  }
};

const TAG: Record<Category, string> = { top: "Tops", bottom: "Bottoms", dress: "Dresses", outerwear: "Outerwear", shoes: "Shoes", accessory: "Accessories", other: "Style" };
const STOP = new Set(["with", "and", "the", "for", "style", "styled", "look", "piece", "pieces", "your", "plain", "simple", "midi", "mini", "maxi", "long", "short", "wide", "leg", "high", "low", "fitted", "relaxed", "cropped", "oversized", "light", "dark", "chunky", "slim", "soft", "classic"]);
const COLOURS = new Set(["black", "white", "cream", "beige", "ivory", "grey", "gray", "navy", "blue", "red", "pink", "purple", "plum", "yellow", "butter", "green", "olive", "brown", "tan", "camel", "khaki", "orange", "burgundy", "lavender", "silver", "gold"]);

const words = (s: string) => [...new Set(s.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3 && !STOP.has(w)))];

/** What to draw as a sticker for a piece, from its words (the category when nothing fits). */
export function garmentFor(category: Category, label: string): Garment {
  const t = label.toLowerCase();
  const pick = (re: RegExp, g: Garment) => (re.test(t) ? g : null);
  return (
    pick(/jean|denim/, "jeans") ??
    pick(/trouser|pant|slack|chino|jogger/, "trousers") ??
    pick(/skirt|kilt/, "skirt") ??
    pick(/boot/, "boots") ??
    pick(/sneaker|trainer|flat|loafer|sandal|heel|shoe/, "sneakers") ??
    pick(/bag|tote|clutch|purse/, "bag") ??
    pick(/belt/, "belt") ??
    pick(/scarf|shawl/, "scarf") ??
    pick(/earring|hoop/, "earrings") ??
    pick(/sunglass|glasses/, "sunglasses") ??
    pick(/necklace|chain|pendant/, "necklace") ??
    pick(/coat|trench|parka|puffer/, "coat") ??
    pick(/jacket|blazer|cardigan|bomber/, "jacket") ??
    pick(/sweater|knit|jumper|pullover|turtleneck/, "knit") ??
    pick(/shirt|blouse|button/, "shirt") ??
    ({ top: "tee", bottom: "trousers", dress: "skirt", outerwear: "coat", shoes: "boots", accessory: "bag", other: "tee" } as Record<Category, Garment>)[category]
  );
}

/** What an owned item must mention to stand for a piece: one of its nouns, and its colour when it names one ("white midi skirt": a skirt AND white). */
export function pieceGroups(label: string): string[][] {
  const ws = words(label);
  const colours = ws.filter((w) => COLOURS.has(w));
  const nouns = ws.filter((w) => !COLOURS.has(w));
  const groups = [nouns.length ? nouns : ws.length ? ws : [label.toLowerCase()]];
  if (colours.length) groups.push(colours);
  return groups;
}

/** A live trend as the same shape the curated ones have, so the cards and the detail page treat both alike. */
export function liveTrends(rep: TrendReport): CuratedTrend[] {
  const audience: Audience[] | undefined = rep.lens === "women" ? ["women"] : rep.lens === "men" ? ["men"] : undefined;
  const out: CuratedTrend[] = [];
  rep.trends.forEach((t, i) => {
    if (!t.pieces || t.pieces.length < 2) return;
    const look: LookPiece[] = t.pieces.map((p, j) => ({
      id: `p${j}`,
      label: p.label.charAt(0).toUpperCase() + p.label.slice(1),
      garment: garmentFor(p.category, p.label),
      categories: p.category === "top" ? ["top", "outerwear"] : [p.category],
      groups: pieceGroups(p.label),
      hero: j === 0,
    }));
    out.push({
      id: `live-${i}`,
      name: t.name,
      tag: TAG[t.pieces[0].category],
      photo: t.photo,
      what: t.what,
      howToWear: t.howToWear,
      lookFor: t.lookFor,
      look,
      climate: [],
      audience,
      match: { groups: pieceGroups(t.pieces[0].label) },
      sources: rep.sources.length ? rep.sources : [{ title: "Google Search (via Gemini)", url: "https://www.google.com/search?q=fashion+trends" }],
    });
  });
  return out;
}

export interface ActiveTrends {
  trends: CuratedTrend[];
  live: boolean;
  /** When the live list was checked. */
  checked?: number;
}

/** The live list when there is a recent one for this place that the person has not switched off; else the curated list. */
export function activeTrends(rep: TrendReport | null, place: string, wantLive = liveWanted(), now = Date.now(), lens: Lens = "all"): ActiveTrends {
  if (rep && wantLive && (rep.lens ?? "all") === lens && now - rep.createdAt <= LIVE_MAX_DAYS * 86400000 && rep.key.split("|")[1] === place) {
    const live = liveTrends(rep);
    if (live.length >= 2) return { trends: live, live: true, checked: rep.createdAt };
  }
  return { trends: CURATED_TRENDS, live: false };
}

export const findTrend = (id: string): CuratedTrend | undefined => CURATED_TRENDS.find((t) => t.id === id) ?? liveTrends(loadLive() ?? { trends: [], sources: [], createdAt: 0, key: "" }).find((t) => t.id === id);
