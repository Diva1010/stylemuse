import { useState } from "react";
import type { Outfit, PlanDay, Settings, WardrobeItem } from "../types";
import { LookBoard } from "./LookBoard";
import { Btn, Modal } from "./ui";

const OCCASIONS = ["Work", "Dinner", "Date Night", "Casual"];
type Mode = "choose" | "ai" | "create";

/** Bottom sheet for one day: pick an existing look (the easy path), ask for an AI suggestion, or open the Stylist for a new look. */
export function PlanSheet({
  date,
  dayName,
  choices,
  byId,
  current,
  settings,
  busy,
  error,
  onClose,
  onSave,
  onAi,
  onCreate,
  chooseOnly = false,
  replacing = false,
}: {
  date: string;
  dayName: string;
  choices: Outfit[];
  byId: Map<string, WardrobeItem>;
  current?: PlanDay;
  settings: Settings;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (outfitId: string, occasion: string, note: string) => void | Promise<void>;
  onAi: (occasion: string, note: string) => void | Promise<void>;
  onCreate: (occasion: string, note: string) => void;
  /** Only "pick a look": used when the caller already knows which one. */
  chooseOnly?: boolean;
  replacing?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("choose");
  const [occasion, setOccasion] = useState(current?.occasion ?? "");
  const [pick, setPick] = useState<string>(current?.outfitId ?? "");
  const [note, setNote] = useState("");
  const match = (o: Outfit) => !!occasion && (o.occasion ?? "").toLowerCase().includes(occasion.toLowerCase().replace(" night", ""));
  const sorted = [...choices].sort((a, b) => Number(match(b)) - Number(match(a)));
  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === m}
      onClick={() => setMode(m)}
      className={`rounded-full px-3 py-1.5 text-sm transition ${mode === m ? "bg-brand text-white" : "bg-white text-stone-700 ring-1 ring-stone-200"}`}
    >
      {label}
    </button>
  );
  return (
    <Modal onClose={onClose}>
      <div className="space-y-4" data-testid="plan-sheet" data-date={date}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl">Plan this day</h3>
            <p className="text-sm text-stone-500">Choose or create an outfit for {dayName}</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-full bg-stone-100 px-3 py-1 text-stone-600">
            ✕
          </button>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Occasion">
          {OCCASIONS.map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={occasion === o}
              onClick={() => setOccasion(occasion === o ? "" : o)}
              className={`rounded-full px-3 py-1 text-xs transition ${occasion === o ? "bg-lavender text-brand-dark ring-1 ring-brand/40" : "bg-white text-stone-600 ring-1 ring-stone-200"}`}
            >
              {o}
            </button>
          ))}
        </div>

        {!chooseOnly && (
          <div className="flex flex-wrap gap-2">
            {tab("choose", "Choose from wardrobe")}
            {tab("ai", "Get AI suggestion")}
            {tab("create", "Create new look")}
          </div>
        )}
        {replacing && <p className="text-sm text-amber-800">This replaces the look already planned for that day.</p>}

        {mode === "choose" &&
          (sorted.length === 0 ? (
            <p className="text-sm text-stone-500">No looks yet. Try "Get AI suggestion" or "Create new look".</p>
          ) : (
            <ul className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto">
              {sorted.map((o) => {
                                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      data-testid="plan-choice"
                      aria-pressed={pick === o.id}
                      onClick={() => setPick(o.id)}
                      className={`w-full rounded-xl border p-1.5 text-left transition ${pick === o.id ? "border-brand bg-lavender/30 ring-1 ring-brand" : "border-stone-200 bg-white hover:border-stone-400"}`}
                    >
                      <LookBoard outfit={o} byId={byId} className="!rounded-lg" />
                      <span className="mt-1 block truncate text-xs font-medium">{o.name}</span>
                      <span className="block truncate text-[11px] text-stone-400">{o.saved ? "saved" : "recent"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ))}

        {mode === "ai" && (
          <div className="space-y-2 rounded-xl bg-stone-50 p-3 text-sm text-stone-600">
            <p>The stylist builds one look for {dayName} from your wardrobe, using that day's weather and calendar, and avoiding pieces already planned this week{occasion ? `. Occasion: ${occasion}` : ""}.</p>
            {!settings.apiKey && <p className="text-xs text-amber-800">Add your Gemini key in Settings first.</p>}
            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-red-800" data-testid="day-error">
                {error}
              </p>
            )}
          </div>
        )}

        {mode === "create" && (
          <div className="rounded-xl bg-stone-50 p-3 text-sm text-stone-600">
            <p>Opens the Stylist with {dayName}{occasion ? ` and "${occasion}"` : ""} filled in. When a look comes back, press "Plan for {dayName}" on it.</p>
          </div>
        )}

        <label className="block text-sm">
          <span className="mb-1 block text-stone-600">Add notes (optional)</span>
          <input className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm" data-testid="sheet-note" placeholder="e.g. meeting with team" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        {mode === "choose" && (
          <Btn onClick={() => pick && onSave(pick, occasion, note)} disabled={!pick}>
            Save for {dayName}
          </Btn>
        )}
        {mode === "ai" && (
          <Btn onClick={() => onAi(occasion, note)} disabled={busy || !settings.apiKey}>
            {busy ? "Styling…" : `Suggest a look for ${dayName}`}
          </Btn>
        )}
        {mode === "create" && <Btn onClick={() => onCreate(occasion, note)}>Open the Stylist</Btn>}
      </div>
    </Modal>
  );
}
