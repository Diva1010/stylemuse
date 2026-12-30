import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../db";
import { addNote } from "../../lib/calendar";
import { localDate } from "../../lib/wear";
import { PlanSheet } from "../PlanSheet";
import { Btn, Modal } from "../ui";
import type { Outfit, Settings, WardrobeItem } from "../../types";

export const dayName = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

/** First which day, then the app's plan sheet for that day with this look picked. The look is saved when it is scheduled. */
export function ScheduleFlow({ look, byId, settings, onClose, onDone }: { look: Outfit; byId: Map<string, WardrobeItem>; settings: Settings; onClose: () => void; onDone: (date: string) => void }) {
  const today = localDate();
  const next = new Date();
  next.setDate(next.getDate() + 1);
  const tomorrow = localDate(next);
  const [date, setDate] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const existing = useLiveQuery(async () => (date ? ((await db.plans.get(date)) ?? null) : null), [date]);

  if (!date)
    return (
      <Modal onClose={onClose}>
        <div className="space-y-4" data-testid="schedule-day">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-2xl">Which day?</h3>
              <p className="text-sm text-stone-500">Schedule "{look.name}"</p>
            </div>
            <button type="button" aria-label="Close" onClick={onClose} className="rounded-full bg-stone-100 px-3 py-1 text-stone-600">
              ✕
            </button>
          </div>
          <div className="flex gap-2">
            <Btn onClick={() => setDate(today)}>Today</Btn>
            <Btn onClick={() => setDate(tomorrow)}>Tomorrow</Btn>
          </div>
          <div className="flex items-end gap-2">
            <label className="grow text-sm">
              <span className="mb-1 block text-stone-600">Or pick a date</span>
              <input type="date" min={today} value={custom} onChange={(e) => setCustom(e.target.value)} className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2" />
            </label>
            <Btn variant="ghost" disabled={!custom || custom < today} onClick={() => setDate(custom)}>
              Continue
            </Btn>
          </div>
        </div>
      </Modal>
    );
  if (existing === undefined) return null;
  return (
    <PlanSheet
      chooseOnly
      date={date}
      dayName={dayName(date)}
      choices={[look]}
      byId={byId}
      current={{ date, outfitId: look.id, ...(existing?.occasion ? { occasion: existing.occasion } : {}) }}
      replacing={!!existing && existing.outfitId !== look.id}
      settings={settings}
      busy={false}
      error=""
      onClose={onClose}
      onSave={async (outfitId, occasion, note) => {
        const kept = await db.outfits.get(look.id);
        await db.outfits.put({ ...(kept ?? look), saved: true });
        await db.plans.put({ date, outfitId, ...(occasion ? { occasion } : {}) });
        if (note.trim()) await addNote(date, note);
        onDone(date);
      }}
      onAi={() => undefined}
      onCreate={() => undefined}
    />
  );
}
