import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { uid } from "../lib/util";
import { useDetailScroll } from "../lib/useDetailScroll";
import { imageSearchUrl } from "../lib/elevate";
import { addDays, dayLabel } from "../lib/plan";
import { preferenceText } from "../lib/profile";
import { capsuleStats, forecastDaysNeeded, generatePackingPlan, planIsStale, tripDates, tripRange, tripWeatherText } from "../lib/trip";
import { weatherTarget } from "../lib/places";
import { fetchForecast } from "../lib/weather";
import { localDate } from "../lib/wear";
import type { Outfit, Settings, Trip, TripOutfit, WardrobeItem } from "../types";
import { OutfitCard } from "./OutfitCard";
import { LocationInput } from "./LocationInput";
import { validPlace, type Place } from "../lib/places";
import { pseudoOutfit } from "../lib/boardimage";
import { LookBoard } from "./LookBoard";
import { Btn, Field, Modal, Thumb, inputCls } from "./ui";

const CAT_ORDER = ["top", "dress", "bottom", "outerwear", "shoes", "accessory", "other"];

interface TripForm {
  name: string;
  destination: string;
  destPlace: Place | null;
  startDate: string;
  days: number;
  activities: string;
  laundry: boolean;
}

/** Checks the form; returns an error message or the cleaned values. */
function checkTripForm(f: TripForm): { error: string } | { days: number } {
  const days = Math.round(Number(f.days));
  if (!f.destination.trim()) return { error: "Add a destination: type 3 letters and pick a place from the list." };
  if (!validPlace(f.destination, f.destPlace)) return { error: "Pick the destination from the suggestions list so the forecast uses the right place." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.startDate)) return { error: "Pick a start date." };
  if (!(days >= 1 && days <= 30)) return { error: "Trips can be 1 to 30 days." };
  return { days };
}

function TripFields({ form, setForm, idp }: { form: TripForm; setForm: (f: TripForm) => void; idp: string }) {
  const set = <K extends keyof TripForm>(k: K, v: TripForm[K]) => setForm({ ...form, [k]: v });
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Destination">
          <LocationInput id={`${idp}-dest`} value={form.destination} place={form.destPlace} onChange={(text, place) => setForm({ ...form, destination: text, destPlace: place })} placeholder="Start typing, e.g. Lis" />
        </Field>
        <Field label="Name (optional)">
          <input id={`${idp}-name`} className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Anniversary weekend" />
        </Field>
        <Field label="Start date">
          <input id={`${idp}-start`} type="date" className={inputCls} value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
        </Field>
        <Field label="Days (1 to 30)">
          <input id={`${idp}-days`} type="number" min={1} max={30} className={inputCls} value={form.days} onChange={(e) => set("days", Number(e.target.value))} />
        </Field>
      </div>
      <Field label="Activities (walking, dinners, hiking, a wedding...)">
        <input id={`${idp}-acts`} className={inputCls} value={form.activities} onChange={(e) => set("activities", e.target.value)} placeholder="e.g. city walking, nice dinners, one beach day" />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input id={`${idp}-laundry`} type="checkbox" checked={form.laundry} onChange={(e) => set("laundry", e.target.checked)} />
        I can do laundry on the trip (packs less)
      </label>
    </>
  );
}

function tripToForm(t: Trip): TripForm {
  return { name: t.name, destination: t.destination, destPlace: t.destinationPlace ?? null, startDate: t.startDate, days: t.days, activities: t.activities, laundry: t.laundry };
}

