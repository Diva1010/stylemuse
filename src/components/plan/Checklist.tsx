import { useState } from "react";
import { Modal, Thumb } from "../ui";
import type { WardrobeItem } from "../../types";

/** Tick off a day's pieces while getting them ready. Ticks are remembered on this device. */
export function Checklist({ date, dayName, pieces, onClose }: { date: string; dayName: string; pieces: WardrobeItem[]; onClose: () => void }) {
  const key = `stylemuse.ready.${date}`;
  const [ticked, setTicked] = useState<string[]>(() => {
    try {
      const j = JSON.parse(localStorage.getItem(key) ?? "[]");
      return Array.isArray(j) ? j : [];
    } catch {
      return [];
    }
  });
  const toggle = (id: string) => {
    const next = ticked.includes(id) ? ticked.filter((x) => x !== id) : [...ticked, id];
    setTicked(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* not remembered */
    }
  };
  const done = pieces.filter((p) => ticked.includes(p.id)).length;
  return (
    <Modal onClose={onClose}>
      <div className="space-y-3" data-testid="day-checklist">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl">Checklist</h3>
            <p className="text-sm text-stone-500">
              {dayName} · {done} of {pieces.length} ready
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-full bg-stone-100 px-3 py-1 text-stone-600">
            ✕
          </button>
        </div>
        <ul className="space-y-1">
          {pieces.map((p) => (
            <li key={p.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-white p-2">
                <input type="checkbox" className="h-4 w-4 accent-[var(--color-brand)]" checked={ticked.includes(p.id)} onChange={() => toggle(p.id)} />
                <Thumb blob={p.thumb} alt="" className="h-12 w-12" />
                <span className={ticked.includes(p.id) ? "text-stone-400 line-through" : ""}>{p.name}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
