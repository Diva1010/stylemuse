import type { Lens } from "../types";
import { audienceWord } from "./products";

/** What to search Google Images for each "Select your vibe" tile. */
const WORDS = {
  Chic: "chic street style outfit",
  Casual: "casual outfit jeans and sweater",
  Elegant: "elegant evening outfit",
  Sporty: "sporty chic outfit",
  Parisian: "parisian style outfit striped top beret",
  "Date Night": "date night outfit",
} as const;

export type VibeTitle = keyof typeof WORDS;

export const vibeQuery = (title: VibeTitle, lens: Lens): string => `${audienceWord(undefined, lens)} ${WORDS[title]}`.trim();