function TripDetail({ trip, items, settings }: { trip: Trip; items: WardrobeItem[]; settings: Settings }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<TripForm>(() => tripToForm(trip));
  const [draftErr, setDraftErr] = useState("");
  const byId = new Map(items.map((i) => [i.id, i]));
  const plan = trip.plan;
  const today = localDate();
  const dates = tripDates(trip);

  async function generate() {
    setErr("");
    setNote("");
    setBusy(true);
    try {
      let weather = "";
      const need = forecastDaysNeeded(today, trip);
      if (need > 0 && trip.destination.trim()) {
        try {
          const f = await fetchForecast(weatherTarget(trip.destination, trip.destinationPlace), need);
          weather = tripWeatherText(f.byDate, dates);
        } catch (e) {
          setNote(`No forecast used: ${(e as Error).message}`);
        }
      } else if (need === 0) setNote("These dates are outside the 16-day forecast window, so the stylist will use the destination's typical climate.");
      const p = await generatePackingPlan(
        { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs },
        items,
        trip,
        weather,
        preferenceText(settings),
      );
      await db.trips.update(trip.id, { plan: p, packed: [] });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    const r = checkTripForm(draft);
    if ("error" in r) return setDraftErr(r.error);
    await db.trips.update(trip.id, {
      name: draft.name.trim() || `Trip to ${draft.destination.trim()}`,
      destination: draft.destination.trim(),
      destinationPlace: draft.destPlace!,
      startDate: draft.startDate,
      days: r.days,
      activities: draft.activities.trim(),
      laundry: draft.laundry,
    });
    setEditing(false);
    setDraftErr("");
  }

  const togglePacked = (id: string) =>
    db.trips.update(trip.id, { packed: trip.packed.includes(id) ? trip.packed.filter((x) => x !== id) : [...trip.packed, id] });

  const capsule = plan ? plan.capsuleIds.map((id) => byId.get(id)).filter((i): i is WardrobeItem => !!i) : [];
  const stats = plan ? capsuleStats(capsule.map((i) => i.id), byId) : null;
  const packedCount = capsule.filter((i) => trip.packed.includes(i.id)).length;
  const outfits = useLiveQuery(() => db.outfits.toArray(), []);
  const [viewDay, setViewDay] = useState<number | null>(null);
  const outfitOf = (o: TripOutfit) => (o.outfitId ? outfits?.find((x) => x.id === o.outfitId) : undefined);
  const viewing = viewDay !== null ? plan?.outfits.find((o) => o.day === viewDay) : undefined;
  const viewingOutfit = viewing ? outfitOf(viewing) : undefined;

  /** Every day's look uses the same look detail as everywhere else: make (once) the look record behind a trip day. */
  async function openDayLook(o: TripOutfit) {
    if (!plan) return;
    if (!outfitOf(o)) {
      const look: Outfit = {
        id: uid(),
        name: `Day ${o.day}${o.label ? `: ${o.label}` : ""}`,
        aesthetic: "",
        occasion: o.label || "Trip",
        items: o.itemIds.map((itemId) => ({ itemId, role: byId.get(itemId)?.category ?? "top" })),
        whyItWorks: "",
        stylingInstructions: [],
        accessoryNote: "",
        optionalAdditions: [],
        warnings: [],
        saved: false,
        feedback: null,
        notes: o.note,
        request: `${trip.name}, day ${o.day}`,
        createdAt: Date.now(),
      };
      await db.outfits.add(look);
      await db.trips.update(trip.id, { plan: { ...plan, outfits: plan.outfits.map((x) => (x.day === o.day ? { ...x, outfitId: look.id } : x)) } });
    }
    setViewDay(o.day);
  }

  // Trip outfit completion: when a look is changed (for example with Elevate), its pieces follow into that day and the packing list.
  useEffect(() => {
    if (!plan || !outfits) return;
    let changed = false;
    const capsuleIds = [...plan.capsuleIds];
    const next = plan.outfits.map((o) => {
      const look = o.outfitId ? outfits.find((x) => x.id === o.outfitId) : undefined;
      if (!look) return o;
      const ids = look.items.map((r) => r.itemId).filter((id) => byId.has(id));
      if (ids.length === o.itemIds.length && ids.every((id) => o.itemIds.includes(id))) return o;
      changed = true;
      for (const id of ids) if (!capsuleIds.includes(id)) capsuleIds.push(id);
      return { ...o, itemIds: ids };
    });
    if (changed) void db.trips.update(trip.id, { plan: { ...plan, outfits: next, capsuleIds } });
  }, [outfits]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4 card p-4" data-testid="trip-detail">
      <div className="flex flex-wrap items-center gap-2">
        <div className="grow">
          <h3 className="font-display text-xl">{trip.name}</h3>
          <p className="text-sm text-stone-500">
            {[trip.destination, tripRange(trip), `${trip.days} day${trip.days === 1 ? "" : "s"}`, trip.laundry ? "laundry available" : ""].filter(Boolean).join(" · ")}
          </p>
        </div>
        <Btn onClick={generate} disabled={busy || !settings.apiKey} title={settings.apiKey ? "" : "Add your Gemini key in Settings"}>
          {busy ? "Planning…" : plan ? "Plan again" : "Plan my packing"}
        </Btn>
        <Btn
          variant="ghost"
          onClick={() => {
            setDraft(tripToForm(trip));
            setDraftErr("");
            setEditing(!editing);
          }}
        >
          {editing ? "Cancel edit" : "Edit trip"}
        </Btn>
        <Btn
          variant="danger"
          onClick={async () => {
            if (confirm(`Delete the trip "${trip.name}"?`)) await db.trips.delete(trip.id);
          }}
        >
          Delete trip
        </Btn>
      </div>
      {editing && (
        <div className="space-y-3 rounded-xl border border-stone-300 bg-stone-50 p-3" data-testid="trip-edit">
          <TripFields form={draft} setForm={setDraft} idp="edit" />
          {draftErr && <p className="text-xs text-red-700">{draftErr}</p>}
          <Btn onClick={saveEdit}>Save changes</Btn>
        </div>
      )}
      {planIsStale(trip) && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="stale-plan">
          You changed the trip after this packing plan was made. Press "Plan again" to update it (the list and day looks below are for the old details).
        </p>
      )}
      {note && <p className="text-xs text-stone-500">{note}</p>}
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{err}</p>}
      {!plan && !busy && <p className="text-sm text-stone-500">The stylist will pick a small capsule from your wardrobe and say what to wear each day.</p>}

      {plan && stats && (
        <>
          <p className="text-sm text-stone-700" data-testid="capsule-stats">
            {stats.pieces} pieces for {trip.days} day{trip.days === 1 ? "" : "s"}: they make {stats.baseOutfits} different base outfit{stats.baseOutfits === 1 ? "" : "s"} ({stats.tops} top{stats.tops === 1 ? "" : "s"} × {stats.bottoms} bottom{stats.bottoms === 1 ? "" : "s"}
            {stats.dresses ? ` + ${stats.dresses} dress${stats.dresses === 1 ? "" : "es"}` : ""}) before shoes and layers.
          </p>
          {plan.weather ? (
            <p className="whitespace-pre-line text-xs text-stone-500" data-testid="trip-weather">{plan.weather}</p>
          ) : (
            <p className="text-xs text-stone-500">Planned without a forecast: typical climate for the destination and dates.</p>
          )}
          {plan.trimmed.length > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900" data-testid="trimmed">
              Left out to keep the bag small: {plan.trimmed.join(", ")}.
            </p>
          )}

          <div data-testid="checklist">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">
              Packing list ({packedCount}/{capsule.length} packed)
            </p>
            <div className="mb-2 flex items-center gap-2" data-testid="pack-progress">
              <span className="h-2 grow overflow-hidden rounded-full bg-stone-100">
                <span className="block h-full rounded-full bg-brand" style={{ width: `${capsule.length ? Math.round((packedCount / capsule.length) * 100) : 0}%` }} />
              </span>
              <span className="text-xs text-stone-500">{capsule.length ? Math.round((packedCount / capsule.length) * 100) : 0}% packed</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {[...capsule]
                .sort((a, b) => CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category))
                .map((i) => (
                  <label key={i.id} className="flex items-center gap-2 rounded-lg border border-stone-200 p-1.5 text-sm" data-testid="pack-item">
                    <input type="checkbox" checked={trip.packed.includes(i.id)} onChange={() => togglePacked(i.id)} aria-label={`Packed: ${i.name}`} />
                    <Thumb blob={i.thumb} alt={i.name} className="h-10 w-10 rounded" />
                    <span className={trip.packed.includes(i.id) ? "text-stone-400 line-through" : ""}>{i.name}</span>
                    <span className="ml-auto text-xs text-stone-400">{i.category}</span>
                  </label>
                ))}
            </div>
          </div>

          {plan.outfits.length > 0 && (
            <div data-testid="trip-outfits">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">What to wear each day</p>
              <ul className="space-y-2">
                {plan.outfits.map((o) => (
                  <li key={o.day} className="rounded-xl border border-stone-200 p-2" data-testid="trip-day">
                    <p className="text-sm font-medium">
                      Day {o.day} · {dayLabel(addDays(trip.startDate, o.day - 1), "")}
                      {o.label ? `: ${o.label}` : ""}
                    </p>
                    <div className="mt-1 flex gap-3">
                      <div className="w-24 shrink-0" data-testid="trip-board">
                        <LookBoard outfit={pseudoOutfit(o.itemIds, byId)} byId={byId} />
                      </div>
                      <div className="min-w-0 grow">
                        <p className="text-xs text-stone-600">{o.itemIds.map((id) => byId.get(id)?.name).filter(Boolean).join(" + ")}</p>
                        {o.note && <p className="text-xs text-stone-500">{o.note}</p>}
                        <button type="button" onClick={() => openDayLook(o)} aria-label={`Open look for day ${o.day}`} className="mt-1.5 rounded-full bg-lavender/60 px-3 py-1 text-xs text-brand-dark">
                          Open look · style and elevate →
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {plan.notes.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-stone-700">
              {plan.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
          {plan.extras.length > 0 && (
            <div className="rounded-lg border border-dashed border-stone-300 p-3 text-sm" data-testid="trip-extras">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Not in your wardrobe (optional)</p>
              <ul className="mt-1 space-y-1">
                {plan.extras.map((e, i) => (
                  <li key={i}>
                    <b>{e.name}</b>: {e.why}{" "}
                    <a className="underline" href={imageSearchUrl(e.query)} target="_blank" rel="noreferrer">
                      see photos
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      {viewingOutfit && (
        <Modal onClose={() => setViewDay(null)}>
          <div data-testid="trip-look">
            <OutfitCard outfit={viewingOutfit} settings={settings} />
            <div className="mt-3">
              <Btn variant="ghost" onClick={() => setViewDay(null)}>
                Close
              </Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

const TIPS = [
  "Pick a colour palette of 2 to 3 shades so most pieces mix with each other.",
  "Layers beat bulk: light layers handle changing temperatures.",
  "One comfortable pair of walking shoes, one dressier pair at most.",
  "Aim for outfits where every top works with at least two bottoms.",
  "Check the forecast two days before and swap one or two pieces.",
];

function tripStats(t: Trip) {
  const cap = t.plan?.capsuleIds ?? [];
  const packed = cap.length ? t.packed.filter((id) => cap.includes(id)).length : 0;
  const pct = cap.length ? Math.round((packed / cap.length) * 100) : 0;
  const status = !t.plan ? "Not started" : cap.length > 0 && packed === cap.length ? "Packed" : "Planning";
  return { outfits: t.plan?.outfits.length ?? 0, pct, status };
}

export function TripsView({ settings }: { settings: Settings }) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const trips = useLiveQuery(() => db.trips.orderBy("createdAt").reverse().toArray(), []);
  const [sel, setSel] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [tips, setTips] = useState(false);
  const [form, setForm] = useState<TripForm>({ name: "", destination: "", destPlace: null, startDate: addDays(localDate(), 7), days: 5, activities: "", laundry: false });
  const [formErr, setFormErr] = useState("");
  useDetailScroll("trips-list", !!sel);
  if (!items || !trips) return null;
  const current = trips.find((t) => t.id === sel);
  const today = localDate();

  async function create() {
    setFormErr("");
    const r = checkTripForm(form);
    if ("error" in r) return setFormErr(r.error);
    const days = r.days;
    const t: Trip = {
      id: uid(),
      name: form.name.trim() || `Trip to ${form.destination.trim()}`,
      destination: form.destination.trim(),
      destinationPlace: form.destPlace!,
      startDate: form.startDate,
      days,
      activities: form.activities.trim(),
      laundry: form.laundry,
      packed: [],
      createdAt: Date.now(),
    };
    await db.trips.add(t);
    setSel(t.id);
    setCreating(false);
    setForm((f) => ({ ...f, name: "", destination: "", destPlace: null, activities: "" }));
  }

  if (current) {
    return (
      <section className="space-y-3" data-testid="trips">
        <button type="button" onClick={() => setSel(null)} className="flex items-center gap-1 rounded-full bg-white/80 px-3 py-1.5 text-sm text-stone-700 shadow-sm" aria-label="Back to all trips">
          ← All trips
        </button>
        <TripDetail key={current.id} trip={current} items={items} settings={settings} />
      </section>
    );
  }

  const upcoming = [...trips].filter((t) => tripDates(t).slice(-1)[0] >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const featured = upcoming[0] ?? trips[0];
  const others = trips.filter((t) => t.id !== featured?.id);
  const showForm = creating || trips.length === 0;

  const Status = ({ t }: { t: Trip }) => {
    const s = tripStats(t).status;
    return (
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${s === "Not started" ? "bg-stone-100 text-stone-600" : "bg-lavender/60 text-brand-dark"}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${s === "Not started" ? "bg-stone-400" : "bg-brand"}`} />
        {s}
      </span>
    );
  };

  return (
    <section className="space-y-4" data-testid="trips">
      {showForm && (
        <div className="space-y-3 card p-4" data-testid="trip-form">
          <h3 className="font-display text-xl">New trip</h3>
          <TripFields form={form} setForm={setForm} idp="trip" />
          {formErr && <p className="text-xs text-red-700">{formErr}</p>}
          <div className="flex gap-2">
            <Btn onClick={create}>Create trip</Btn>
            {trips.length > 0 && (
              <Btn variant="ghost" onClick={() => setCreating(false)}>
                Cancel
              </Btn>
            )}
          </div>
        </div>
      )}

      {trips.length > 0 && (
        <div className="space-y-4" data-testid="trip-list">
          {featured && (
            <button type="button" onClick={() => setSel(featured.id)} data-testid="trip-featured" aria-label={`Open trip ${featured.name}`} className="card flex w-full items-stretch gap-3 overflow-hidden p-3 text-left transition hover:-translate-y-0.5">
              <span className="flex w-24 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-lavender via-blush to-[#f6e0e8] text-4xl" aria-hidden>
                ✈️
              </span>
              <span className="min-w-0 grow space-y-1">
                <span className="block text-[11px] uppercase tracking-wide text-stone-400">{upcoming[0] ? "Upcoming trip" : "Latest trip"}</span>
                <span className="block truncate font-display text-xl leading-tight">{featured.name}</span>
                <span className="block text-xs text-stone-500">{tripRange(featured)}</span>
                <span className="block text-xs text-stone-500">
                  {tripStats(featured).outfits} outfit{tripStats(featured).outfits === 1 ? "" : "s"} planned · {tripStats(featured).pct}% packed
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-1.5 grow overflow-hidden rounded-full bg-stone-100">
                    <span className="block h-full rounded-full bg-brand" style={{ width: `${tripStats(featured).pct}%` }} />
                  </span>
                  <span className="text-xs text-stone-500">{tripStats(featured).pct}%</span>
                </span>
                <span className="inline-block rounded-full bg-lavender/60 px-3 py-1 text-xs text-brand-dark">View trip →</span>
              </span>
            </button>
          )}
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl">My trips</h3>
            {!showForm && (
              <Btn variant="ghost" onClick={() => setCreating(true)}>
                + New trip
              </Btn>
            )}
          </div>
          {others.length > 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {others.map((t) => (
                <button key={t.id} type="button" onClick={() => setSel(t.id)} aria-label={`Open trip ${t.name}`} className="card space-y-1 overflow-hidden p-0 text-left transition hover:-translate-y-0.5">
                  <span className="flex h-16 items-center justify-center bg-gradient-to-br from-blush to-lavender text-2xl" aria-hidden>
                    🧳
                  </span>
                  <span className="block space-y-1 p-3 pt-1">
                    <span className="block truncate font-display text-base leading-tight">{t.name}</span>
                    <span className="block text-xs text-stone-500">{tripRange(t)}</span>
                    <span className="block text-xs text-stone-500">{tripStats(t).outfits} outfits</span>
                    <Status t={t} />
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-stone-500">Your other trips will show up here.</p>
          )}
        </div>
      )}

      <div className="card space-y-1 bg-gradient-to-br from-blush/50 to-white p-4" data-testid="packing-tips">
        <p className="font-display text-lg">Packing tips ✨</p>
        <p className="text-sm text-stone-600">{TIPS[0]}</p>
        {tips && (
          <ul className="list-disc space-y-1 pl-5 text-sm text-stone-600">
            {TIPS.slice(1).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        <button type="button" className="text-sm text-brand-dark underline" onClick={() => setTips(!tips)}>
          {tips ? "Show less" : "Read tips"}
        </button>
      </div>
    </section>
  );
}
