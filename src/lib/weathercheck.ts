// Plain yes/no checks of a look against today's forecast, from what the items say about themselves. No scores.
import type { DayForecast } from "./weather";
import type { WardrobeItem } from "../types";

export const RAIN_AT = 30; // % chance, the same line the forecast text uses
export const COLD_BELOW = 55; // today's high, °F
export const WARM_FROM = 72;

export interface Check {
  id: "outer" | "rain" | "temperature";
  ok: boolean;
  text: string;
}

const words = (i: WardrobeItem) => `${i.subcategory} ${i.name}`.toLowerCase();
const OPEN = /\b(sandals?|slides?|flip[- ]?flops?|open[- ]?toed?|peep[- ]?toe|slingbacks?|mules?|thongs?|espadrilles?)\b/;
const CLOSED = /\b(sneakers?|trainers?|boots?|booties?|loafers?|oxfords?|brogues?|derby|derbies|pumps?|moccasins?|wellies|wellingtons?)\b/;
const WET_BADLY = /\b(suede|satin|silk|velvet|canvas)\b/;
const WARM_MATERIAL = /\b(wool|woollen|cashmere|fleece|down|shearling|sherpa|flannel|corduroy|tweed|thermal|chunky|knit(ted)?)\b/;
const WARM_PIECE = /\b(sweater|jumper|cardigan|hoodie|sweatshirt|turtleneck|puffer|parka)\b/;

export function shoeType(i: WardrobeItem): "open" | "closed" | "unknown" {
  const t = words(i);
  if (OPEN.test(t)) return "open";
  return CLOSED.test(t) ? "closed" : "unknown";
}

const isWarm = (i: WardrobeItem) => WARM_MATERIAL.test(`${i.material} ${words(i)}`.toLowerCase()) || WARM_PIECE.test(words(i)) || (i.seasonTags.includes("winter") && !i.seasonTags.includes("summer"));

export function weatherChecks(pieces: WardrobeItem[], f: DayForecast | null): Check[] {
  if (!f) return []; // no forecast: nothing to tick
  const outer = pieces.some((i) => i.category === "outerwear");
  const out: Check[] = [{ id: "outer", ok: outer, text: outer ? "Outer layer" : "No outer layer" }];
  if (f.rain >= RAIN_AT) {
    const shoes = pieces.find((i) => i.category === "shoes");
    const type = shoes ? shoeType(shoes) : null;
    const suede = !!shoes && WET_BADLY.test(`${shoes.material} ${words(shoes)}`.toLowerCase());
    const ok = type === "closed" && !suede;
    const text = !shoes ? "No shoes" : type === "open" ? "Open shoes" : type === "unknown" ? "Shoe type unknown" : suede ? "Shoes may soak through" : "Closed shoes";
    out.push({ id: "rain", ok, text });
  }
  if (f.hi < COLD_BELOW) {
    const warm = pieces.some((i) => i.category !== "shoes" && i.category !== "accessory" && isWarm(i));
    out.push({ id: "temperature", ok: warm, text: warm ? "Warm pieces" : "Nothing marked warm" });
  } else if (f.hi >= WARM_FROM) {
    const heavy = pieces.some((i) => i.category === "outerwear" || (i.category !== "shoes" && i.category !== "accessory" && isWarm(i)));
    out.push({ id: "temperature", ok: !heavy, text: heavy ? "Has a warm piece" : "Light pieces" });
  }
  return out;
}

/** The short weather tag on a look. Empty without a forecast. */
export function weatherChip(pieces: WardrobeItem[], f: DayForecast | null): string {
  if (!f) return "";
  const checks = weatherChecks(pieces, f);
  if (f.rain >= RAIN_AT) return checks.every((c) => c.id === "temperature" || c.ok) ? "Rain-ready" : "Rain forecast";
  return `${f.hi}°F today`;
}
