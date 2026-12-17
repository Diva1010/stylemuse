import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import type { Outfit, Settings, WardrobeItem } from "../types";
import { dayLabel } from "../lib/plan";
import { addNote, eventsByDate } from "../lib/calendar";
import { eventLine } from "../lib/ics";
import { fetchForecast } from "../lib/weather";
import { weatherTarget } from "../lib/places";
import { describeCombo, feedbackSummary, generateOutfits, type StyleContext } from "../lib/stylist";
import { preferenceText } from "../lib/profile";
import { buildWearContext } from "../lib/wearctx";
import { daysBetween, localDate } from "../lib/wear";
import { MAX_BULK_DAYS, bulkRequest, dayEntries, monthGrid, nearbyCombos, planLabel, repeatWarnings, type DayEntry, type RepeatWarning } from "../lib/monthcal";
import { LookBoard } from "./LookBoard";
import { OutfitCard } from "./OutfitCard";
import { PlanSheet } from "./PlanSheet";
import { Modal, Thumb } from "./ui";
import { SparkleIcon } from "./icons";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];
const longDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export function MonthCalendar({ settings, onCreateLook }: { settings: Settings; onCreateLook?: (date: string, occasion: string) => void }) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const outfits = useLiveQuery(() => db.outfits.orderBy("createdAt").reverse().toArray(), []);
  const plans = useLiveQuery(() => db.plans.toArray(), []);
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const today = localDate();
  const [cursor, setCursor] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [sel, setSel] = useState<string>(today);
  const [multi, setMulti] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [bulkOcc, setBulkOcc] = useState("");
  const [sheet, setSheet] = useState<string | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const outfitById = useMemo(() => new Map((outfits ?? []).map((o) => [o.id, o])), [outfits]);
  const entries = useMemo(() => (plans && wears ? dayEntries(plans, wears, outfitById) : new Map<string, DayEntry>()), [plans, wears, outfitById]);
  const warnings = useMemo(() => repeatWarnings(entries, byId), [entries, byId]);
  const weeks = useMemo(() => monthGrid(cursor.y, cursor.m), [cursor]);
  if (!items || !outfits || !plans || !wears) return null;

  const cfg = { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs };
  const monthName = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const step = (n: number) => setCursor((c) => ({ y: c.m + n < 0 ? c.y - 1 : c.m + n > 11 ? c.y + 1 : c.y, m: (c.m + n + 12) % 12 }));

  const mainThumb = (e: DayEntry | undefined): WardrobeItem | undefined => {
    if (!e) return undefined;
    const ids = e.planned ? e.planned.outfit.items.map((r) => r.itemId) : e.worn[0]?.itemIds ?? [];
    const its = ids.map((id) => byId.get(id)).filter((i): i is WardrobeItem => !!i);
    return its.find((i) => i.category === "dress") ?? its.find((i) => i.category === "top") ?? its[0];
  };

  const warnText = (w: RepeatWarning) => {
    const names = w.itemIds.map((id) => byId.get(id)?.name).filter(Boolean).join(" + ");
    return w.kind === "repeat" ? `Same combination (${names}) as ${shortDate(w.otherDate)}.` : `${names} is also used on ${shortDate(w.otherDate)}.`;
  };

  async function planDays(dates: string[], occasion: string): Promise<boolean> {
    setError("");
    setBusy(true);
    try {
      const ordered = [...dates].sort();
      // forecast (Open-Meteo reaches 16 days ahead) and calendar entries for the chosen days
      let wx: Record<string, string> = {};
      const city = settings.city.trim();
      let weatherNote = "";
      if (city && settings.weatherEnabled !== false) {
        const reach = daysBetween(today, ordered[ordered.length - 1]) + 1;
        try {
          wx = (await fetchForecast(weatherTarget(city, settings.cityPlace), Math.min(16, reach))).byDate;
          const beyond = ordered.filter((d) => !wx[d]);
          if (beyond.length) weatherNote = `No forecast yet for ${beyond.map(shortDate).join(", ")} (forecasts reach about 16 days ahead).`;
        } catch (err) {
          weatherNote = `Weather skipped: ${(err as Error).message}`;
        }
      }
      const evByDate = eventsByDate(await db.events.toArray());
      const labels = ordered.map((d) => planLabel(longDay(d), wx[d], (evByDate.get(d) ?? []).map(eventLine)));
      setInfo(weatherNote);
      const wear = await buildWearContext(settings, items!);
      const base: StyleContext = {
        request: bulkRequest(ordered, labels, occasion),
        presets: [],
        occasion,
        weather: "",
        preferences: preferenceText(settings),
        count: ordered.length,
        feedback: feedbackSummary(outfits!, byId),
        wear: wear ? { ...wear, hard: undefined } : undefined,
        avoid: nearbyCombos(entries, ordered, byId),
      };
      const made = await generateOutfits(cfg, items!, base);
      const take = made.slice(0, ordered.length);
      await db.outfits.bulkAdd(take);
      await db.plans.bulkPut(take.map((o, i) => ({ date: ordered[i], outfitId: o.id, ...(occasion ? { occasion } : {}) })));
      if (take.length < ordered.length) setError(`The stylist returned ${take.length} of ${ordered.length} looks; the last ${ordered.length - take.length} day(s) are still empty.`);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const e = entries.get(sel);
  const w = warnings.get(sel) ?? [];
  const canPlan = sel >= today;
  const choices: Outfit[] = [...outfits.filter((o) => o.saved), ...outfits.filter((o) => !o.saved).slice(0, 10)];
  const viewOutfit = viewId ? outfitById.get(viewId) : undefined;

  return (
    <section className="space-y-3" data-testid="month-calendar">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => step(-1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm">‹</button>
        <h3 className="font-display text-xl" data-testid="month-name">{monthName}</h3>
        <button type="button" aria-label="Next month" onClick={() => step(1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm">›</button>
      </div>

      <div className="card p-2">
        <div className="grid grid-cols-7 pb-1 text-center text-[11px] text-stone-400">{DOW.map((d, i) => <span key={i}>{d}</span>)}</div>
        <div className="grid grid-cols-7 gap-y-1">
          {weeks.flat().map(({ date, inMonth }) => {
            const en = entries.get(date);
            const th = mainThumb(en);
            const wn = warnings.get(date);
            const isSel = multi ? picked.includes(date) : sel === date;
            const wornHere = !!en?.worn.length;
            const planned = !!en?.planned;
            return (
              <button
                key={date}
                type="button"
                data-testid="month-day"
                data-date={date}
                data-worn={wornHere}
                data-planned={planned}
                data-warn={!!wn?.length}
                aria-label={`${shortDate(date)}${wornHere ? ", worn" : ""}${planned ? ", planned" : ""}${wn?.length ? ", repeat warning" : ""}`}
                aria-pressed={isSel}
                disabled={multi && date < today}
                onClick={() => {
                  if (multi) setPicked((p) => (p.includes(date) ? p.filter((x) => x !== date) : p.length >= MAX_BULK_DAYS ? p : [...p, date]));
                  else setSel(date);
                }}
                className={`relative mx-auto flex h-14 w-11 flex-col items-center rounded-xl pt-1 text-xs transition ${inMonth ? "text-stone-700" : "text-stone-300"} ${isSel ? "bg-lavender/50 ring-2 ring-brand" : ""} ${multi && date < today ? "opacity-30" : ""}`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${date === today ? "bg-brand text-white" : ""}`}>{Number(date.slice(8))}</span>
                {th ? (
                  <Thumb blob={th.thumb} alt="" className={`mt-0.5 h-7 w-7 rounded-md ${planned && !wornHere ? "outline outline-1 outline-dashed outline-gold opacity-80" : "ring-1 ring-brand/50"}`} />
                ) : (
                  <span className="mt-0.5 h-7 w-7" />
                )}
                <span className="absolute bottom-0.5 flex gap-0.5">
                  {wornHere && <span className="h-1.5 w-1.5 rounded-full bg-brand" />}
                  {planned && <span className="h-1.5 w-1.5 rounded-full border border-gold bg-white" />}
                </span>
                {wn?.length ? <span aria-hidden className="absolute -right-0.5 top-0 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[10px] font-bold text-white">!</span> : null}
              </button>
            );
          })}
        </div>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-stone-500">
          <span><span className="mr-1 inline-block h-2 w-2 rounded-full bg-brand" />Worn</span>
          <span><span className="mr-1 inline-block h-2 w-2 rounded-full border border-gold bg-white" />Planned</span>
          <span><span className="mr-1 inline-block h-3 w-3 rounded-full bg-amber-400 text-center align-middle text-[8px] font-bold leading-3 text-white">!</span>Repeat</span>
        </p>
      </div>

      {multi ? (
        <div className="card space-y-2 p-4" data-testid="multi-bar">
          <p className="text-sm font-medium">{picked.length ? `${picked.length} day${picked.length === 1 ? "" : "s"} selected` : "Tap the days you want to plan"}</p>
          <p className="text-xs text-stone-500">Up to {MAX_BULK_DAYS} days. The stylist gives each a different look and avoids what you wore or planned nearby.</p>
          <input aria-label="Occasion for all selected days" value={bulkOcc} onChange={(ev) => setBulkOcc(ev.target.value)} placeholder="Occasion for all (optional), e.g. work" className="w-full rounded-full border border-stone-200 bg-white px-3 py-2 text-sm" />
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          {info && <p className="text-xs text-stone-600" data-testid="plan-info">{info}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={busy || !picked.length || !settings.apiKey} onClick={async () => { if (await planDays(picked, bulkOcc)) { setMulti(false); setPicked([]); } }} className="flex grow items-center justify-center gap-2 rounded-full bg-brand px-4 py-2.5 text-sm text-white disabled:opacity-50">
              <SparkleIcon className="h-4 w-4" aria-hidden /> {busy ? "Planning…" : `Plan ${picked.length || ""} days`.replace("  ", " ")}
            </button>
            <button type="button" onClick={() => { setMulti(false); setPicked([]); setError(""); }} className="rounded-full bg-white px-4 py-2.5 text-sm shadow-sm">Cancel</button>
          </div>
          {!settings.apiKey && <p className="text-xs text-amber-800">Add your Gemini API key in Settings first.</p>}
        </div>
      ) : (
        <button type="button" data-testid="plan-several" onClick={() => { setMulti(true); setPicked([]); setError(""); setInfo(""); }} className="w-full rounded-full bg-white px-4 py-2.5 text-sm text-brand-dark shadow-sm">
          Plan several days at once
        </button>
      )}

      {!multi && info && <p className="px-1 text-xs text-stone-600" data-testid="plan-info">{info}</p>}
      {!multi && (
        <div className="card space-y-3 p-4" data-testid="day-panel" data-date={sel}>
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-display text-xl">{dayLabel(sel, today).replace(/^(Today|Tomorrow) · /, "$1, ")}</h4>
            {canPlan && (
              <button type="button" data-testid="plan-day-button" onClick={() => { setError(""); setSheet(sel); }} className="shrink-0 rounded-full bg-brand px-3.5 py-1.5 text-xs font-medium text-white">
                {e?.planned ? "Change plan" : "Plan this day"}
              </button>
            )}
          </div>
          {w.length > 0 && (
            <ul className="space-y-1 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="day-warnings">
              {w.map((x, i) => <li key={i}>⚠ {warnText(x)}</li>)}
            </ul>
          )}
          {e?.planned && (
            <div className="flex items-center gap-3" data-testid="day-planned">
              <div className="w-20 shrink-0"><LookBoard outfit={e.planned.outfit} byId={byId} /></div>
              <div className="min-w-0 grow">
                <p className="text-xs uppercase tracking-wide text-gold">Planned</p>
                <p className="truncate font-medium">{e.planned.outfit.name}</p>
                <p className="truncate text-xs text-stone-500">{[e.planned.plan.occasion, describeCombo(e.planned.outfit, byId)].filter(Boolean).join(" · ")}</p>
                <div className="mt-1 flex gap-3 text-xs">
                  <button type="button" className="text-brand-dark underline" onClick={() => setViewId(e.planned!.outfit.id)}>Open look</button>
                  <button type="button" className="text-stone-500 underline" onClick={() => db.plans.delete(sel)}>Remove plan</button>
                </div>
              </div>
            </div>
          )}
          {e?.worn.map((x) => {
            const pcs = x.itemIds.map((id) => byId.get(id)).filter((i): i is WardrobeItem => !!i);
            return (
              <div key={x.log.id} className="flex items-center gap-3" data-testid="day-worn">
                <div className="w-20 shrink-0">
                  {x.outfit ? <LookBoard outfit={x.outfit} byId={byId} /> : <div className="grid grid-cols-2 gap-0.5">{pcs.slice(0, 4).map((p) => <Thumb key={p.id} blob={p.thumb} alt="" className="aspect-square w-full rounded" />)}</div>}
                </div>
                <div className="min-w-0 grow">
                  <p className="text-xs uppercase tracking-wide text-brand">Worn</p>
                  <p className="truncate font-medium">{x.outfit?.name ?? pcs.map((p) => p.name).join(" + ")}</p>
                  {x.outfit && <button type="button" className="text-xs text-brand-dark underline" onClick={() => setViewId(x.outfit!.id)}>Open look</button>}
                </div>
              </div>
            );
          })}
          {!e?.planned && !e?.worn.length && (
            <p className="text-sm text-stone-500" data-testid="day-empty">{canPlan ? "Nothing planned yet." : "Nothing was logged this day."}</p>
          )}
        </div>
      )}

      {sheet && (
        <PlanSheet
          date={sheet}
          dayName={longDay(sheet)}
          choices={choices}
          byId={byId}
          current={plans.find((p) => p.date === sheet)}
          settings={settings}
          busy={busy}
          error={error}
          onClose={() => setSheet(null)}
          onSave={async (outfitId, occasion, n) => {
            await db.plans.put({ date: sheet, outfitId, ...(occasion ? { occasion } : {}) });
            if (n.trim()) await addNote(sheet, n);
            setSheet(null);
          }}
          onAi={async (occasion, n) => {
            if (n.trim()) await addNote(sheet, n);
            if (await planDays([sheet], occasion)) setSheet(null);
          }}
          onCreate={(occasion, n) => {
            if (n.trim()) void addNote(sheet, n);
            setSheet(null);
            onCreateLook?.(sheet, occasion);
          }}
        />
      )}
      {viewOutfit && (
        <Modal onClose={() => setViewId(null)}>
          <OutfitCard outfit={viewOutfit} settings={settings} />
        </Modal>
      )}
    </section>
  );
}
