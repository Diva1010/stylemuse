import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { dayLabel, eventsKey, lookNeedsRestyle, clashingIds, planConflicts, plannedElsewhere, sameCoreLook, weekDates } from "../lib/plan";
import { describeCombo, feedbackSummary, generateOutfits, NoOutfitsError, type StyleContext } from "../lib/stylist";
import { preferenceText } from "../lib/profile";
import { buildWearContext } from "../lib/wearctx";
import { weatherTarget } from "../lib/places";
import { fetchForecast, type DayForecast } from "../lib/weather";
import { boardItems } from "../lib/boardimage";
import { wearStats } from "../lib/wear";
import { weatherChip } from "../lib/weathercheck";
import { rotatedCount, suggestions, weekOutlook, type Suggestion } from "../lib/weekview";
import { Checklist } from "./plan/Checklist";
import { PlanAside } from "./plan/PlanAside";
import { localDate, logOutfitWorn, undoWornToday } from "../lib/wear";
import type { Outfit, Settings } from "../types";
import { addNote, deleteEvent, eventsByDate, sourceOf } from "../lib/calendar";
import { LocationSheet } from "./LocationSheet";
import { OutfitCard } from "./OutfitCard";
import { PlanSheet } from "./PlanSheet";
import { eventLine } from "../lib/ics";
import { Btn, Modal, Thumb } from "./ui";
import { HeartIcon } from "./icons";

// one Auto-Plan at a time, even if the page is left and opened again while it runs
let autoRunning = false;

const SMALL = "flex items-center justify-center gap-1 whitespace-nowrap rounded-lg border-[1px] border-stone-200 px-2.5 py-1.5 text-xs text-stone-800 shadow-sm disabled:opacity-50";
const solid = { background: "#fff" };

