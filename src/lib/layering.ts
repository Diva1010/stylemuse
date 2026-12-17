import type { WardrobeItem } from "../types";

export type FitClass = "fitted" | "loose" | "unknown";

const FITTED = /\b(fitted|slim|tight|bodycon|body-con|skinny|snug|form[- ]?fitting|close[- ]fitting|second[- ]skin|ribbed|clingy)\b/;
const LOOSE = /\b(loose|oversized|over-sized|relaxed|boxy|baggy|flowy|flowing|wide|billowy|slouchy|a-line|swing|smock|tent|open)\b/;
// dresses that are normally worn with a layer underneath
const UNDER_OK = /\b(sleeveless|pinafore|slip|strappy|spaghetti|halter|tank|apron|strapless|camisole|cami|jumper dress)\b/;

const text = (it: WardrobeItem) => `${it.fit ?? ""} ${it.silhouette ?? ""}`.toLowerCase();

/** Reads the free-text fit and silhouette fields. "Unknown" when they say nothing useful. */
export function fitClass(it: WardrobeItem): FitClass {
  const t = text(it);
  if (FITTED.test(t) && !LOOSE.test(t)) return "fitted";
  if (LOOSE.test(t) && !FITTED.test(t)) return "loose";
  return "unknown";
}

/** True for dresses that are meant to have something worn under them (sleeveless, pinafore, slip, strappy...). */
export function dressTakesLayerUnder(dress: WardrobeItem): boolean {
  return UNDER_OK.test(`${dress.name} ${dress.subcategory} ${dress.silhouette ?? ""}`.toLowerCase());
}

/**
 * A fitted top cannot go over a fitted dress. It is fine under a dress made for layering (sleeveless, pinafore, slip),
 * or under a loose dress. Only pieces with a known fit are judged: an empty fit field is never rejected.
 */
export function layeringProblem(top: WardrobeItem, dress: WardrobeItem): string | null {
  if (fitClass(top) !== "fitted") return null;
  if (dressTakesLayerUnder(dress) || fitClass(dress) === "loose") return null;
  return `"${top.name}" is a fitted top and cannot be worn with "${dress.name}": a fitted top does not layer over a dress. Use a loose, oversized or open top, or drop the top.`;
}
