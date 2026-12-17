import { db } from "../db";
import type { Settings, WardrobeItem } from "../types";
import type { StyleContext } from "./stylist";
import { localDate, lastWornMap, recentCombos, recentCoreIds, wearHints } from "./wear";

/** The rotation hints (soft/hard) for a stylist request, from the wear log and the user's rotation settings. */
export async function buildWearContext(settings: Settings, all: WardrobeItem[], opts: { even?: boolean } = {}): Promise<StyleContext["wear"]> {
  // `even`: the Rotation builder exists to rotate, so it uses the hints even when the Stylist's rotation is off
  if (settings.rotationMode === "off" && !opts.even) return undefined;
  const wears = await db.wears.toArray();
  const today = localDate();
  const days = Math.max(1, Math.round(settings.rotationDays) || 1);
  return {
    ...wearHints(all, wears, today, days),
    combos: recentCombos(wears, today, days),
    lastWorn: lastWornMap(wears),
    today,
    hard: settings.rotationMode === "hard" ? { recentCoreIds: recentCoreIds(all, wears, today, days) } : undefined,
  };
}
