import { OCCASIONS, type Settings } from "../types";
import { normaliseProfile } from "./profile";
import { categoryFor } from "./occasions";

export interface Vibe {
  /** Card id: an occasion card's id, or "aes:<Name>" for a style. */
  id: string;
  label: string;
  kind: "occasion" | "style";
}

/** The four vibes on Home: the ones that suit both men and women most often. Fixed on purpose, so the dashboard stays simple. */
const VIBES: Vibe[] = [
  { id: "work", label: "Work Days", kind: "occasion" },
  { id: "weekend", label: "Casual Outfit", kind: "occasion" },
  { id: "date", label: "Date Night", kind: "occasion" },
  { id: "aes:Quiet Luxury", label: "Quiet Luxury", kind: "style" },
];
export const vibeList = (_s?: Settings): Vibe[] => VIBES;

export interface VibePrefill {
  request: string;
  occasion: string;
  presets: string[];
}

/** What the Stylist form should hold for the chosen vibes: styles become presets, the first occasion fills the occasion. */
export function vibePrefill(ids: string[], s: Settings): VibePrefill {
  const cats = ids.map((id) => categoryFor(id, s)).filter((c): c is NonNullable<typeof c> => !!c);
  const styles = cats.filter((c) => c.field === "aesthetic");
  const occasions = cats.filter((c) => c.field !== "aesthetic");
  const presets = styles.length > 0 ? styles.map((c) => c.label) : normaliseProfile(s.profile).aesthetics.slice(0, 2);
  const first = occasions[0]?.occasion ?? "";
  const request = occasions.length > 0 ? occasions.map((c) => c.request).join(". ") : `A ${styles.map((c) => c.label.toLowerCase()).join(" and ")} look`;
  return { request, occasion: (OCCASIONS as readonly string[]).includes(first) ? first : "", presets };
}
