import { EMPTY_PROFILE, STYLE_PRESETS, type Settings, type StyleProfile } from "../types";

/** Comfort / fit rules the user can tick. Each maps to a plain sentence for the stylist. `opposite` keeps contradictory pairs from both being on. */
export const COMFORT_RULES: { key: string; label: string; text: string; opposite?: string }[] = [
  { key: "no-heels", label: "No heels", text: "No heels; prefer flat or low shoes" },
  { key: "comfy-shoes", label: "Comfortable shoes", text: "Shoes must be comfortable for walking" },
  { key: "trousers", label: "Prefer trousers", text: "Prefer trousers over skirts and dresses", opposite: "dresses" },
  { key: "dresses", label: "Prefer dresses & skirts", text: "Prefer dresses and skirts over trousers", opposite: "trousers" },
  { key: "layers", label: "Prefer layering", text: "Prefer layered looks" },
  { key: "modest", label: "Dress modestly", text: "Dress modestly: covered shoulders and knees" },
  { key: "cold", label: "I run cold", text: "I run cold: favour warmer layers", opposite: "warm" },
  { key: "warm", label: "I run warm", text: "I run warm: favour lighter, breathable pieces", opposite: "cold" },
];

/** Old saved settings have no profile, or a partial one: fill the gaps and drop unknown values. */
export function normaliseProfile(p: Partial<StyleProfile> | undefined): StyleProfile {
  const known = new Set(COMFORT_RULES.map((r) => r.key));
  const presets = new Set<string>(STYLE_PRESETS);
  return {
    lens: (["women", "men", "neutral", "all"] as const).find((l) => l === p?.lens) ?? "all",
    aesthetics: (p?.aesthetics ?? []).filter((a) => presets.has(a)),
    likeColours: typeof p?.likeColours === "string" ? p.likeColours : EMPTY_PROFILE.likeColours,
    avoidColours: typeof p?.avoidColours === "string" ? p.avoidColours : EMPTY_PROFILE.avoidColours,
    comfort: (p?.comfort ?? []).filter((k) => known.has(k)),
    budget: typeof p?.budget === "string" ? p.budget : "",
  };
}

/** Ticks a rule, switching off its opposite. */
export function toggleComfort(cur: string[], key: string): string[] {
  if (cur.includes(key)) return cur.filter((k) => k !== key);
  const opp = COMFORT_RULES.find((r) => r.key === key)?.opposite;
  return [...cur.filter((k) => k !== opp), key];
}

/** The single "user preferences" string sent to the stylist, Elevate and Gaps. Empty string if nothing is set. */
export function preferenceText(s: Pick<Settings, "profile" | "preferences">): string {
  const p = normaliseProfile(s.profile);
  const lines: string[] = [];
  if (p.aesthetics.length) lines.push(`Favourite aesthetics: ${p.aesthetics.join(", ")}`);
  if (p.likeColours.trim()) lines.push(`Preferred colours: ${p.likeColours.trim()}`);
  if (p.avoidColours.trim()) lines.push(`AVOID these colours: ${p.avoidColours.trim()}`);
  for (const k of p.comfort) {
    const r = COMFORT_RULES.find((x) => x.key === k);
    if (r) lines.push(r.text);
  }
  if (s.preferences?.trim()) lines.push(s.preferences.trim());
  return lines.join(". ");
}
