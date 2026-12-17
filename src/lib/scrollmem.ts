// Remembers where a page was scrolled when you opened something from it, so Back puts you at the same spot.
// Pages are rebuilt when you return, and their cards fill in a moment later and shift things, so the position is
// re-applied for a short while; touching the screen stops it at once.
const mem = new Map<string, number>();

export const saveScroll = (key: string, y: number = window.scrollY) => void mem.set(key, y);
export const forgetScroll = (key: string) => void mem.delete(key);
export const hasScroll = (key: string) => mem.has(key);

/** Scroll to the remembered spot for `key` (top if none) and keep it there for a moment. Returns a cancel function. */
export function restoreScroll(key: string, forMs = 1500): () => void {
  const y = mem.get(key) ?? 0;
  mem.delete(key);
  window.scrollTo({ top: y });
  if (y === 0) return () => undefined;
  const started = Date.now();
  const stop = () => {
    clearInterval(t);
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchstart", stop);
  };
  const t = setInterval(() => {
    if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y });
    if (Date.now() - started > forMs) stop();
  }, 40);
  window.addEventListener("wheel", stop, { once: true, passive: true });
  window.addEventListener("touchstart", stop, { once: true, passive: true });
  return stop;
}
