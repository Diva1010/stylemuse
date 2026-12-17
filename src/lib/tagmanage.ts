import type { WardrobeItem } from "../types";

export type TagKind = "style" | "season" | "occasion" | "own" | "brand" | "subcategory";
export const TAG_KINDS: { kind: TagKind; label: string }[] = [
  { kind: "style", label: "Style" },
  { kind: "season", label: "Season" },
  { kind: "occasion", label: "Occasion" },
  { kind: "own", label: "Your tags" },
  { kind: "brand", label: "Brand" },
  { kind: "subcategory", label: "Subcategory" },
];

const LIST_FIELD = { style: "styleTags", season: "seasonTags", occasion: "occasionTags", own: "tags" } as const;
const key = (s: string) => s.trim().toLowerCase();

const valuesOf = (i: WardrobeItem, kind: TagKind): string[] => {
  if (kind === "brand") return i.brand?.trim() ? [i.brand.trim()] : [];
  if (kind === "subcategory") return i.subcategory?.trim() ? [i.subcategory.trim()] : [];
  return (i[LIST_FIELD[kind]] ?? []).map((t) => t.trim()).filter(Boolean);
};

export interface TagCount {
  tag: string;
  count: number;
}

/** Every value used for this kind with how many pieces carry it (case-insensitive; first spelling seen is shown). */
export function listTags(items: WardrobeItem[], kind: TagKind): TagCount[] {
  const m = new Map<string, TagCount>();
  for (const i of items) {
    for (const t of new Set(valuesOf(i, kind).map(key))) {
      const shown = valuesOf(i, kind).find((x) => key(x) === t) ?? t;
      const cur = m.get(t);
      if (cur) cur.count++;
      else m.set(t, { tag: shown, count: 1 });
    }
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export type TagPatch = Partial<Pick<WardrobeItem, "styleTags" | "seasonTags" | "occasionTags" | "tags" | "brand" | "subcategory">>;

/**
 * Changes for every piece that has `from`: rename it to `to`, or remove it when `to` is empty. Renaming to a tag that
 * already exists merges them (a piece carrying both ends up with one). Brands keep the case typed; everything else is
 * lower-case like the editor saves it.
 */
export function retag(items: WardrobeItem[], kind: TagKind, from: string, to: string): { id: string; patch: TagPatch }[] {
  const f = key(from);
  const next = kind === "brand" ? to.trim() : key(to);
  const out: { id: string; patch: TagPatch }[] = [];
  for (const i of items) {
    if (!valuesOf(i, kind).some((t) => key(t) === f)) continue;
    if (kind === "brand") out.push({ id: i.id, patch: { brand: next } });
    else if (kind === "subcategory") out.push({ id: i.id, patch: { subcategory: next } });
    else {
      const field = LIST_FIELD[kind];
      const seen = new Set<string>();
      const list: string[] = [];
      for (const t of i[field] ?? []) {
        const v = key(t) === f ? next : t.trim();
        if (v && !seen.has(key(v))) {
          seen.add(key(v));
          list.push(v);
        }
      }
      out.push({ id: i.id, patch: { [field]: list } as TagPatch });
    }
  }
  return out;
}
