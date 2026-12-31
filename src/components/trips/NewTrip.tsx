import { useState } from "react";
import type { Settings, WardrobeItem } from "../../types";
import { searchPlaces, type Place } from "../../lib/places";
import { ACTIVITIES, laundrySaving, previewPieces, wardrobeShades } from "../../lib/tripview";
import { LocationInput } from "../LocationInput";
import { normaliseProfile } from "../../lib/profile";
import { DatePass } from "./DatePass";
import { Suitcase } from "./Suitcase";
import { Tips } from "./Tips";

export interface TripForm {
  name: string;
  destination: string;
  destPlace: Place | null;
  startDate: string;
  days: number;
  activities: string;
  laundry: boolean;
}

const QUICK = [
  { label: "Lisbon", flag: "🇵🇹" },
  { label: "Paris", flag: "🇫🇷" },
  { label: "Tokyo", flag: "🇯🇵" },
];
const FIELD = "w-full rounded-lg border-[1px] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand/20";
const fieldStyle = { background: "#fff", borderColor: "#dcd3e4" };
const PLUM = "#5c2347";
const chip = (on: boolean) => ({
  className: "tp-chip rounded-full border-[1px] px-3 py-1.5 text-xs",
  style: on ? { background: PLUM, borderColor: PLUM, color: "#fff" } : { background: "#fff", borderColor: "#dcd3e4" },
});

export function NewTrip({
  form,
  setForm,
  chips,
  setChips,
  items,
  settings,
  error,
  closing,
  onPack,
  onCancel,
}: {
  form: TripForm;
  setForm: (f: TripForm | ((f: TripForm) => TripForm)) => void;
  chips: string[];
  setChips: (c: string[]) => void;
  items: WardrobeItem[];
  settings: Settings;
  error: string;
  /** The case is shutting: the trip is about to be made. */
  closing: boolean;
  onPack: () => void;
  onCancel?: () => void;
}) {
  const [other, setOther] = useState(false);
  const [popped, setPopped] = useState("");
  const lens = normaliseProfile(settings.profile).lens;
  const saving = laundrySaving(form.days, chips, lens);
  const toggle = (label: string) => {
    setPopped(label);
    setChips(chips.includes(label) ? chips.filter((c) => c !== label) : [...chips, label]);
  };
  const pop = (label: string) => (popped === label ? " tp-pop" : "");

  /** A quick pick is looked up like a typed destination, so the forecast gets the right coordinates. */
  function quick(city: string) {
    setForm((f) => ({ ...f, destination: city, destPlace: null }));
    searchPlaces(city)
      .then(([p]) => p && setForm((f) => (f.destination === city ? { ...f, destination: p.label, destPlace: p } : f)))
      .catch(() => {}); // the box itself says the search failed
  }
  const ski = () => {
    if (!chips.includes("Skiing")) setChips([...chips, "Skiing"]);
    setForm((f) => ({ ...f, days: 3, name: f.name || "Ski weekend" }));
  };
  const label = "mb-1 block text-sm font-semibold";

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <div className="card space-y-4 p-4" data-testid="trip-form">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-xl leading-tight">New Trip</h3>
            <p className="text-xs text-stone-500">Design your travel capsule wardrobe</p>
          </div>
          {onCancel && <button type="button" onClick={onCancel} className="text-xs text-brand-dark underline">Cancel</button>}
        </div>

        <div>
          <label htmlFor="trip-dest" className={label}>Where are you heading?</label>
          <LocationInput id="trip-dest" className={FIELD} style={fieldStyle} value={form.destination} place={form.destPlace} onChange={(destination, destPlace) => setForm((f) => ({ ...f, destination, destPlace }))} placeholder="Start typing destination…" />
          <div className="flex flex-wrap gap-1.5">
            {QUICK.map((q) => (
              <button key={q.label} type="button" onClick={() => quick(q.label)} {...chip(false)}>{q.label} <span aria-hidden>{q.flag}</span></button>
            ))}
            <button type="button" onClick={ski} {...chip(false)}>Ski Weekend <span aria-hidden>❄️</span></button>
          </div>
        </div>

        <div>
          <label htmlFor="trip-name" className={label}>Trip name (optional)</label>
          <input id="trip-name" className={FIELD} style={fieldStyle} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Anniversary weekend" />
        </div>

        <div>
          <p className={label}>Dates &amp; duration</p>
          <DatePass start={form.startDate} days={form.days} flight={`${form.startDate}|${form.days}|${form.destPlace?.label ?? ""}`} onChange={(startDate, days) => setForm((f) => ({ ...f, startDate, days }))} />
        </div>

        <div>
          <p className="text-sm font-semibold">What's on the itinerary?</p>
          <p className="mb-2 text-xs text-stone-500">Pick activities to personalise the styling</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Activities">
            {ACTIVITIES.map((a) => {
              const on = chips.includes(a.label);
              const c = chip(on);
              return (
                <button key={a.label} type="button" data-testid="activity" aria-pressed={on} onClick={() => toggle(a.label)} style={c.style} className={c.className + pop(a.label)} onAnimationEnd={() => setPopped("")}>
                  {on && <span aria-hidden>✓ </span>}
                  {a.label} <span aria-hidden>{a.emoji}</span>
                </button>
              );
            })}
            <button type="button" onClick={() => setOther(!other)} aria-expanded={other || !!form.activities} {...chip(false)}>+ Other</button>
          </div>
          {(other || !!form.activities) && (
            <input aria-label="Other activities" className={`${FIELD} mt-2`} style={fieldStyle} value={form.activities} onChange={(e) => setForm((f) => ({ ...f, activities: e.target.value }))} placeholder="e.g. a museum day, a boat trip" />
          )}
        </div>

        <div>
          <p className={label}>Laundry &amp; packing rule</p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button type="button" role="switch" id="trip-laundry" aria-checked={form.laundry} aria-label="Laundry available on trip" onClick={() => setForm((f) => ({ ...f, laundry: !f.laundry }))} className="tp-switch" />
            <span>Laundry available on trip{saving > 0 ? ` (packs ${saving}% less)` : ""}</span>
            <span className="ml-auto rounded-full px-2 py-1 text-[11px]" style={{ background: "#e9f6ec", color: "#2f7048" }} data-testid="laundry-badge">
              {saving === 0 ? "Saves on longer trips" : form.laundry ? "🌿 Packing lighter!" : "🌿 Pack lighter!"}
            </span>
          </div>
        </div>

        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
        <button type="button" data-testid="pack-suitcase" onClick={onPack} disabled={closing} className="w-full rounded-xl px-4 py-3 text-sm font-medium text-white shadow-md disabled:opacity-80" style={{ background: `linear-gradient(90deg, ${PLUM}, #7a3260, ${PLUM})` }}>
          {closing ? "Closing the case…" : "Pack My Suitcase"} <span aria-hidden>→</span>
        </button>
      </div>

      <div className="space-y-3">
        <Suitcase pieces={previewPieces(form.days, form.laundry, chips, lens)} shades={wardrobeShades(items)} closing={closing} />
        <Tips />
      </div>
    </div>
  );
}
