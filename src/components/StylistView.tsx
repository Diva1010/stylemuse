import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { OCCASIONS, STYLE_PRESETS, type Outfit, type Settings } from "../types";
import { describeCombo, feedbackSummary, generateOutfits, reinterpretLook, type StyleContext } from "../lib/stylist";
import { weatherTarget } from "../lib/places";
import { fetchWeather } from "../lib/weather";
import { buildWearContext } from "../lib/wearctx";
import { OutfitCard } from "./OutfitCard";
import { preferenceText } from "../lib/profile";
import type { Prefill } from "./HomeView";
import { Btn, Chip, Thumb, inputCls } from "./ui";
import { useDetailScroll } from "../lib/useDetailScroll";
import { BackIcon, BookmarkIcon, ChevronRight, HangerBadge, SparkleIcon } from "./icons";

// The six visual vibes. Selecting one only selects that style; nothing is written into the text box.
const VIBES: { title: string; emoji: string; preset: string; tint: string; hint?: string }[] = [
  { title: "Chic", emoji: "🕶️", preset: "Chic", tint: "from-[#f6e0e8] to-[#e9cfe0]" },
  { title: "Casual", emoji: "👖", preset: "Effortless Chic", tint: "from-[#e8e1f6] to-[#d6cdee]", hint: "a comfortable casual look that still looks put together" },
  { title: "Elegant", emoji: "💎", preset: "Elegant", tint: "from-[#f9e5d9] to-[#efcdc4]" },
  { title: "Sporty", emoji: "👟", preset: "Sporty Chic", tint: "from-[#dcebf3] to-[#cbdcec]" },
  { title: "Parisian", emoji: "🥐", preset: "Parisian", tint: "from-[#efe3d5] to-[#e2cfc0]" },
  { title: "Date Night", emoji: "🌹", preset: "Romantic", tint: "from-[#f7dbe5] to-[#ecc3d6]", hint: "a date night outfit" },
];
const VIBE_PRESETS = VIBES.map((v) => v.preset);
const WEATHER_LABEL = ["Today", "Tomorrow", "In 2 days"];

const FORM_KEY = "stylemuse.stylist";
interface SavedForm {
  request: string;
  presets: string[];
  occasion: string;
  count: number;
  resultIds: string[];
}
function loadForm(): SavedForm {
  const empty: SavedForm = { request: "", presets: [], occasion: "", count: 3, resultIds: [] };
  try {
    const j = JSON.parse(localStorage.getItem(FORM_KEY) ?? "null");
    if (!j || typeof j !== "object") return empty;
    const strs = (a: unknown) => (Array.isArray(a) ? a.filter((x): x is string => typeof x === "string") : []);
    return {
      request: typeof j.request === "string" ? j.request : "",
      presets: strs(j.presets),
      occasion: typeof j.occasion === "string" ? j.occasion : "",
      count: Number.isInteger(j.count) && j.count >= 1 && j.count <= 5 ? j.count : 3,
      resultIds: strs(j.resultIds),
    };
  } catch {
    return empty;
  }
}

/** A days field you can clear and retype: the typed text is kept as-is until it is a valid number, and tidied when you leave. */
function DaysInput({ id, value, onChange }: { id: string; value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      aria-label="Days to avoid repeats"
      className="w-20 rounded-xl border border-stone-200 bg-white px-2 py-1"
      value={text}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^0-9]/g, "").slice(0, 4);
        setText(raw);
        const n = parseInt(raw, 10);
        if (n >= 1) onChange(Math.min(3650, n));
      }}
      onBlur={() => setText(String(value))}
    />
  );
}

