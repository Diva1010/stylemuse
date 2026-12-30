import { useEffect, useState } from "react";
import type { SectionId } from "../../lib/closet";

/** Sections whose pieces hang; everything else stands on a shelf. */
export const HANGS = new Set<SectionId>(["coats", "tops", "shirts", "skirts-pants", "trousers", "bottoms", "suits", "dresses"]);

export const itemCount = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

/** Inline, because the glass theme would make a white class see-through. */
export const PILL = { background: "rgba(255, 252, 249, 0.94)" };

export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const change = () => setOn(m.matches);
    change();
    m.addEventListener("change", change);
    return () => m.removeEventListener("change", change);
  }, [query]);
  return on;
}