export function WeekPlanner({ settings, onSettings, onCreateLook, onOpenInsights, actionSlot }: { settings: Settings; onSettings?: (s: Settings) => void; onCreateLook?: (date: string, occasion: string) => void; onOpenInsights?: () => void; /** Where the header's Auto-Plan button goes. */ actionSlot?: HTMLElement | null }) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const outfits = useLiveQuery(() => db.outfits.orderBy("createdAt").reverse().toArray(), []);
  const plans = useLiveQuery(() => db.plans.toArray(), []);
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const events = useLiveQuery(() => db.events.toArray(), []);
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [weather, setWeather] = useState<Record<string, string>>({});
  const [weatherNote, setWeatherNote] = useState("");
  const [forecast, setForecast] = useState<Record<string, DayForecast>>({});
  const [checking, setChecking] = useState<string | null>(null);
  const [auto, setAuto] = useState<{ n: number; of: number } | null>(null);
  const [autoNote, setAutoNote] = useState("");
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [viewId, setViewId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [busyDay, setBusyDay] = useState<string | null>(null);
  const [err, setErr] = useState<{ date: string; msg: string } | null>(null);
  const today = localDate();
  const dates = useMemo(() => weekDates(today, 7), [today]);
  const city = settings.city.trim();
  const cityKey = `${city}|${settings.cityPlace?.lat ?? ""}`;

  useEffect(() => {
    let live = true;
    setWeather({});
    setForecast({});
    setWeatherNote("");
    if (city && settings.weatherEnabled !== false)
      fetchForecast(weatherTarget(city, settings.cityPlace), 7)
        .then((f) => {
          if (!live) return;
          setWeather(f.byDate);
          setForecast(f.days);
        })
        .catch((e) => live && setWeatherNote(`Weather unavailable: ${(e as Error).message}`));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityKey]);

  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const outfitById = useMemo(() => new Map((outfits ?? []).map((o) => [o.id, o])), [outfits]);
  const conflicts = useMemo(() => (plans ? planConflicts(plans, outfitById, byId, dates) : []), [plans, outfitById, byId, dates]);
  if (!items || !outfits || !plans || !wears || !events) return null;
  const evByDate = eventsByDate(events);

  const planOf = (d: string) => plans.find((p) => p.date === d);
  const pastPlanned = plans.filter((p) => p.date <= today && outfitById.has(p.outfitId));
  const pastWorn = pastPlanned.filter((p) => wears.some((w) => w.outfitId === p.outfitId && w.date === p.date)).length;
  const wornToday = (o: Outfit) => wears.some((w) => w.outfitId === o.id && w.date === today);

  async function saveNote(date: string) {
    if (await addNote(date, noteDraft[date] ?? "")) setNoteDraft((n) => ({ ...n, [date]: "" }));
  }

  async function styleDay(date: string, occasion = "", pick: { pin?: string; request?: string } = {}): Promise<boolean> {
    setErr(null);
    setBusyDay(date);
    try {
      const plans = await db.plans.toArray();
      const outfits = await db.outfits.orderBy("createdAt").reverse().toArray();
      const outfitById = new Map(outfits.map((o) => [o.id, o]));
      const planOf = (d: string) => plans.find((p) => p.date === d);
      const dayEvents = eventsByDate(await db.events.toArray()).get(date) ?? []; // fresh: a note may have just been added
      const current = outfitById.get(planOf(date)?.outfitId ?? "");
      const others = plannedElsewhere(date, plans, outfitById, byId, dates);
      const dayName = dayLabel(date, today).replace(/^.*· /, "");
      const calendar = dayEvents.length ? ` My calendar that day: ${dayEvents.slice(0, 6).map(eventLine).join("; ")}. Dress so the outfit works for all of it.` : "";
      const base: StyleContext = {
        request: "",
        presets: [],
        occasion,
        weather: weather[date] ?? "",
        preferences: preferenceText(settings),
        count: 1,
        pinnedItemId: pick.pin,
        feedback: feedbackSummary(outfits, byId),
        wear: await buildWearContext(settings, items!),
      };
      const cfg = { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs };
      const otherLooks = plans.filter((p) => p.date !== date).map((p) => outfitById.get(p.outfitId)).filter((o): o is Outfit => !!o).map((o) => describeCombo(o, byId));
      const full: StyleContext = {
        ...base,
        request:
          `Style me for ${dayName}.` +
          (pick.request ? ` ${pick.request}` : "") +
          (others.length ? ` Prefer different tops, bottoms and dresses from those already planned on other days this week: ${others.join(", ")}.` : "") +
          calendar +
          (current ? ` The look currently planned for this day is "${describeCombo(current, byId)}"; my plans for the day have changed, so give a clearly different look that fits the day.` : ""),
        avoid: [...otherLooks, ...(current ? [describeCombo(current, byId)] : [])],
      };
      // Essentials only: used when the fully constrained request comes back empty.
      const simple: StyleContext = { ...base, request: `Style me for ${dayName}.${pick.request ? ` ${pick.request}` : ""}${calendar}` };

      let look: Outfit | undefined;
      try {
        [look] = await generateOutfits(cfg, items!, full);
      } catch (e) {
        if (!(e instanceof NoOutfitsError)) throw e;
        [look] = await generateOutfits(cfg, items!, simple);
      }
      // The look must differ from this day's current one and must not reuse a top/bottom/dress planned on another day.
      const problemsOf = (l: Outfit): string[] => {
        const out: string[] = [];
        if (current && sameCoreLook(l, current, byId)) out.push("same");
        if (clashingIds(l, date, plans, outfitById, byId, dates).length) out.push("clash");
        return out;
      };
      if (look && problemsOf(look).length) {
        const banned = new Set<string>(clashingIds(look, date, plans, outfitById, byId, dates));
        for (let tries = 0; tries < 2 && look && problemsOf(look).length; tries++) {
          const names = [...banned].map((id) => byId.get(id)?.name).filter(Boolean);
          const extra =
            (names.length ? ` Do NOT use these pieces, they are planned on other days: ${names.join(", ")}.` : "") +
            (current ? " Do NOT use the same top and bottom (or dress) as before." : "");
          try {
            const [again] = await generateOutfits(cfg, items!, { ...full, request: `${full.request}${extra}` });
            if (!again) break;
            const clash = clashingIds(again, date, plans, outfitById, byId, dates);
            clash.forEach((id) => banned.add(id));
            if (problemsOf(again).length < problemsOf(look).length || !problemsOf(again).length) look = again;
          } catch (e) {
            if (!(e instanceof NoOutfitsError)) throw e;
            break;
          }
        }
        const left = look ? problemsOf(look) : [];
        if (look && left.includes("same")) look.warnings = [...look.warnings, "Same pieces as the previous look: the wardrobe may not have another good option for this day."];
        if (look && left.includes("clash")) {
          const names = clashingIds(look, date, plans, outfitById, byId, dates).map((id) => byId.get(id)?.name).filter(Boolean);
          look.warnings = [...look.warnings, `Reuses ${names.join(", ")}, already planned on another day: the wardrobe may not have another good option.`];
        }
      }
      if (!look) throw new Error("The stylist did not return a look.");
      await db.outfits.add(look);
      await db.plans.put({ date, outfitId: look.id, eventsKey: eventsKey(dayEvents), ...(occasion ? { occasion } : {}) });
      return true;
    } catch (e) {
      setErr({ date, msg: (e as Error).message });
      return false;
    } finally {
      setBusyDay(null);
    }
  }

  const choices = [...outfits.filter((o) => o.saved), ...outfits.filter((o) => !o.saved).slice(0, 10)];
  const dayName = (d: string) => dayLabel(d, today).replace(/^.*· /, "");
  const shortDay = (d: string) => {
    const dt = new Date(`${d}T12:00:00`);
    return { dow: dt.toLocaleDateString(undefined, { weekday: "short" }), num: dt.getDate() };
  };
  const viewOutfit = viewId ? outfitById.get(viewId) : undefined;
  const cityShort = city ? city.split(",").slice(0, 2).join(",") : "Set your location";

  const lookOf = (d: string) => outfitById.get(planOf(d)?.outfitId ?? "");
  const piecesOf = (o: Outfit) => boardItems(o, byId);
  const weekLooks = dates.map(lookOf).filter((o): o is Outfit => !!o);
  const unplanned = dates.filter((d) => !lookOf(d));
  const forecastDays = dates.map((d) => forecast[d]).filter((f): f is DayForecast => !!f);
  const outlook = weekOutlook(forecastDays);
  const stats = wearStats(wears);
  const worn = items
    .map((item) => ({ item, count: stats.get(item.id)?.count ?? 0 }))
    .filter((w) => w.count > 0)
    .sort((a, b) => b.count - a.count)[0];
  const todayHi = forecast[today]?.hi;
  const weatherText =
    settings.weatherEnabled === false
      ? "Weather off"
      : todayHi !== undefined
        ? `${todayHi}°F${outlook ? ` · ${outlook.headline}` : ""}`
        : weatherNote
          ? "Weather unavailable"
          : city
            ? "Loading weather…"
            : "Add a location for weather";
  const tip = unplanned.length
    ? "Need help? Tap Auto-Style for empty days."
    : pastPlanned.length
      ? `You've worn ${pastWorn} of ${pastPlanned.length} outfit${pastPlanned.length > 1 ? "s" : ""} you planned so far.`
      : "";

  /** Styles every empty day, one after another. Planned days are never touched; it stops at the first failure. */
  async function autoPlan() {
    if (!settings.apiKey) return setAutoNote("Add your Gemini key in Settings to auto-plan the week.");
    if (autoRunning) return;
    autoRunning = true;
    setAutoNote("");
    try {
      const todo = [...unplanned];
      for (let n = 0; n < todo.length; n++) {
        setAuto({ n: n + 1, of: todo.length });
        if (!(await styleDay(todo[n]))) {
          setAutoNote(`Stopped at ${dayName(todo[n])}. ${n} of ${todo.length} days were planned.`);
          break;
        }
      }
    } finally {
      autoRunning = false;
      setAuto(null);
    }
  }
  const quick = (d: string, x: Suggestion) => (settings.apiKey ? void styleDay(d, x.occasion ?? "", { pin: x.pin, request: x.request }) : setPickFor(d));

  return (
    <section className="space-y-3" data-testid="week-planner">
      {actionSlot &&
        createPortal(
          <button type="button" data-testid="auto-plan" onClick={() => void autoPlan()} disabled={!!auto || busyDay !== null || unplanned.length === 0} className="whitespace-nowrap rounded-xl bg-brand-dark px-4 py-2.5 text-sm font-medium text-white shadow-md shadow-brand/30 disabled:opacity-60">
            {auto ? `Planning ${auto.n} of ${auto.of}…` : unplanned.length === 0 ? "Week planned ✓" : "Auto-Plan Week ⚡"}
          </button>,
          actionSlot,
        )}
      <div className="flex border-t border-stone-200 pt-3 lg:pointer-events-none lg:-mt-[3.4rem] lg:justify-end lg:border-0 lg:pt-0 lg:pb-3" data-testid="weather-strip">
        <button type="button" aria-label="Change location" data-testid="plan-location" onClick={() => onSettings && setLocating(true)} className="pointer-events-auto flex min-w-0 max-w-full items-center gap-1.5 rounded-full border-[1px] border-stone-200 px-3 py-1.5 text-xs text-stone-700 shadow-sm lg:max-w-[22rem]" style={solid}>
          <span aria-hidden>📍</span>
          <span className="truncate" data-testid="strip-weather">
            {cityShort} · {weatherText}
          </span>
        </button>
      </div>
      {autoNote && (
        <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="auto-note">
          {autoNote}
        </p>
      )}
      {conflicts.length > 0 && (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="plan-conflicts">
          {conflicts.map((c) => (
            <p key={c.itemId}>
              {byId.get(c.itemId)?.name ?? "A piece"} is planned on {c.dates.map((d) => dayName(d)).join(" and ")}.
            </p>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_272px] lg:items-start">
        <ul className="min-w-0 space-y-2">
          {dates.map((d) => {
            const p = planOf(d);
            const o = lookOf(d);
            const evs = evByDate.get(d) ?? [];
            const { dow, num } = shortDay(d);
            const open = openDay === d;
            const pieces = o ? piecesOf(o) : [];
            const f = forecast[d];
            const occ = p?.occasion || o?.occasion || "";
            const what = evs.length ? evs.slice(0, 2).map((e) => e.title).join(" · ") + (evs.length > 2 ? ` +${evs.length - 2}` : "") : occ || (o ? o.name : "Nothing on yet");
            const ready = o && f && weatherChip(pieces, f) === "Rain-ready";
            const picks = o ? [] : suggestions(d, items, f, new Set(weekLooks.flatMap((l) => l.items.map((r) => r.itemId))));
            return (
              <li key={d} className="card overflow-hidden" data-testid="plan-day" data-date={d}>
                <div className="flex items-stretch gap-3 p-2.5">
                  <div className="flex w-12 shrink-0 flex-col justify-center border-r border-stone-200 pr-2 text-center leading-tight">
                    <p className="text-xs text-stone-500">{dow}</p>
                    <p className="font-display text-xl font-semibold">{num}</p>
                    {d === today && <p className="text-[10px] text-stone-500">(Today)</p>}
                  </div>
                  <div className="flex min-w-0 grow flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                    <div className="min-w-0 sm:w-36 sm:shrink-0">
                      {f && (
                        <p className="mb-1 inline-block whitespace-nowrap rounded-full bg-[#e8effc] px-2 py-0.5 text-[11px] text-stone-700" data-testid="plan-weather" title={weather[d]}>
                          <span aria-hidden>{f.rain >= 30 ? "🌧️" : "☀️"}</span> {f.hi}°F · {f.rain}% Rain
                        </p>
                      )}
                      {evs.length > 0 || o ? (
                        <p className="line-clamp-2 text-[13px] leading-snug text-stone-800" data-testid={evs.length ? "plan-events" : undefined}>
                          {what}
                          {ready && <span className="whitespace-nowrap"> · Rain-Ready</span>}
                        </p>
                      ) : (
                        <p className="text-[13px] text-stone-500">{what}</p>
                      )}
                      {o && d === today && (
                        <button type="button" onClick={() => (wornToday(o) ? undoWornToday(o.id) : logOutfitWorn(o))} className={`mt-1 rounded-full px-2.5 py-0.5 text-[11px] ${wornToday(o) ? "bg-brand text-white" : "bg-brand-soft text-brand-dark"}`}>
                          {wornToday(o) ? "Worn today ✓" : "I wore this"}
                        </button>
                      )}
                    </div>

                    {!o ? (
                      <div className="min-w-0 grow rounded-xl border-[1px] border-dashed border-brand/40 px-2.5 py-2">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                          <div className="min-w-0 grow basis-40">
                            <button type="button" data-testid="plan-empty" aria-label={`Plan this day: ${dayName(d)}`} onClick={() => setPickFor(d)} className="text-left text-[12.5px] font-medium text-stone-800">
                              {p ? "That look was deleted. " : ""}+ Plan Day · Tap to style
                            </button>
                            {picks.length > 0 && (
                              <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-stone-500">
                                <span className="sr-only">Quick suggestions:</span>
                                {picks.map((x) => (
                                  <button key={x.label} type="button" data-testid="quick-suggestion" disabled={busyDay !== null || !!auto} onClick={() => quick(d, x)} className="max-w-[8.5rem] truncate rounded-full border-[1px] border-stone-200 px-2 py-0.5 text-[11px] text-stone-700" style={solid}>
                                    + {x.label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                          <button type="button" className={SMALL} style={solid} data-testid="auto-style" disabled={busyDay !== null || !!auto} onClick={() => (settings.apiKey ? void styleDay(d) : setPickFor(d))}>
                            {busyDay === d ? "Styling…" : "+ Auto-Style ✨"}
                          </button>
                        </div>
                        {err?.date === d && pickFor !== d && (
                          <p role="alert" className="mt-1 text-xs text-red-800" data-testid="day-error">
                            {err.msg}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="flex min-w-0 grow items-center justify-between gap-2">
                        <button type="button" data-testid="day-board" aria-expanded={open} aria-label={`Day details: ${o.name}`} onClick={() => setOpenDay(open ? null : d)} className="flex min-w-0 gap-1.5 overflow-hidden">
                          {pieces.slice(0, 4).map((i) => (
                            <span key={i.id} className="flex h-12 w-10 shrink-0 items-center justify-center rounded-lg border-[1px] border-stone-200 p-0.5" style={{ background: "#fbf7f2" }}>
                              <Thumb blob={i.thumb} alt={i.name} className="h-full w-full" />
                            </span>
                          ))}
                          {pieces.length > 4 && <span className="self-center text-xs text-stone-500">+{pieces.length - 4}</span>}
                        </button>
                        <div className="flex shrink-0 flex-col items-stretch gap-1 md:flex-row md:items-center">
                          {d === today ? (
                            <>
                              <button type="button" className={SMALL} style={solid} onClick={() => setPickFor(d)}>
                                Edit <span aria-hidden>↻</span>
                              </button>
                              <button type="button" className={SMALL} style={{ background: o.saved ? "#fdeaee" : "#fff" }} aria-pressed={o.saved} onClick={() => db.outfits.update(o.id, { saved: !o.saved })}>
                                <HeartIcon className={`h-3.5 w-3.5 ${o.saved ? "text-red-600" : "text-stone-400"}`} filled={o.saved} />
                                {o.saved ? "Saved" : "Save"}
                              </button>
                            </>
                          ) : (
                            <>
                              <button type="button" className={SMALL} style={solid} onClick={() => setPickFor(d)}>
                                Swap <span aria-hidden>⇄</span>
                              </button>
                              <button type="button" className={SMALL} style={solid} onClick={() => setChecking(d)}>
                                Checklist <span aria-hidden>📋</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                {o && o.warnings.length > 0 && (
                  <p className="px-3 pb-2 text-xs text-amber-800" data-testid="plan-warning">
                    {o.warnings.join(" · ")}
                  </p>
                )}
                {o && p && lookNeedsRestyle(p, eventsKey(evs)) && (
                  <p className="mx-2.5 mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900" data-testid="restyle-hint">
                    The calendar for this day changed since this look was styled. Open the day and press "Style this day" to update it.
                  </p>
                )}
                {o && p && open && (
                  <div className="space-y-2 border-t border-stone-100 p-3" data-testid="day-details">
                    <p className="font-display text-base leading-tight">{o.name}</p>
                    <p className="text-xs text-stone-500">
                      {pieces.length} pieces · worn {wears.filter((w) => w.outfitId === o.id).length}×
                    </p>
                    {evs.length > 0 && (
                      <ul className="flex flex-wrap gap-1 text-xs">
                        {evs.slice(0, 6).map((e) => (
                          <li key={e.id} className={`flex items-center gap-1 rounded-full px-2 py-0.5 ${sourceOf(e) === "manual" ? "bg-amber-50 text-amber-900" : "bg-sky-50 text-sky-900"}`}>
                            {eventLine(e)}
                            {sourceOf(e) === "manual" && (
                              <button type="button" aria-label={`Remove note: ${e.title}`} className="text-amber-700 hover:text-red-700" onClick={() => deleteEvent(e.id)}>
                                ✕
                              </button>
                            )}
                          </li>
                        ))}
                        {evs.length > 6 && <li className="text-stone-500">+{evs.length - 6} more</li>}
                      </ul>
                    )}
                    <input
                      className="w-full rounded-lg border border-dashed border-stone-300 bg-transparent px-2 py-1 text-xs"
                      aria-label={`What's on ${d}`}
                      data-testid="day-note"
                      placeholder="What's on? e.g. client dinner 7pm (press Enter)"
                      value={noteDraft[d] ?? ""}
                      onChange={(e) => setNoteDraft((n) => ({ ...n, [d]: e.target.value }))}
                      onKeyDown={(e) => e.key === "Enter" && void saveNote(d)}
                      onBlur={() => (noteDraft[d] ?? "").trim() && void saveNote(d)}
                    />
                    {err?.date === d && (
                      <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="day-error">
                        {err.msg}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Btn variant="ghost" onClick={() => setViewId(o.id)}>
                        View look
                      </Btn>
                      <Btn variant="ghost" onClick={() => setPickFor(d)}>
                        Change
                      </Btn>
                      <Btn variant="ghost" disabled={busyDay !== null || !settings.apiKey} title={settings.apiKey ? "" : "Add your Gemini key in Settings"} onClick={() => styleDay(d, p.occasion ?? "")}>
                        {busyDay === d ? "Styling…" : "Style this day"}
                      </Btn>
                      {!o.saved && (
                        <Btn variant="ghost" onClick={() => db.outfits.update(o.id, { saved: true })}>
                          Save look
                        </Btn>
                      )}
                      <Btn variant="ghost" onClick={() => db.plans.delete(d)}>
                        Clear
                      </Btn>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <PlanAside
          planned={dates.length - unplanned.length}
          total={dates.length}
          mostWorn={worn}
          rotated={rotatedCount(weekLooks, items, wears, today)}
          outlook={outlook}
          place={cityShort}
          tip={tip}
          days={dates.filter((d) => weather[d]).map((d) => ({ date: d, label: shortDay(d).dow, text: weather[d] }))}
          onOpenInsights={onOpenInsights}
        />
      </div>

      {checking && lookOf(checking) && <Checklist date={checking} dayName={dayName(checking)} pieces={piecesOf(lookOf(checking)!)} onClose={() => setChecking(null)} />}
      {pickFor && (
        <PlanSheet
          date={pickFor}
          dayName={dayName(pickFor)}
          choices={choices}
          byId={byId}
          current={planOf(pickFor)}
          settings={settings}
          busy={busyDay === pickFor}
          error={err?.date === pickFor ? err.msg : ""}
          onClose={() => setPickFor(null)}
          onSave={async (outfitId, occasion, note) => {
            await db.plans.put({ date: pickFor, outfitId, ...(occasion ? { occasion } : {}) });
            if (note.trim()) await addNote(pickFor, note);
            setPickFor(null);
          }}
          onAi={async (occasion, note) => {
            if (note.trim()) await addNote(pickFor, note);
            if (await styleDay(pickFor, occasion)) setPickFor(null);
          }}
          onCreate={(occasion, note) => {
            if (note.trim()) void addNote(pickFor, note);
            const d = pickFor;
            setPickFor(null);
            onCreateLook?.(d, occasion);
          }}
        />
      )}
      {viewOutfit && (
        <Modal onClose={() => setViewId(null)}>
          <OutfitCard outfit={viewOutfit} settings={settings} />
          <div className="mt-3">
            <Btn variant="ghost" onClick={() => setViewId(null)}>
              Close
            </Btn>
          </div>
        </Modal>
      )}
      {locating && onSettings && <LocationSheet settings={settings} onChange={onSettings} onClose={() => setLocating(false)} />}
    </section>
  );
}
