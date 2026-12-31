// The person on Home: what they can wear and what they say. No React.
import type { DayForecast } from "./weather";
import type { Who } from "../themes/winter/art";
import type { Look } from "../themes/wear";

/** What a tap on the avatar steps through: everyday clothes (null), then each look. */
export const wardrobeFor = (who: Who): (Look | null)[] => [null, "work", "casual", who === "man" ? "suit" : "dress", "luxury"];
export const nextLook = (who: Who, now: Look | null): Look | null => {
  const all = wardrobeFor(who);
  return all[(all.indexOf(now) + 1) % all.length];
};

export const LOOK_NAMES: Record<Look, string> = { work: "Work days", casual: "Casual outfit", suit: "Date night", dress: "Date night", luxury: "Quiet luxury" };

export function bubbleText(day: DayForecast | null, look: Look | null): string {
  if (look) return `${LOOK_NAMES[look]} looks good! ✨`;
  if (!day) return "What shall I wear? ✨";
  if (day.rain >= 40) return "Ready for the rain! ☔";
  if (day.hi < 55) return "Bundled up for the cold ❄️";
  if (day.hi >= 78) return "Keeping cool today ☀️";
  return "A lovely day to dress up ✨";
}
