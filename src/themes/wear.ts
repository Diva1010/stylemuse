// Dragging a vibe card onto the person in the theme: which piece each card carries, and the drag itself.
// The Home cards start the drag; the theme scene listens for WEAR_EVENT, draws the piece in flight and puts it on.
import type { Lens } from "../types";

/** A whole look. Putting one on replaces whatever was worn before; null is the everyday winter outfit. */
export type Look = "work" | "casual" | "suit" | "dress" | "luxury";

export interface WearDrag {
  phase: "move" | "drop" | "cancel";
  look: Look;
  x: number;
  y: number;
}

export const WEAR_EVENT = "stylemuse:wear";

export function lookFor(vibeId: string, lens: Lens): Look | null {
  if (vibeId === "work") return "work";
  if (vibeId === "weekend") return "casual";
  if (vibeId === "date") return lens === "women" ? "dress" : "suit";
  if (vibeId === "aes:Quiet Luxury") return "luxury";
  return null;
}

const SLOP = 8;
const HOLD_MS = 260;

/**
 * Follow a press on a card. A mouse drags once it moves; a finger has to hold first, so swiping still scrolls the page.
 * A plain click or tap is left alone.
 */
export function startWearDrag(down: { button: number; clientX: number; clientY: number; pointerType: string }, look: Look) {
  if (down.button !== 0) return;
  const finger = down.pointerType === "touch";
  const x0 = down.clientX;
  const y0 = down.clientY;
  let x = x0;
  let y = y0;
  let active = false;
  const send = (phase: WearDrag["phase"]) => window.dispatchEvent(new CustomEvent<WearDrag>(WEAR_EVENT, { detail: { phase, look, x, y } }));
  const begin = () => {
    active = true;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
    send("move");
  };
  const hold = finger ? window.setTimeout(begin, HOLD_MS) : 0;
  const move = (e: PointerEvent) => {
    x = e.clientX;
    y = e.clientY;
    if (active) return send("move");
    if (Math.hypot(x - x0, y - y0) <= SLOP) return;
    if (finger) end(); // they are scrolling
    else begin();
  };
  const noScroll = (e: TouchEvent) => {
    if (active) e.preventDefault();
  };
  const noMenu = (e: Event) => e.preventDefault();
  const end = (e?: Event) => {
    clearTimeout(hold);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    window.removeEventListener("touchmove", noScroll);
    window.removeEventListener("contextmenu", noMenu, true);
    if (!active) return;
    send(e?.type === "pointerup" ? "drop" : "cancel");
    document.body.style.userSelect = "";
    document.body.style.cursor = "";
    // the click that follows the drag must not also select the card
    const eat = (ev: Event) => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    window.addEventListener("click", eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", eat, { capture: true }), 60);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
  window.addEventListener("touchmove", noScroll, { passive: false });
  window.addEventListener("contextmenu", noMenu, true);
}
