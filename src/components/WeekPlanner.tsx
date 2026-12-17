import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { dayLabel, eventsKey, lookNeedsRestyle, clashingIds, planConflicts, plannedElsewhere, sameCoreLook, weekDates } from "../lib/plan";
import { describeCombo, feedbackSummary, generateOutfits, NoOutfitsError, type StyleContext } from "../lib/stylist";
import { preferenceText } from "../lib/profile";
import { buildWearContext } from "../lib/wearctx";
import { weatherTarget } from "../lib/places";
import { fetchForecast } from "../lib/weather";
import { localDate, logOutfitWorn, undoWornToday } from "../lib/wear";
import type { Outfit, Settings } from "../types";
import { LookBoard } from "./LookBoard";
import { addNote, deleteEvent, eventsByDate, sourceOf } from "../lib/calendar";
import { LocationSheet } from "./LocationSheet";
import { OutfitCard } from "./OutfitCard";
import { PlanSheet } from "./PlanSheet";
import { eventLine } from "../lib/ics";
import { Btn, Modal, Thumb } from "./ui";

export function WeekPlanner({ settings, onSettings, onCreateLook, onOpenInsights }: { settings: Settings; onSettings?: (s: Settings) => void; onCreateLook?: (date: string, occasion: string) => void; onOpenInsights?: () => void }) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const outfits = useLiveQuery(() => db.outfits.orderBy("createdAt").reverse().toArray(), []);
  const plans = useLiveQuery(() => db.plans.toArray(), []);
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const events = useLiveQuery(() => db.events.toArray(), []);
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [weather, setWeather] = useState<Record<string, string>>({});
  const [weatherNote, setWeatherNote] = useState("");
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
    setWeatherNote("");
    if (city && settings.weatherEnabled !== false)
      fetchForecast(weatherTarget(city, settings.cityPlace), 7)
        .then((f) => live && setWeather(f.byDate))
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

  async function styleDay(date: string, occasion = ""): Promise<boolean> {
    setErr(null);
    setBusyDay(date);
    try {
      const dayEvents = eventsByDate(await db.events.toArray()).get(date) ?? []; // fresh: a note may have just been added
      const current = outfitById.get(planOf(date)?.outfitId ?? "");
      const others = plannedElsewhere(date, plans!, outfitById, byId, dates);
      const dayName = dayLabel(date, today).replace(/^.*· /, "");
      const calendar = dayEvents.length ? ` My calendar that day: ${dayEvents.slice(0, 6).map(eventLine).join("; ")}. Dress so the outfit works for all of it.` : "";
      const base: StyleContext = {
        request: "",
        presets: [],
        occasion,
        weather: weather[date] ?? "",
        preferences: preferenceText(settings),
        count: 1,
        feedback: feedbackSummary(outfits!, byId),
        wear: await buildWearContext(settings, items!),
      };
      const cfg = { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs };
      const otherLooks = (plans ?? []).filter((p) => p.date !== date).map((p) => outfitById.get(p.outfitId)).filter((o): o is Outfit => !!o).map((o) => describeCombo(o, byId));
      const full: StyleContext = {
        ...base,
        request:
          `Style me for ${dayName}.` +
          (others.length ? ` Prefer different tops, bottoms and dresses from those already planned on other days this week: ${others.join(", ")}.` : "") +
          calendar +
          (current ? ` The look currently planned for this day is "${describeCombo(current, byId)}"; my plans for the day have changed, so give a clearly different look that fits the day.` : ""),
        avoid: [...otherLooks, ...(current ? [describeCombo(current, byId)] : [])],
      };
      // Essentials only: used when the fully constrained request comes back empty.
      const simple: StyleContext = { ...base, request: `Style me for ${dayName}.${calendar}` };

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
        if (clashingIds(l, date, plans!, outfitById, byId, dates).length) out.push("clash");
        return out;
      };
      if (look && problemsOf(look).length) {
        const banned = new Set<string>(clashingIds(look, date, plans!, outfitById, byId, dates));
        for (let tries = 0; tries < 2 && look && problemsOf(look).length; tries++) {
          const names = [...banned].map((id) => byId.get(id)?.name).filter(Boolean);
          const extra =
            (names.length ? ` Do NOT use these pieces, they are planned on other days: ${names.join(", ")}.` : "") +
            (current ? " Do NOT use the same top and bottom (or dress) as before." : "");
          try {
            const [again] = await generateOutfits(cfg, items!, { ...full, request: `${full.request}${extra}` });
            if (!again) break;
            const clash = clashingIds(again, date, plans!, outfitById, byId, dates);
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
          const names = clashingIds(look, date, plans!, outfitById, byId, dates).map((id) => byId.get(id)?.name).filter(Boolean);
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
  const todayWeather = weather[today];

  return (
    <section className="space-y-3" data-testid="week-planner">
      <div className="flex items-center gap-2 rounded-2xl bg-lavender/30 px-3 py-2 text-sm" data-testid="weather-strip">
        <span aria-hidden>☀️</span>
        <span className="min-w-0 grow truncate text-stone-700" data-testid="strip-weather">
          {settings.weatherEnabled === false ? "Weather off" : todayWeather ? todayWeather : weatherNote ? "Weather unavailable" : city ? "Loading weather…" : "Add a location for weather"}
        </span>
        {onSettings && (
          <button type="button" aria-label="Change location" data-testid="plan-location" onClick={() => setLocating(true)} className="flex shrink-0 items-center gap-1 rounded-full bg-white/80 px-3 py-1 text-xs text-stone-700 shadow-sm">
            <span aria-hidden>📍</span>
            <span className="max-w-[9rem] truncate">{cityShort}</span>
            <span aria-hidden className="text-stone-400">⌄</span>
          </button>
        )}
      </div>
      {conflicts.length > 0 && (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="plan-conflicts">
          {conflicts.map((c) => (
            <p key={c.itemId}>
              {byId.get(c.itemId)?.name ?? "A piece"} is planned on {c.dates.map((d) => dayName(d)).join(" and ")}.
            </p>
          ))}
        </div>
      )}
      <ul className="space-y-2">
        {dates.map((d) => {
          const p = planOf(d);
          const o = p ? outfitById.get(p.outfitId) : undefined;
          const evs = evByDate.get(d) ?? [];
          const { dow, num } = shortDay(d);
          const open = openDay === d;
          const wearCount = o ? wears.filter((w) => w.outfitId === o.id).length : 0;
          const pieces = o ? o.items.map((r) => byId.get(r.itemId)).filter((i): i is NonNullable<typeof i> => !!i) : [];
          const occ = p?.occasion || o?.occasion || "";
          return (
            <li key={d} className="flex gap-3" data-testid="plan-day" data-date={d}>
              <div className="w-11 shrink-0 pt-3 text-center leading-tight">
                <p className="text-xs text-stone-500">{d === today ? "Today" : dow}</p>
                <p className="font-display text-xl">{num}</p>
              </div>
              <div className="min-w-0 grow">
                {!p || !o ? (
                  <button
                    type="button"
                    onClick={() => setPickFor(d)}
                    aria-label={`Plan this day: ${dayName(d)}`}
                    data-testid="plan-empty"
                    className="flex w-full flex-col items-center justify-center gap-0.5 rounded-2xl border border-dashed border-brand/40 bg-white/50 px-3 py-3 text-sm text-brand-dark transition hover:bg-white"
                  >
                    <span>{p ? "That look was deleted. + Plan this day" : "+ Plan this day"}</span>
                    {evs.length > 0 && (
                      <span className="max-w-full text-xs text-stone-600" data-testid="plan-events">
                        {evs.slice(0, 3).map(eventLine).join(" · ")}
                        {evs.length > 3 ? ` · +${evs.length - 3} more` : ""}
                      </span>
                    )}
                    {weather[d] && (
                      <span className="text-xs text-stone-500" data-testid="plan-weather">
                        {weather[d]}
                      </span>
                    )}
                  </button>
                ) : (
                  <div className="card overflow-hidden">
                    <div className="flex items-center gap-2 p-2.5">
                      <button type="button" aria-expanded={open} aria-label={`Day details: ${o.name}`} onClick={() => setOpenDay(open ? null : d)} className="flex min-w-0 grow items-center gap-2.5 text-left">
                        <span className="w-12 shrink-0" data-testid="day-board">
                          <LookBoard outfit={o} byId={byId} className="!rounded-xl" />
                        </span>
                        <span className="min-w-0">
                          {occ && <span className="mb-0.5 inline-block rounded-full bg-lavender/60 px-2 py-0.5 text-[11px] text-brand-dark">{occ}</span>}
                          <span className="block truncate font-display text-base leading-tight">{o.name}</span>
                          <span className="block truncate text-xs text-stone-500">
                            {pieces.length} pieces · {wearCount} wear{wearCount === 1 ? "" : "s"}
                            {evs.length > 0 ? ` · ${evs.length} event${evs.length > 1 ? "s" : ""}` : ""}
                          </span>
                          {weather[d] && (
                            <span className="block truncate text-[11px] text-stone-400" data-testid="plan-weather">
                              {weather[d]}
                            </span>
                          )}
                        </span>
                      </button>
                      {d === today ? (
                        <button type="button" onClick={() => (wornToday(o) ? undoWornToday(o.id) : logOutfitWorn(o))} className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs transition ${wornToday(o) ? "bg-brand text-white" : "bg-white text-stone-700 ring-1 ring-stone-200"}`}>
                          {wornToday(o) ? "Worn today ✓" : "I wore this"}
                        </button>
                      ) : (
                        <button type="button" onClick={() => setViewId(o.id)} className="shrink-0 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-xs text-stone-700 ring-1 ring-stone-200">
                          View look
                        </button>
                      )}
                    </div>
                    {o.warnings.length > 0 && (
                      <p className="px-3 pb-2 text-xs text-amber-800" data-testid="plan-warning">
                        {o.warnings.join(" · ")}
                      </p>
                    )}
                    {lookNeedsRestyle(p, eventsKey(evs)) && (
                      <p className="mx-2.5 mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900" data-testid="restyle-hint">
                        The calendar for this day changed since this look was styled. Open the day and press "Style this day" to update it.
                      </p>
                    )}
                    {open && (
                      <div className="space-y-2 border-t border-stone-100 p-3" data-testid="day-details">
                        {evs.length > 0 && (
                          <ul className="flex flex-wrap gap-1 text-xs" data-testid="plan-events">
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
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <button type="button" onClick={onOpenInsights} disabled={!onOpenInsights} data-testid="plan-insights" className="card flex w-full items-center gap-3 p-3 text-left">
        <span aria-hidden className="text-2xl">📊</span>
        <span className="min-w-0 grow">
          <span className="block font-display text-base leading-tight">Your Style Insights</span>
          <span className="block text-xs text-stone-500">
            {pastPlanned.length > 0 ? `You've worn ${pastWorn} of ${pastPlanned.length} outfit${pastPlanned.length > 1 ? "s" : ""} you planned so far.` : "See what you wear, what you don't, and the gaps."}
          </span>
        </span>
        <span className="shrink-0 text-xs text-brand-dark">View insights →</span>
      </button>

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
