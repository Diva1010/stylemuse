import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import type { Outfit, PlanDay, Settings, WardrobeItem } from "../types";
import { dayLabel } from "../lib/plan";
import { addNote, eventsByDate } from "../lib/calendar";
import { eventLine } from "../lib/ics";
import { fetchForecast, fetchRecent } from "../lib/weather";
import { chunks, emptyDays, filledDays, rackLooks, tilePieces, wearStreak } from "../lib/monthview";
import { rotatedCount } from "../lib/weekview";
import { Rack } from "./month/Rack";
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
import { CalendarIcon, SparkleIcon } from "./icons";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];
const PLUM = "#5c2347";
const SMALL = "rounded-lg border-[1px] border-stone-200 px-3 py-1.5 text-sm text-stone-700 shadow-sm";
const white = { background: "#fff" };
const SPARKS: [number, number][] = [[-26, -20], [24, -24], [-30, 10], [28, 14], [0, -34], [4, 28]];
/** Days worth marking on the calendar. */
const MARKS: Record<string, string> = { "12-25": "🎄", "12-31": "NYE", "01-01": "🎉", "02-14": "💝", "10-31": "🎃" };
// one Auto-Plan at a time, even if the page is left and opened again while it runs
let filling = false;

interface Sky {
  hi: number;
  icon: string;
  word: string;
}
/** Below the desktop navigation: the day and the rack share one card, and tiles are smaller. */
const PHONE = "(max-width: 767px)";
function usePhone() {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const q = window.matchMedia(PHONE);
    const on = () => setPhone(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return phone;
}
const longDay = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export function MonthCalendar({ settings, onCreateLook, actionSlot }: { settings: Settings; onCreateLook?: (date: string, occasion: string) => void; /** Where the header's Auto-Plan button goes. */ actionSlot?: HTMLElement | null }) {
  const phone = usePhone();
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
  const [sky, setSky] = useState<Record<string, Sky>>({});
  const [over, setOver] = useState<string | null>(null);
  /** Days that just got a look: they pop (one drop) or deal in one after another (a whole fill). */
  const [fresh, setFresh] = useState<{ dates: string[]; kind: "pop" | "deal" }>({ dates: [], kind: "pop" });
  const [dropped, setDropped] = useState<{ date: string; name: string; before?: PlanDay } | null>(null);
  const [auto, setAuto] = useState<{ n: number; of: number } | null>(null);
  const city = settings.city.trim();
  const cityKey = `${city}|${settings.cityPlace?.lat ?? ""}`;

  useEffect(() => {
    let live = true;
    setSky({});
    if (!city || settings.weatherEnabled === false) return;
    const target = weatherTarget(city, settings.cityPlace);
    const put = (days: Record<string, Sky>) => live && setSky((s) => ({ ...s, ...days }));
    const of = (hi: number, wet: boolean, clear = true): Sky => ({ hi, icon: wet ? "🌧️" : clear ? "☀️" : "☁️", word: wet ? "Rainy" : clear ? "Sunny" : "Cloudy" });
    // this month so far, then the forecast (which wins for today); no weather is not an error here
    fetchRecent(target, Number(today.slice(8)))
      .then((r) => live && setSky((s) => ({ ...Object.fromEntries(r.days.map((d) => [d.date, of(d.hi, d.wet, d.code <= 1)])), ...s })))
      .catch(() => {});
    fetchForecast(target, 16)
      .then((f) => put(Object.fromEntries(Object.entries(f.days).map(([d, x]) => [d, of(x.hi, x.rain >= 30)]))))
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityKey]);

  useEffect(() => {
    if (!fresh.dates.length) return;
    const t = setTimeout(() => setFresh({ dates: [], kind: "pop" }), 800 + fresh.dates.length * 40);
    return () => clearTimeout(t);
  }, [fresh]);

  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const outfitById = useMemo(() => new Map((outfits ?? []).map((o) => [o.id, o])), [outfits]);
  const entries = useMemo(() => (plans && wears ? dayEntries(plans, wears, outfitById) : new Map<string, DayEntry>()), [plans, wears, outfitById]);
  const warnings = useMemo(() => repeatWarnings(entries, byId), [entries, byId]);
  const weeks = useMemo(() => monthGrid(cursor.y, cursor.m), [cursor]);
  if (!items || !outfits || !plans || !wears) return null;

  const cfg = { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs };
  const monthName = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const step = (n: number) => setCursor((c) => ({ y: c.m + n < 0 ? c.y - 1 : c.m + n > 11 ? c.y + 1 : c.y, m: (c.m + n + 12) % 12 }));

  const warnText = (w: RepeatWarning) => {
    const names = w.itemIds.map((id) => byId.get(id)?.name).filter(Boolean).join(" + ");
    return w.kind === "repeat" ? `Same combination (${names}) as ${shortDate(w.otherDate)}.` : `${names} is also used on ${shortDate(w.otherDate)}.`;
  };

  async function planDays(dates: string[], occasion: string, deal = false): Promise<boolean> {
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
      const nowEntries = dayEntries(await db.plans.toArray(), await db.wears.toArray(), new Map((await db.outfits.toArray()).map((o) => [o.id, o])));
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
        avoid: nearbyCombos(nowEntries, ordered, byId),
      };
      const made = await generateOutfits(cfg, items!, base);
      const take = made.slice(0, ordered.length);
      if (deal) setFresh({ dates: ordered.slice(0, take.length), kind: "deal" });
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

  const monthDates = weeks.flat().filter((c) => c.inMonth).map((c) => c.date);
  const shortMonth = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: "long" });
  const todo = emptyDays(monthDates, entries, today);
  const filled = filledDays(monthDates, entries);
  const monthLooks = monthDates.map((d) => entries.get(d)?.planned?.outfit).filter((o): o is Outfit => !!o);
  const streak = wearStreak(wears.map((x) => x.date), today);
  const rotated = rotatedCount(monthLooks, items, wears, today);
  const dow = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" });
  const numeric = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
  const panelTitle = `${sel === today ? "Today, " : ""}${dow(sel)} ${numeric(sel)}`;
  const skyHere = sky[sel];
  const cityShort = city.split(",").slice(0, 2).join(",");

  const planButton = canPlan && (
    <button type="button" data-testid="plan-day-button" onClick={() => { setError(""); setSheet(sel); }} className="w-full rounded-lg bg-[#5c2347] px-4 py-2 text-sm font-medium text-white">
      {e?.planned ? "Change plan" : "Plan This Day"} <span aria-hidden>→</span>
    </button>
  );

  async function dropLook(look: Outfit, date: string) {
    if (date < today) return;
    const before = await db.plans.get(date);
    await db.plans.put({ date, outfitId: look.id });
    setFresh({ dates: [date], kind: "pop" });
    setDropped({ date, name: look.name, before });
    setSel(date);
  }
  async function undoDrop() {
    if (!dropped) return;
    if (dropped.before) await db.plans.put(dropped.before);
    else await db.plans.delete(dropped.date);
    setDropped(null);
  }

  /** Every empty day left in the month, a week's worth per request. Stops at the first failure. */
  async function fillMonth() {
    if (!settings.apiKey) return setInfo("Add your Gemini key in Settings to auto-plan the month.");
    if (filling) return;
    filling = true;
    let done = 0;
    try {
      for (const batch of chunks(todo, MAX_BULK_DAYS)) {
        setAuto({ n: done + 1, of: todo.length });
        if (!(await planDays(batch, "", true))) break;
        done += batch.length;
      }
    } finally {
      filling = false;
      setAuto(null);
    }
  }

  const rack = (
    <Rack embedded={phone} looks={rackLooks(outfits, byId)} byId={byId} target={canPlan && !multi ? { date: sel, label: sel === today ? "today" : numeric(sel) } : null} onOver={setOver} onDrop={(o, d) => void dropLook(o, d)} />
  );

  return (
    <section data-testid="month-calendar" className="mc-root">
      {actionSlot &&
        createPortal(
          <button type="button" data-testid="auto-month" onClick={() => void fillMonth()} disabled={!!auto || busy || !todo.length} title="Styles every empty day left in this month with Gemini, up to seven days per request" className="flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#5c2347] px-3 py-2.5 text-sm font-medium text-white shadow-md disabled:opacity-60 md:px-4">
            <CalendarIcon className="h-4 w-4 md:hidden" aria-hidden />
            {auto ? `Planning ${auto.n} of ${auto.of}…` : todo.length ? "Auto-Plan Month ✨" : filled >= monthDates.length ? "Month planned ✓" : "Nothing left to plan"}
          </button>,
          actionSlot,
        )}

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-2">
          <div className="card p-2.5 md:p-4">
            <div className="mb-1 flex items-center gap-2 md:mb-2">
              <h3 className="min-w-0 grow font-display text-xl" data-testid="month-name">{monthName}</h3>
              <button type="button" aria-label="Previous month" onClick={() => step(-1)} className={SMALL} style={white}>‹</button>
              <button type="button" aria-label="Next month" onClick={() => step(1)} className={SMALL} style={white}>›</button>
              <button type="button" onClick={() => { setCursor({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }); setSel(today); }} className={SMALL} style={white}>Today</button>
            </div>
            <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[11px] text-stone-400">{DOW.map((d, i) => <span key={i}>{d}</span>)}</div>
            <div className="grid grid-cols-7 gap-1">
              {weeks.flat().map(({ date, inMonth }) => {
                const en = entries.get(date);
                const pieces = tilePieces(en, byId);
                const wn = warnings.get(date);
                const isSel = multi ? picked.includes(date) : sel === date;
                const wornHere = !!en?.worn.length;
                const planned = !!en?.planned;
                const repeat = !!wn?.length;
                const status = repeat ? "Repeat" : wornHere ? "Worn" : planned ? "Planned" : date === today ? "Today" : "";
                const dot = repeat ? "#d9a441" : wornHere || date === today ? PLUM : "#b9a2d8";
                const arriving = fresh.dates.indexOf(date);
                const mark = MARKS[date.slice(5)];
                const weatherHere = (pieces.length > 0 || date === today) && sky[date];
                const stacked = phone && date === today && !pieces.length && weatherHere;
                return (
                  <button
                    key={date}
                    type="button"
                    data-testid="month-day"
                    data-date={date}
                    data-drop={date >= today && !multi ? date : undefined}
                    data-worn={wornHere}
                    data-planned={planned}
                    data-warn={repeat}
                    aria-label={`${shortDate(date)}${wornHere ? ", worn" : ""}${planned ? ", planned" : ""}${repeat ? ", repeat warning" : ""}`}
                    aria-pressed={isSel}
                    disabled={multi && date < today}
                    onClick={() => {
                      if (multi) setPicked((p) => (p.includes(date) ? p.filter((x) => x !== date) : p.length >= MAX_BULK_DAYS ? p : [...p, date]));
                      else setSel(date);
                    }}
                    className={`relative flex h-10 min-w-0 flex-col rounded-lg border-[1px] p-0.5 text-left md:p-1 transition hover:-translate-y-0.5 hover:shadow-md md:h-[4.6rem] ${isSel ? "border-[#5c2347] ring-1 ring-[#5c2347]" : "border-stone-200"} ${inMonth ? "text-stone-800" : "text-stone-300"} ${multi && date < today ? "opacity-30" : ""} ${over === date ? "mc-over" : ""}`}
                    style={{ background: isSel ? "#f7edf5" : inMonth ? "rgba(255,255,255,.85)" : "rgba(255,255,255,.4)" }}
                  >
                    <span className="flex items-center justify-between gap-0.5 text-[11px] leading-none">
                      <span className={date === today ? "rounded-md px-0.5 font-semibold text-[#5c2347] md:bg-[#5c2347] md:px-1 md:py-0.5 md:text-white" : "px-0.5"}>{Number(date.slice(8))}</span>
                      <span className="flex items-center gap-0.5 text-[10px] text-stone-500">
                        {mark && <span className="rounded bg-[#efe0f3] px-0.5 text-[9px] text-[#5c2347]">{mark}</span>}
                        {weatherHere && !stacked && (
                          <span title={`${weatherHere.word}, ${weatherHere.hi}°F`}>
                            {date === today && <span className="hidden sm:inline">{weatherHere.hi}°F </span>}
                            <span aria-hidden>{weatherHere.icon}</span>
                          </span>
                        )}
                      </span>
                    </span>
                    {stacked && (
                      <span className="block whitespace-nowrap px-0.5 text-[8px] leading-[10px] text-stone-600">
                        {weatherHere.hi}°F <span aria-hidden>{weatherHere.icon}</span>
                        <span className="block">Today</span>
                      </span>
                    )}
                    {pieces.length > 0 && (
                      <span className={`flex min-h-0 grow items-center justify-center ${arriving >= 0 ? (fresh.kind === "deal" ? "mc-deal" : "mc-pop") : ""}`} style={arriving >= 0 && fresh.kind === "deal" ? { animationDelay: `${arriving * 40}ms` } : undefined} data-testid="tile-look">
                        {pieces.map((p, i) => (
                          <Thumb key={p.id} blob={p.thumb} alt="" className={`shrink-0 md:h-9 md:w-9 ${pieces.length > 2 ? "h-6 w-6" : "h-7 w-7"} ${i ? "-ml-3.5 md:-ml-4" : ""}`} />
                        ))}
                      </span>
                    )}
                    {arriving >= 0 && fresh.kind === "pop" && SPARKS.map(([dx, dy], i) => (
                      <span key={i} aria-hidden className="mc-spark text-[10px] text-gold" style={{ "--dx": `${dx}px`, "--dy": `${dy}px` } as React.CSSProperties}>✦</span>
                    ))}
                    {status && !stacked && (
                      <span className="absolute bottom-0.5 left-1 flex items-center gap-1 text-[9px] leading-none text-stone-500 md:static md:mt-auto">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: dot }} />
                        <span className="hidden truncate md:inline">{status}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-stone-500 md:mt-3 md:gap-x-4">
              {[["Worn", PLUM], ["Planned", "#b9a2d8"], ["Repeat", "#d9a441"]].map(([label, colour]) => (
                <span key={label}><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: colour }} />{label}</span>
              ))}
              {!multi && (
                <button type="button" data-testid="plan-several" onClick={() => { setMulti(true); setPicked([]); setError(""); setInfo(""); }} className="ml-auto text-brand-dark underline">
                  Plan several days at once
                </button>
              )}
            </p>
          </div>
          {!multi && info && <p className="px-1 text-xs text-stone-600" data-testid="plan-info">{info}</p>}
          {!multi && !sheet && error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="month-error">{error}</p>}
          {dropped && (
            <p role="status" className="flex flex-wrap items-center gap-2 px-1 text-xs text-stone-600" data-testid="drop-note">
              {dropped.name} planned for {shortDate(dropped.date)}.
              <button type="button" className="text-brand-dark underline" onClick={() => void undoDrop()}>Undo</button>
            </p>
          )}
        </div>

        <div className="mc-beside min-w-0 space-y-3">
          {multi ? (
            <div className="card space-y-2 p-4" data-testid="multi-bar">
              <p className="text-sm font-medium">{picked.length ? `${picked.length} day${picked.length === 1 ? "" : "s"} selected` : "Tap the days you want to plan"}</p>
              <p className="text-xs text-stone-500">Up to {MAX_BULK_DAYS} days. The stylist gives each a different look and avoids what you wore or planned nearby.</p>
              <input aria-label="Occasion for all selected days" value={bulkOcc} onChange={(ev) => setBulkOcc(ev.target.value)} placeholder="Occasion for all (optional), e.g. work" className="w-full rounded-full border border-stone-200 bg-white px-3 py-2 text-sm" />
              {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
              {info && <p className="text-xs text-stone-600" data-testid="plan-info">{info}</p>}
              <div className="flex gap-2">
                <button type="button" disabled={busy || !picked.length || !settings.apiKey} onClick={async () => { if (await planDays(picked, bulkOcc, true)) { setMulti(false); setPicked([]); } }} className="flex grow items-center justify-center gap-2 rounded-full bg-brand px-4 py-2.5 text-sm text-white disabled:opacity-50">
                  <SparkleIcon className="h-4 w-4" aria-hidden /> {busy ? "Planning…" : `Plan ${picked.length || ""} days`.replace("  ", " ")}
                </button>
                <button type="button" onClick={() => { setMulti(false); setPicked([]); setError(""); }} className="rounded-full bg-white px-4 py-2.5 text-sm shadow-sm">Cancel</button>
              </div>
              {!settings.apiKey && <p className="text-xs text-amber-800">Add your Gemini API key in Settings first.</p>}
            </div>
          ) : (
            <div className="card space-y-1.5 p-2.5 md:space-y-2 md:p-4" data-testid="day-panel" data-date={sel}>
              <div key={sel} className="mc-fade space-y-2 md:space-y-3">
                <div className="flex items-center justify-between gap-1 md:flex-wrap md:gap-2">
                  <h4 className="shrink-0 font-display text-[15px] md:text-lg">{panelTitle}</h4>
                  {skyHere && (
                    <span className="min-w-0 max-w-full truncate rounded-full bg-stone-100 px-1.5 py-1 text-[9px] text-stone-600 md:px-2.5 md:text-[11px]" data-testid="day-weather">
                      {phone ? cityShort.split(",")[0] : cityShort} · {skyHere.hi}°F · {skyHere.word} <span aria-hidden>{skyHere.icon}</span>
                    </span>
                  )}
                </div>
                {w.length > 0 && (
                  <ul className="space-y-1 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="day-warnings">
                    {w.map((x, i) => <li key={i}>⚠ {warnText(x)}</li>)}
                  </ul>
                )}
                {e?.planned && (
                  <div className="flex items-center gap-3" data-testid="day-planned">
                    <div className="w-14 shrink-0 md:w-24"><LookBoard outfit={e.planned.outfit} byId={byId} className="mc-mini" /></div>
                    <div className="min-w-0 grow">
                      <p className="text-xs uppercase tracking-wide text-gold">Planned</p>
                      <p className="truncate font-medium">{e.planned.outfit.name}</p>
                      <p className="line-clamp-2 text-xs text-stone-500">{[e.planned.plan.occasion, describeCombo(e.planned.outfit, byId)].filter(Boolean).join(" · ")}</p>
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
                      <div className="w-14 shrink-0 md:w-20">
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
                {!e?.planned && !e?.worn.length && (canPlan ? (!phone && (
                  <button type="button" data-testid="day-empty" data-drop={sel} onClick={() => { setError(""); setSheet(sel); }} className={`flex w-full flex-col items-center gap-1 rounded-xl border-[1px] border-dashed border-[#b9a2d8] px-3 py-4 text-sm text-stone-500 ${over === sel ? "mc-over" : ""}`} style={{ background: "rgba(255,255,255,.55)" }}>
                    <span aria-hidden className="text-2xl opacity-60">👗</span>
                    Drag an outfit here or tap to style ✨
                  </button>
                )) : (
                  <p className="text-sm text-stone-500" data-testid="day-empty">Nothing was logged this day.</p>
                ))}
                {!phone && planButton}
              </div>
              {phone && rack}
              {phone && planButton}
            </div>
          )}

          {!phone && rack}

          <div className="card p-2.5 md:p-4" data-testid="snapshot">
            <h3 className="font-display text-base leading-tight md:text-lg">{shortMonth} Snapshot</h3>
            <div className="mt-1 grid grid-cols-[1.3fr_0.8fr_1.1fr] md:mt-2 items-start gap-2">
              <div>
                <p className="whitespace-nowrap" data-testid="snapshot-planned"><strong className="text-base md:text-lg">{filled} / {monthDates.length}</strong> <span className="text-xs text-stone-500">Planned</span></p>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-stone-200">
                  <span className="block h-1.5 rounded-full transition-all duration-500" style={{ width: `${(filled / monthDates.length) * 100}%`, background: PLUM }} />
                </span>
              </div>
              <p className="border-l border-stone-200 pl-2" data-testid="snapshot-streak"><strong className="text-base md:text-lg"><span aria-hidden>🔥</span> {streak}</strong> <span className="block text-[10px] text-stone-500 md:text-[11px]">Day streak</span></p>
              <p className="border-l border-stone-200 pl-2" data-testid="snapshot-rotated"><strong className="text-base md:text-lg">{rotated}</strong> <span className="block text-[10px] leading-tight text-stone-500 md:text-[11px]">Unworn pieces rotated</span></p>
            </div>
          </div>
        </div>
      </div>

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
