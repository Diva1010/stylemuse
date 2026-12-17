import type { WardrobeItem } from "../types";

export interface Filters {
  colour: string;
  season: string;
  occasion: string;
  style: string;
  tag: string;
}
export const NO_FILTERS: Filters = { colour: "", season: "", occasion: "", style: "", tag: "" };
export const RECENT_ADD_DAYS = 14;

const norm = (s: string) => s.trim().toLowerCase();
const uniq = (xs: string[]) => [...new Set(xs.map(norm).filter(Boolean))];

/** Distinct values in use, most common first, so the dropdowns only offer what exists. */
export function facets(items: WardrobeItem[]) {
  const count = (pick: (i: WardrobeItem) => string[]) => {
    const m = new Map<string, number>();
    for (const it of items) for (const v of uniq(pick(it))) m.set(v, (m.get(v) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  return {
    colour: count((i) => i.colours),
    season: count((i) => i.seasonTags),
    occasion: count((i) => i.occasionTags),
    style: count((i) => i.styleTags),
    tag: count((i) => i.tags ?? []),
  };
}

export function matchesFilters(it: WardrobeItem, f: Filters): boolean {
  const has = (vals: string[], want: string) => !want || uniq(vals).includes(norm(want));
  return has(it.colours, f.colour) && has(it.seasonTags, f.season) && has(it.occasionTags, f.occasion) && has(it.styleTags, f.style) && has(it.tags ?? [], f.tag);
}

export const activeFilterCount = (f: Filters) => Object.values(f).filter(Boolean).length;

export function addedRecently(it: WardrobeItem, now = Date.now(), days = RECENT_ADD_DAYS): boolean {
  return now - it.createdAt <= days * 86_400_000;
}
