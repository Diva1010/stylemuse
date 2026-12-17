import { OCCASIONS, type Settings } from "../types";
import { normaliseProfile } from "./profile";
import { categoryFor, inspirationList, occasionCardList } from "./occasions";

export interface Vibe {
  /** Card id: an occasion card's id, or "aes:<Name>" for a style. */
  id: string;
  label: string;
  kind: "occasion" | "style";
}

/** Occasions and styles as one list of choices; a style with the same name as an occasion appears once. */
export function vibeList(s: Settings): Vibe[] {
  const out: Vibe[] = occasionCardList(s).map((c) => ({ id: c.id, label: c.label, kind: "occasion" as const }));
  const seen = new Set(out.map((v) => v.label.toLowerCase()));
  for (const a of inspirationList(s)) {
    if (seen.has(a.toLowerCase())) continue;
    seen.add(a.toLowerCase());
    out.push({ id: `aes:${a}`, label: a, kind: "style" });
  }
  return out;
}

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