export function StylistView({
  settings,
  onSettings,
  onOpenStyle,
  onOpenSaved,
  onOpenStudio,
  onOpenRotation,
  pinnedId,
  clearPinned,
  prefill,
  clearPrefill,
  onPlanned,
}: {
  settings: Settings;
  onSettings: (s: Settings) => void;
  onOpenStyle?: () => void;
  onOpenSaved?: () => void;
  onOpenStudio?: () => void;
  onOpenRotation?: () => void;
  pinnedId: string | null;
  clearPinned: () => void;
  prefill?: Prefill | null;
  clearPrefill?: () => void;
  onPlanned?: () => void;
}) {
  const [planDate, setPlanDate] = useState<string | null>(null);
  const items = useLiveQuery(() => db.items.toArray(), []);
  const pinned = items?.find((i) => i.id === pinnedId);
  const [saved0] = useState(loadForm); // the form and the latest looks survive switching tabs and reloads
  const [request, setRequest] = useState(saved0.request);
  const [presets, setPresets] = useState<string[]>(saved0.presets);
  const [idx, setIdx] = useState(0);
  const [occasion, setOccasion] = useState(saved0.occasion);
  const [useWeather, setUseWeather] = useState(false);
  const [moreAes, setMoreAes] = useState(false);
  const [day, setDay] = useState(0);
  const [count, setCount] = useState(saved0.count);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [resultIds, setResultIds] = useState<string[]>([]); // looks are per visit: leaving the Stylist clears them
  const [view, setView] = useState<"form" | "results">("form");
  useDetailScroll("stylist-form", view === "results");
  const [varBusy, setVarBusy] = useState<string | null>(null);
  const lastCtx = useRef<StyleContext | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem(FORM_KEY, JSON.stringify({ request, presets, occasion, count }));
    } catch {
      /* storage full or blocked: just not remembered */
    }
  }, [request, presets, occasion, count]);
  const savedCount = useLiveQuery(() => db.outfits.filter((o) => !!o.saved).count(), []);
  const results = useLiveQuery(
    async () => (await db.outfits.bulkGet(resultIds)).filter((o): o is NonNullable<typeof o> => !!o),
    [resultIds],
  );

  // a quick-style button on Home fills the form once, then gets out of the way
  useEffect(() => {
    if (!prefill) return;
    setRequest(prefill.request);
    setOccasion(prefill.occasion);
    setPresets(prefill.presets);
    setPlanDate(prefill.planDate ?? null);
    clearPrefill?.();
  }, [prefill, clearPrefill]);

  const cfg = { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs };

  const wearContext = (all: NonNullable<typeof items>) => buildWearContext(settings, all);

  async function variation(o: Outfit) {
    if (!items) return;
    setError("");
    setVarBusy(o.id);
    try {
      const byId = new Map(items.map((i) => [i.id, i]));
      const base: StyleContext = lastCtx.current ?? {
        request: o.request,
        presets: [],
        occasion: o.occasion,
        weather: "",
        preferences: preferenceText(settings),
        count: 1,
      };
      const ctx: StyleContext = {
        ...base,
        feedback: feedbackSummary(await db.outfits.toArray(), byId),
        wear: await wearContext(items),
        request: `${base.request ? base.request + ". " : ""}Give ONE new look in the same mood as "${o.name}" (${o.aesthetic}) but built around different key pieces.`,
        count: 1,
        avoid: [...(results ?? []).map((r) => describeCombo(r, byId)), describeCombo(o, byId)].filter(Boolean),
      };
      const [fresh] = await generateOutfits(cfg, items, ctx);
      await db.outfits.add(fresh);
      setResultIds((cur) => {
        const at = cur.indexOf(o.id);
        const next = [...cur];
        next.splice(at < 0 ? 0 : at + 1, 0, fresh.id);
        return next;
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setVarBusy(null);
    }
  }

  async function alternative(o: Outfit, aesthetic: string) {
    if (!items) return;
    setError("");
    setVarBusy(o.id);
    try {
      const fresh = await reinterpretLook(cfg, o, new Map(items.map((i) => [i.id, i])), aesthetic);
      await db.outfits.add(fresh);
      setResultIds((cur) => {
        const next = [...cur];
        const at = Math.max(0, cur.indexOf(o.id)) + 1;
        next.splice(at, 0, fresh.id);
        setIdx(at); // show the new take straight away on phones, where one look is visible at a time
        return next;
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setVarBusy(null);
    }
  }

  const togglePreset =(p: string) => setPresets((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  async function go() {
    setError("");
    setNote("");
    if (!items) return;
    setBusy(true);
    try {
      let weather = "";
      if (useWeather && settings.weatherEnabled !== false) {
        if (!settings.city.trim()) setNote("Weather skipped: set your location with the pin on Home.");
        else {
          try {
            weather = await fetchWeather(weatherTarget(settings.city, settings.cityPlace), day);
          } catch (e) {
            setNote(`Weather skipped: ${(e as Error).message}`);
          }
        }
      }
      const byId = new Map(items.map((i) => [i.id, i]));
      const feedback = feedbackSummary(await db.outfits.toArray(), byId);
      const ctx: StyleContext = {
        request: [request.trim(), ...VIBES.filter((v) => v.hint && presets.includes(v.preset)).map((v) => v.hint)].filter(Boolean).join(". ") || (pinned ? `Style my ${pinned.name}` : ""),
        presets,
        occasion,
        weather,
        preferences: preferenceText(settings),
        count,
        pinnedItemId: pinned?.id,
        feedback,
        wear: await wearContext(items),
      };
      lastCtx.current = ctx;
      const outfits = await generateOutfits(cfg, items, ctx);
      await db.outfits.bulkAdd(outfits);
      setResultIds(outfits.map((o) => o.id));
      setIdx(0);
      setView("results");
      window.scrollTo({ top: 0 });
      // keep the history tidy: prune old unsaved outfits beyond the latest 40
      const unsaved = (await db.outfits.orderBy("createdAt").reverse().toArray()).filter((o) => !o.saved);
      const drop = unsaved.slice(40).map((o) => o.id);
      if (drop.length) await db.outfits.bulkDelete(drop);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const showing = view === "results" && !!results && results.length > 0;

  return (
    <section className="mx-auto w-full min-w-0 max-w-xl">
      {!showing && (
      <div className="min-w-0 space-y-4">
        <div className="relative flex flex-col items-center pb-1 pt-1 text-center">
          {onOpenSaved && (
            <button type="button" aria-label="Bookmarked looks" title="Saved looks" data-testid="open-saved" onClick={onOpenSaved} className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center rounded-full bg-white text-brand shadow-sm">
              <BookmarkIcon className="h-5 w-5" />
            </button>
          )}
          <HangerBadge />
          <h2 className="mt-3 font-display text-[1.6rem] leading-tight">What are you in the mood for?</h2>
          {planDate && (
            <p className="mt-1 rounded-lg bg-lavender/40 px-3 py-1.5 text-xs text-brand-dark" data-testid="planning-for">
              Planning for {new Date(`${planDate}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}.{" "}
              <button type="button" className="underline" onClick={() => setPlanDate(null)}>
                Cancel
              </button>
            </p>
          )}
          <div className="mt-3 grid w-full grid-cols-3 gap-2" data-testid="stylist-shortcuts">
            {onOpenSaved && (
              <button type="button" onClick={onOpenSaved} data-testid="open-saved-tile" aria-label="Saved looks" className="flex flex-col items-center gap-0.5 rounded-2xl bg-white px-2 py-2.5 text-center shadow-sm">
                <BookmarkIcon className="h-5 w-5 text-brand" />
                <span className="font-display text-[0.95rem] leading-tight">Saved looks</span>
                <span className="text-[11px] text-stone-500">{savedCount === undefined ? "" : `${savedCount} ${savedCount === 1 ? "outfit" : "outfits"}`}</span>
              </button>
            )}
            {onOpenStudio && (
              <button type="button" onClick={onOpenStudio} data-testid="open-studio" className="flex flex-col items-center gap-0.5 rounded-2xl bg-white px-2 py-2.5 text-center shadow-sm">
                <span aria-hidden className="text-xl">🧩</span>
                <span className="font-display text-[0.95rem] leading-tight">Mix &amp; Match</span>
                <span className="text-[11px] text-stone-500">Pick a piece</span>
              </button>
            )}
            {onOpenRotation && (
              <button type="button" onClick={onOpenRotation} data-testid="open-rotation" className="flex flex-col items-center gap-0.5 rounded-2xl bg-white px-2 py-2.5 text-center shadow-sm">
                <span aria-hidden className="text-xl">🔁</span>
                <span className="font-display text-[0.95rem] leading-tight">Rotation builder</span>
                <span className="text-[11px] text-stone-500">Wear it all</span>
              </button>
            )}
          </div>
          {onOpenStyle && (
            <button type="button" onClick={onOpenStyle} className="mt-1 text-sm text-brand-dark underline">
              My style profile
            </button>
          )}
        </div>
        {pinned && (
          <div className="flex items-center gap-3 rounded-xl border border-stone-300 bg-white p-2">
            <Thumb blob={pinned.thumb} alt={pinned.name} className="h-14 w-14 rounded" />
            <div className="grow text-sm">
              <p className="text-xs uppercase tracking-wide text-stone-500">Styling this item</p>
              <p className="font-medium">{pinned.name}</p>
            </div>
            <Btn variant="ghost" onClick={clearPinned}>
              ✕
            </Btn>
          </div>
        )}

        <div className="card space-y-3 p-4" data-testid="moods">
          <div className="flex items-baseline justify-between">
            <div>
              <h3 className="font-display text-xl leading-tight">Select your vibe</h3>
              <p className="text-xs text-stone-500">Choose one or more styles</p>
            </div>
            {(presets.length > 0 || request) && (
              <button type="button" className="text-sm text-stone-600" onClick={() => { setPresets([]); setRequest(""); setOccasion(""); }}>
                Clear all
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {VIBES.map((v) => {
              const on = presets.includes(v.preset);
              return (
                <button
                  key={v.title}
                  type="button"
                  aria-pressed={on}
                  onClick={() => togglePreset(v.preset)}
                  className={`relative flex aspect-[4/3] flex-col items-center justify-between rounded-2xl bg-gradient-to-br ${v.tint} px-1 pb-2 pt-2 text-center shadow-sm ring-2 transition hover:-translate-y-0.5 ${on ? "ring-brand" : "ring-transparent"}`}
                >
                  {on && <span aria-hidden className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[11px] text-white">✓</span>}
                  <span aria-hidden className="mt-1 text-3xl leading-none">{v.emoji}</span>
                  <span className="rounded-full bg-white/85 px-2.5 py-0.5 font-display text-[0.8rem] text-stone-900">{v.title}</span>
                </button>
              );
            })}
          </div>
          <textarea
            className={`${inputCls} rounded-2xl py-3`}
            rows={2}
            aria-label="Optional styling instructions"
            value={request}
            placeholder="Tell me more… e.g. quiet luxury look for a dinner date"
            onChange={(e) => setRequest(e.target.value)}
          />
        </div>

        <div className="card space-y-3 p-4">
          <h3 className="font-display text-xl leading-tight">Refine your style</h3>
          <div className="grid grid-cols-[6.5rem_1fr] items-center gap-x-3 gap-y-3 text-sm">
            <label htmlFor="occ" className="font-medium text-stone-700">Occasion</label>
            <select id="occ" className={inputCls} value={occasion} onChange={(e) => setOccasion(e.target.value)}>
              <option value="">Any occasion</option>
              {OCCASIONS.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            <span className="font-medium text-stone-700">Looks</span>
            <div className="flex gap-1.5" role="group" aria-label="Number of looks">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-pressed={count === n} aria-label={`${n} ${n === 1 ? "look" : "looks"}`} onClick={() => setCount(n)} className={`h-9 w-9 rounded-full border text-sm ${count === n ? "border-brand bg-brand text-white" : "border-stone-200 bg-white text-stone-700"}`}>
                  {n}
                </button>
              ))}
            </div>
            <span className="font-medium leading-tight text-stone-700">
              Aesthetic <span className="block text-xs font-normal text-stone-500">optional</span>
            </span>
            <div className="flex flex-wrap gap-1.5" data-testid="extra-aesthetics">
              {presets.filter((p) => !VIBE_PRESETS.includes(p)).map((p) => (
                <button key={p} type="button" aria-label={`Remove ${p}`} onClick={() => togglePreset(p)} className="rounded-full bg-brand-soft px-3 py-1 text-sm text-brand-dark">
                  {p} ✕
                </button>
              ))}
              <button type="button" aria-expanded={moreAes} onClick={() => setMoreAes((v) => !v)} className="rounded-full border border-stone-200 bg-white px-3 py-1 text-sm text-stone-700">
                + Add more
              </button>
            </div>
            {moreAes && (
              <div className="col-span-2 flex flex-wrap gap-1.5 rounded-xl bg-stone-50 p-2">
                {STYLE_PRESETS.filter((p) => !VIBE_PRESETS.includes(p) && !presets.includes(p)).map((p) => (
                  <Chip key={p} active={false} onClick={() => togglePreset(p)}>
                    {p}
                  </Chip>
                ))}
              </div>
            )}
            <label htmlFor="wx" className="font-medium leading-tight text-stone-700">
              Weather <span className="block text-xs font-normal text-stone-500">optional</span>
            </label>
            <select
              id="wx"
              className={inputCls}
              value={useWeather ? String(day) : "off"}
              onChange={(e) => {
                const v = e.target.value;
                setUseWeather(v !== "off");
                if (v !== "off") setDay(Number(v));
              }}
            >
              <option value="off">Any weather</option>
              {WEATHER_LABEL.map((l, i) => (
                <option key={l} value={i}>
                  {l}{settings.city ? ` in ${settings.city}` : " (set location on Home)"}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5 border-t border-stone-100 pt-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="rot-mode" className="font-medium text-stone-700">
                Rotate my wardrobe
              </label>
              <select id="rot-mode" className="rounded-xl border border-stone-200 bg-white px-2 py-1" value={settings.rotationMode} onChange={(e) => onSettings({ ...settings, rotationMode: e.target.value as Settings["rotationMode"] })}>
                <option value="off">Off</option>
                <option value="soft">Soft (prefer unworn)</option>
                <option value="hard">Hard (never repeat)</option>
              </select>
            </div>
            {settings.rotationMode !== "off" && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="rot-days" className="text-stone-600">
                    Don't repeat tops, bottoms or dresses worn in the last
                  </label>
                  <DaysInput id="rot-days" value={settings.rotationDays} onChange={(n) => onSettings({ ...settings, rotationDays: n })} />
                  <span className="text-stone-600">days</span>
                  {[7, 30, 180].map((d) => (
                    <button key={d} className="text-xs text-stone-500 underline" onClick={() => onSettings({ ...settings, rotationDays: d })}>
                      {d === 7 ? "1 week" : d === 30 ? "1 month" : "6 months"}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-stone-500">
                  {settings.rotationMode === "hard"
                    ? "Hard: only pieces not worn in that time. A small wardrobe reuses the longest-unworn pieces and says so."
                    : "Soft: asked to avoid recently worn pieces, but may reuse them. Exact repeats of a worn look are always blocked."}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="card space-y-2 p-4" data-testid="summary">
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Your styling request</p>
          <div className="flex flex-wrap gap-1.5 text-sm">
            {presets.map((p) => (
              <span key={p} className="rounded-full bg-brand-soft px-2.5 py-0.5 text-brand-dark">{p}</span>
            ))}
            {occasion && <span className="rounded-full bg-stone-100 px-2.5 py-0.5">{occasion}</span>}
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5">{count} {count === 1 ? "look" : "looks"}</span>
            {useWeather && <span className="rounded-full bg-stone-100 px-2.5 py-0.5">{WEATHER_LABEL[day]}{settings.city ? ` in ${settings.city}` : ""}</span>}
            {pinned && <span className="rounded-full bg-stone-100 px-2.5 py-0.5">Built around {pinned.name}</span>}
          </div>
          {request.trim() && <p className="text-sm italic text-stone-600">“{request.trim()}”</p>}
          <p className="text-xs text-stone-500">Using your existing wardrobe</p>
        </div>

        {!settings.apiKey && <p className="text-xs text-amber-800">Add your Gemini API key in Settings first.</p>}
        {note && <p className="text-xs text-stone-600">{note}</p>}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        <button
          type="button"
          aria-label="Style me"
          onClick={go}
          disabled={busy || !items}
          className="flex w-full flex-col items-center rounded-full bg-brand px-6 py-3 text-white shadow-lg shadow-brand/30 transition hover:bg-brand-dark disabled:opacity-50"
        >
          <span className="flex items-center gap-2 text-lg font-medium">
            <SparkleIcon className="h-5 w-5" aria-hidden /> {busy ? "Styling…" : "Style Me"} <span aria-hidden>→</span>
          </span>
          <span className="text-xs text-white/80">Create outfits from your wardrobe</span>
        </button>
      </div>
      )}
      {showing && (
      <div className="min-w-0 space-y-4" data-testid="results-page">
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Back to my request" data-testid="results-back" onClick={() => { setView("form"); setResultIds([]); }} className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-stone-700 shadow-sm">
            <BackIcon />
          </button>
          <div>
            <h2 className="font-display text-2xl leading-tight">Your looks</h2>
            <p className="text-xs text-stone-500">{[...presets.slice(0, 2), occasion].filter(Boolean).join(" · ") || "Styled from your wardrobe"}</p>
          </div>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        {results?.map((o, i) => (
          <div key={o.id} data-idx={i} className={i === Math.min(idx, results.length - 1) ? "" : "hidden md:block"}>
            <OutfitCard outfit={o} settings={settings} onVariation={variation} onAlternative={alternative} variationBusy={varBusy === o.id} />
            {planDate && (
              <button
                type="button"
                data-testid="plan-for-date"
                className="mt-2 w-full rounded-full bg-brand px-4 py-2.5 text-sm text-white"
                onClick={async () => {
                  await db.plans.put({ date: planDate, outfitId: o.id, ...(occasion ? { occasion } : {}) });
                  setPlanDate(null);
                  onPlanned?.();
                }}
              >
                Plan for {new Date(`${planDate}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}
              </button>
            )}
          </div>
        ))}
      </div>
      )}
    </section>
  );
}
