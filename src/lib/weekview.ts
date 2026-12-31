// What the week view shows beside the days: forecast headline, plan progress and quick suggestions. No React.
import { neglectedPieces } from "./rotation";
import { parseDay } from "./plan";
import { COLD_BELOW, RAIN_AT } from "./weathercheck";
import type { DayForecast } from "./weather";
import type { Outfit, WardrobeItem, WearLog } from "../types";

export interface Outlook {
  headline: string; // "Rainy week ahead"
  avgHigh: number;
  avgRain: number;
}

export function weekOutlook(days: DayForecast[]): Outlook | null {
  if (!days.length) return null;
  const mean = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  const wet = days.filter((d) => d.rain >= RAIN_AT).length;
  const avgHigh = mean(days.map((d) => d.hi));
  const headline = wet * 2 > days.length ? "Rainy week ahead" : wet ? `Rain on ${wet} day${wet > 1 ? "s" : ""}` : avgHigh < COLD_BELOW ? "Cold, dry week" : "Dry week ahead";
  return { headline, avgHigh, avgRain: mean(days.map((d) => d.rain)) };
}

/** Pieces in this week's looks that had gone unworn for 30+ days. */
export function rotatedCount(looks: Outfit[], items: WardrobeItem[], wears: WearLog[], today: string): number {
  const planned = new Set(looks.flatMap((o) => o.items.map((r) => r.itemId)));
  return neglectedPieces(items, wears, today).filter((n) => planned.has(n.item.id)).length;
}

export interface Suggestion {
  label: string;
  /** Style the day around this owned piece... */
  pin?: string;
  /** ...or in this mood. */
  request?: string;
  occasion?: string;
}

const KNIT = /\b(knit|sweater|jumper|cardigan|hoodie|wool|cashmere|fleece|turtleneck)\b/i;

/** Two quick starts for an empty day: moods at the weekend, else owned pieces that suit the weather. */
export function suggestions(date: string, items: WardrobeItem[], f: DayForecast | undefined, taken: Set<string> = new Set()): Suggestion[] {
  const dow = parseDay(date).getDay();
  if (dow === 6 || dow === 0)
    return [
      { label: "Casual Night", request: "A relaxed evening-out look.", occasion: "Dinner" },
      { label: "Dressy", request: "A dressed-up look.", occasion: "Party" },
    ];
  const chilly = !f || f.hi < 65 || f.rain >= RAIN_AT;
  // pieces not yet in this week's plan first; a small wardrobe falls back to the rest
  const of = (...cats: string[]) => {
    const all = items.filter((i) => cats.includes(i.category));
    const free = all.filter((i) => !taken.has(i.id));
    return free.length ? free : all;
  };
  const layers = of("outerwear");
  const tops = of("top", "dress");
  const knit = (i: WardrobeItem) => KNIT.test(`${i.name} ${i.subcategory} ${i.material}`);
  const picks = chilly ? [tops.find(knit) ?? items.find((i) => i.category === "top" && knit(i)), layers[dow % Math.max(1, layers.length)]] : [tops[dow % Math.max(1, tops.length)], of("bottom")[0]];
  return picks.filter((i): i is WardrobeItem => !!i).map((i) => ({ label: i.name, pin: i.id }));
}
