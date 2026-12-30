import { useEffect } from "react";
import { Modal, Thumb } from "../ui";
import type { WardrobeItem } from "../../types";

/** The user's own pieces for one slot. */
export function ItemPicker({ title, items, offLimits, onPick, onClose }: { title: string; items: WardrobeItem[]; offLimits?: string; onPick: (i: WardrobeItem) => void; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <Modal onClose={onClose}>
      <div className="space-y-3" role="dialog" aria-label={title} data-testid="item-picker">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-2xl">{title}</h3>
          <button type="button" autoFocus aria-label="Close" onClick={onClose} className="rounded-full bg-stone-100 px-3 py-1 text-stone-600">
            ✕
          </button>
        </div>
        {items.length === 0 ? (
          <p className="text-sm text-stone-600">You don't have one of these yet.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {items.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => onPick(i)} aria-label={`Choose ${i.name}${i.id === offLimits ? " (off limits today)" : ""}`} className="w-full rounded-xl border-[1px] border-stone-200 p-1.5 text-left hover:border-brand">
                  <Thumb blob={i.thumb ?? i.image} alt="" className="aspect-square w-full" />
                  <span className="mt-1 block truncate text-xs">{i.name}</span>
                  {i.id === offLimits && <span className="block text-[11px] font-medium text-amber-800">Off limits today</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
