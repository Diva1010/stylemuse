import { useEffect, useLayoutEffect, useRef } from "react";
import { hasScroll, restoreScroll, saveScroll } from "./scrollmem";

/**
 * For a page that swaps its list for a detail (or a form for its results) in place: opening the detail starts at the top,
 * and closing it puts the list back where it was scrolled to.
 */
export function useDetailScroll(key: string, open: boolean) {
  const last = useRef(0);
  const was = useRef(open);
  useEffect(() => {
    if (open) return;
    const on = () => void (last.current = window.scrollY);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [open]);
  // Layout effect: runs before the browser has clamped the scroll position to the shorter page.
  useLayoutEffect(() => {
    if (open && !was.current) {
      saveScroll(key, last.current);
      window.scrollTo({ top: 0 });
    }
    was.current = open;
  }, [key, open]);
  useEffect(() => {
    if (open || !hasScroll(key)) return;
    return restoreScroll(key);
  }, [key, open]);
}
