import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LookBoard } from "../LookBoard";
import type { Outfit, WardrobeItem } from "../../types";

const HOLD_MS = 220;
const SLOP = 6;

interface Drag {
  look: Outfit;
  x: number;
  y: number;
  over: string | null;
}

/** The droppable day under the pointer, if any. */
const dayAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]")?.dataset.drop ?? null;

/**
 * Saved looks to drag onto a calendar day. A mouse drags as soon as it moves; a finger holds first, so swiping still
 * scrolls. A plain click or tap plans the look for the selected day.
 */
export function Rack({
  looks,
  byId,
  target,
  onOver,
  onDrop,
  embedded = false,
}: {
  looks: Outfit[];
  byId: Map<string, WardrobeItem>;
  /** The day a tap plans (null when it is in the past). */
  target: { date: string; label: string } | null;
  onOver: (date: string | null) => void;
  onDrop: (look: Outfit, date: string) => void;
  /** Inside another card (phones): no card or title of its own, and smaller looks. */
  embedded?: boolean;
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const stop = useRef<() => void>(() => {});
  const dragged = useRef(false);
  useEffect(() => () => stop.current(), []);

  function down(e: React.PointerEvent, look: Outfit) {
    if (e.button !== 0) return;
    const finger = e.pointerType === "touch";
    const x0 = e.clientX;
    const y0 = e.clientY;
    let at = { x: x0, y: y0 };
    let active = false;
    dragged.current = false;
    const show = () => {
      const over = dayAt(at.x, at.y);
      setDrag({ look, ...at, over });
      onOver(over);
    };
    const begin = () => {
      active = true;
      dragged.current = true;
      document.body.style.userSelect = "none";
      show();
    };
    const hold = finger ? window.setTimeout(begin, HOLD_MS) : 0;
    const move = (ev: PointerEvent) => {
      at = { x: ev.clientX, y: ev.clientY };
      if (active) return show();
      if (Math.hypot(at.x - x0, at.y - y0) <= SLOP) return;
      if (finger) end(); // they are scrolling
      else begin();
    };
    const noScroll = (ev: TouchEvent) => active && ev.preventDefault();
    const key = (ev: KeyboardEvent) => ev.key === "Escape" && end();
    const end = (ev?: Event) => {
      clearTimeout(hold);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("touchmove", noScroll);
      window.removeEventListener("keydown", key);
      document.body.style.userSelect = "";
      if (!active) return;
      active = false;
      // the click that follows this release is ignored; a later one (Enter on the keyboard) is not
      window.setTimeout(() => (dragged.current = false), 0);
      const date = ev?.type === "pointerup" ? dayAt(at.x, at.y) : null;
      setDrag(null);
      onOver(null);
      if (date) onDrop(look, date);
    };
    stop.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("touchmove", noScroll, { passive: false });
    window.addEventListener("keydown", key);
  }

  return (
    <div className={embedded ? "min-w-0" : "card p-4"} data-testid="rack">
      {!embedded && <h3 className="font-display text-lg leading-tight">Quick-Drag Outfit Rack</h3>}
      <p className={`text-stone-500 ${embedded ? "text-[11px]" : "text-xs"}`}>{embedded ? "Hold & drag to a day, or tap to plan" : `Drag a look onto a day${target ? `, or tap it for ${target.label}` : ""}`}</p>
      {looks.length === 0 ? (
        <p className="mt-2 text-sm text-stone-500">Save a look in the AI Stylist and it appears here.</p>
      ) : (
        <div className={`flex overflow-x-auto pb-1 ${embedded ? "gap-1.5 pt-1.5" : "mt-2 gap-2 pt-2"}`}>
          {looks.map((o) => (
            <button
              key={o.id}
              type="button"
              data-testid="rack-look"
              aria-label={target ? `Plan ${o.name} for ${target.label}` : o.name}
              onPointerDown={(e) => down(e, o)}
              onClick={() => !dragged.current && target && onDrop(o, target.date)}
              onContextMenu={(e) => e.preventDefault()}
              className={`${embedded ? "w-[3.4rem]" : "w-[4.6rem]"} shrink-0 cursor-grab select-none rounded-xl border-[1px] border-stone-200 p-1 text-center shadow-sm transition [-webkit-touch-callout:none] hover:-translate-y-0.5 ${drag?.look.id === o.id ? "opacity-40" : ""}`}
              style={{ background: "#fff" }}
            >
              <LookBoard outfit={o} byId={byId} className="mc-mini pointer-events-none !rounded-lg" />
              <span className={`mt-0.5 block truncate ${embedded ? "text-[9px]" : "text-[11px]"}`}>{o.name}</span>
            </button>
          ))}
        </div>
      )}
      {drag &&
        createPortal(
          <div className="mc-ghost pointer-events-none fixed z-50 w-24 rounded-xl p-1 text-center" style={{ left: drag.x - 48, top: drag.y - 138, background: "#fff" }} data-testid="rack-ghost" data-over={drag.over ?? ""}>
            <LookBoard outfit={drag.look} byId={byId} className="!rounded-lg" />
            <span className="block truncate text-[11px]">{drag.look.name}</span>
          </div>,
          document.body,
        )}
    </div>
  );
}
