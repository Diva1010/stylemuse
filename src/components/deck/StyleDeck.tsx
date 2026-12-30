import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../db";
import { accessoryChoices, addChoices, deckKey, deckVersion, isComplete, isRunning, mainPiece, piecesOf, readDeck, runFor, styleRequest, subscribeDeck, writeDeck, type Deck } from "../../lib/deck";
import { applyAdd } from "../../lib/elevate";
import { normaliseProfile, preferenceText } from "../../lib/profile";
import { describeCombo, feedbackSummary, generateOutfits, wardrobeIsStylable, type StyleContext } from "../../lib/stylist";
import { localDate } from "../../lib/wear";
import { buildWearContext } from "../../lib/wearctx";
import { weatherChecks, weatherChip } from "../../lib/weathercheck";
import type { DayForecast } from "../../lib/weather";
import type { Outfit, Settings, WardrobeItem, WearLog } from "../../types";
import type { Prefill } from "../HomeView";
import { DeckCard, TINTS } from "./DeckCard";
import { FlatLay } from "./FlatLay";
import { DailyChallenge } from "./DailyChallenge";
import { dayName, ScheduleFlow } from "./ScheduleFlow";

export interface StyleDeckProps {
  settings: Settings;
  items: WardrobeItem[];
  wears: WearLog[];
  onOpenLook: (id: string) => void;
  forecast: DayForecast | null;
  /** False while today's forecast is still on its way: nothing is generated until then. */
  weatherReady: boolean;
  onSettings: () => void;
  onAddClothes: () => void;
  onStyleLook: (pinId: string, prefill: Prefill) => void;
}

const LENS_REQUEST = { women: "Style for womenswear.", men: "Style for menswear.", neutral: "Keep the styling gender-neutral.", all: "" } as const;
const SWIPE = 90;
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const solid = { background: "#fff" };
const ROUND = "rounded-full border-[1px] border-brand/25 px-4 py-2 text-[13px] font-medium text-stone-800 shadow-sm disabled:opacity-50";

async function makeLooks(settings: Settings, items: WardrobeItem[], weather: string, count: number, extra: { request?: string; avoid?: string[] } = {}): Promise<Outfit[]> {
  const byId = new Map(items.map((i) => [i.id, i]));
  const lens = normaliseProfile(settings.profile).lens ?? "all";
  const ctx: StyleContext = {
    request: [extra.request ?? "Looks to wear today.", LENS_REQUEST[lens]].filter(Boolean).join(" "),
    presets: [],
    occasion: "",
    weather,
    preferences: preferenceText(settings),
    count,
    avoid: extra.avoid,
    feedback: feedbackSummary(await db.outfits.toArray(), byId),
    wear: await buildWearContext(settings, items),
  };
  return generateOutfits({ apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs }, items, ctx);
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-48 flex-col items-center justify-center gap-3 px-2 py-6 text-center text-sm text-stone-600">{children}</div>;
}

export function StyleDeck({ settings, items, wears, onOpenLook, forecast, weatherReady, onSettings, onAddClothes, onStyleLook }: StyleDeckProps) {
  const [tab, setTab] = useState<"curated" | "challenge">("curated");
  const lens = normaliseProfile(settings.profile).lens ?? "all";
  const key = deckKey(localDate(), settings.city, lens);
  useSyncExternalStore(subscribeDeck, deckVersion);
  const deck = readDeck(key);
  const busy = isRunning(key);
  const blocker = wardrobeIsStylable(items);
  const hasKey = !!settings.apiKey;

  const generate = () =>
    runFor(key, async () => {
      try {
        writeDeck(key, { looks: await makeLooks(settings, items, forecast?.text ?? "", 3), at: 0 });
      } catch (e) {
        writeDeck(key, { looks: [], at: 0, error: (e as Error).message });
      }
    });

  // once a day: only when there is no deck at all for today (a failed one stays failed until Retry)
  const needed = weatherReady && !blocker && hasKey && !deck && !busy;
  useEffect(() => {
    if (needed) void generate();
  }, [needed, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const tabButton = (id: typeof tab, label: string) => (
    <button
      type="button"
      role="tab"
      id={`deck-tab-${id}`}
      aria-selected={tab === id}
      aria-controls="deck-panel"
      tabIndex={tab === id ? 0 : -1}
      onClick={() => setTab(id)}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const other = id === "curated" ? "challenge" : "curated";
        setTab(other);
        document.getElementById(`deck-tab-${other}`)?.focus();
      }}
      className={`flex-1 rounded-lg px-2 py-1.5 text-[13px] font-medium transition ${tab === id ? "bg-brand-dark text-white shadow-sm" : "text-stone-600"}`}
    >
      {label}
    </button>
  );
  const byId = new Map(items.map((i) => [i.id, i]));
  const count = deck?.looks.filter((l) => isComplete(l, byId)).length || 3;

  return (
    <div className="card p-4" data-testid="style-deck">
      <h3 className="font-display text-2xl">
        Today's Style Deck <span aria-hidden className="text-brand">✦</span>
      </h3>
      <p className="text-xs text-stone-500">Swipe &amp; customize 3 curated looks</p>
      <div role="tablist" aria-label="Style deck" className="mt-3 flex gap-1 rounded-xl bg-[#ece7f1] p-1">
        {tabButton("curated", `AI Curated (${count})`)}
        {tabButton("challenge", "Daily Challenge")}
      </div>
      <div role="tabpanel" id="deck-panel" aria-labelledby={`deck-tab-${tab}`}>
        {tab === "challenge" ? (
          <DailyChallenge settings={settings} items={items} wears={wears} forecast={forecast} weatherReady={weatherReady} onAddClothes={onAddClothes} onOpenLook={onOpenLook} />
        ) : blocker ? (
          <Panel>
            <p>{blocker}</p>
            <button type="button" className="rounded-full bg-brand px-4 py-2 text-sm text-white" onClick={onAddClothes}>
              Add clothes
            </button>
          </Panel>
        ) : deck && !deck.error && (!busy || deck.looks.length > 0) ? (
          <Stack key={key} deckId={key} deck={deck} settings={settings} items={items} forecast={forecast} onSettings={onSettings} onStyleLook={onStyleLook} />
        ) : busy ? (
          <div className="space-y-3 py-4" role="status" aria-label="Putting today's looks together" data-testid="deck-skeleton">
            <div className="mx-auto h-[380px] w-[240px] animate-pulse rounded-2xl bg-stone-200/80 motion-reduce:animate-none" />
            <div className="mx-auto h-3 w-40 animate-pulse rounded-full bg-stone-200 motion-reduce:animate-none" />
          </div>
        ) : !hasKey ? (
          <Panel>
            <p>Add your Gemini key in Settings to get today's looks</p>
            <button type="button" className="text-brand-dark underline" onClick={onSettings}>
              Open Settings
            </button>
          </Panel>
        ) : deck?.error ? (
          <Panel>
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-800" data-testid="deck-error">
              Couldn't make today's looks. {deck.error}
            </p>
            <button type="button" className="rounded-full bg-brand px-5 py-2 text-sm text-white" onClick={() => void generate()}>
              Retry
            </button>
          </Panel>
        ) : (
          <Panel>
            <p role="status">Checking today's weather…</p>
          </Panel>
        )}
      </div>
    </div>
  );
}

function Stack({ deckId, deck, settings, items, forecast, onSettings, onStyleLook }: { deckId: string; deck: Deck; settings: Settings; items: WardrobeItem[]; forecast: DayForecast | null; onSettings: () => void; onStyleLook: StyleDeckProps["onStyleLook"] }) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const looks = deck.looks.filter((l) => isComplete(l, byId));
  const missing = deck.looks.length - looks.length;
  const at = Math.min(deck.at, looks.length);
  const look = looks[at];
  const working = isRunning(deckId);

  const records = useLiveQuery(async () => db.outfits.bulkGet(looks.map((l) => l.id)), [looks.map((l) => l.id).join()]);
  const isSaved = (id: string) => !!records?.some((r) => r?.id === id && r.saved);

  const [flipped, setFlipped] = useState(false);
  const [adding, setAdding] = useState(false);
  const [drag, setDrag] = useState(0);
  const [leaving, setLeaving] = useState<-1 | 0 | 1>(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<{ text: string; retry: () => void } | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const still = reducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number; id: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    setFlipped(false);
    setAdding(false);
    setDrag(0);
    setLeaving(0);
  }, [look?.id]);

  const update = (patch: (d: Deck) => Deck) => writeDeck(deckId, patch(readDeck(deckId) ?? deck));

  async function save(l: Outfit, saved: boolean) {
    const kept = await db.outfits.get(l.id);
    if (kept) await db.outfits.update(l.id, { saved });
    else if (saved) await db.outfits.put({ ...l, saved: true });
  }

  /** Right saves, left skips; both bring up the next look. */
  function advance(dir: -1 | 1) {
    if (!look || leaving) return;
    if (dir > 0) void save(look, true);
    setStatus(dir > 0 ? `Saved ${look.name}` : `Skipped ${look.name}`);
    setLeaving(dir);
    timer.current = window.setTimeout(() => {
      update((d) => ({ ...d, at: at + 1 }));
      setLeaving(0);
      setDrag(0);
    }, 220);
  }

  async function addPiece(l: Outfit, piece: WardrobeItem) {
    const next = applyAdd(l, piece);
    update((d) => ({ ...d, looks: d.looks.map((x) => (x.id === l.id ? next : x)) }));
    if (await db.outfits.get(l.id)) await db.outfits.update(l.id, { items: next.items, stale: true });
    setAdding(false);
    setStatus(`Added ${piece.name}`);
  }

  /** New look(s) with today's weather: one in place of `replace`, or enough to fill the gaps left by deleted pieces. */
  function remix(replace?: Outfit) {
    if (!settings.apiKey) return onSettings();
    setError(null);
    const n = replace ? 1 : missing || 1;
    void runFor(deckId, async () => {
      try {
        const made = await makeLooks(settings, items, forecast?.text ?? "", n, {
          request: replace ? `Give one new look for today built around different key pieces from "${replace.name}".` : "New looks to wear today.",
          avoid: looks.map((l) => describeCombo(l, byId)),
        });
        update((d) => {
          if (replace) return { ...d, looks: d.looks.map((x) => (x.id === replace.id ? made[0] : x)) };
          const whole = d.looks.filter((l) => isComplete(l, byId));
          return { ...d, looks: [...whole, ...made], at: whole.length };
        });
      } catch (e) {
        setError({ text: (e as Error).message, retry: () => remix(replace) });
      }
    });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (e.altKey || e.metaKey || e.ctrlKey || (e.target as Element).closest("input,textarea,select,[role=dialog]")) return;
    e.preventDefault();
    stage.current?.focus({ preventScroll: true });
    advance(e.key === "ArrowRight" ? 1 : -1);
  }

  const down = (e: React.PointerEvent) => {
    dragged.current = false;
    if (e.button !== 0 || leaving || (e.target as Element).closest("[data-nodrag]")) return;
    press.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
  };
  const move = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    if (!p.moved) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - p.y)) return;
      p.moved = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    setDrag(dx);
  };
  const up = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    if (!p.moved) return;
    dragged.current = true;
    const dx = e.clientX - p.x;
    if (e.type !== "pointercancel" && Math.abs(dx) > SWIPE) advance(dx > 0 ? 1 : -1);
    else setDrag(0);
  };
  const tap = (e: React.MouseEvent) => {
    if (dragged.current) return void (dragged.current = false);
    if ((e.target as Element).closest("[data-nodrag],button")) return;
    setFlipped((f) => !f);
  };

  const pieces = look ? piecesOf(look, byId) : [];
  const checks = weatherChecks(pieces, forecast);
  const extras = look ? accessoryChoices(look, items, forecast) : [];
  const chipsFor = (l: Outfit) => [l.aesthetic, weatherChip(piecesOf(l, byId), forecast)].filter(Boolean);
  const offset = leaving ? leaving * 420 : drag;
  const front: React.CSSProperties = still
    ? { opacity: leaving ? 0 : 1, transition: "opacity .2s" }
    : { transform: `translateX(${offset}px) rotate(${offset / 22}deg)`, opacity: leaving ? 0 : 1, transition: press.current?.moved ? "none" : "transform .22s ease-out, opacity .22s" };
  // the next cards peek out from behind, a little turned
  const behind = [looks[at + 1], looks[at + 2]];

  return (
    <div onKeyDown={onKeyDown}>
      <p className="sr-only" role="status">
        {status}
      </p>
      {missing > 0 && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[12px] text-amber-900" data-testid="deck-missing">
          <span className="grow">
            {missing === 1 ? "A look used" : `${missing} looks used`} a piece you've deleted, so {missing === 1 ? "it's" : "they're"} hidden.
          </span>
          <button type="button" className="shrink-0 font-semibold underline" disabled={working} onClick={() => remix()}>
            {working ? "Remixing…" : "Remix"}
          </button>
        </div>
      )}
      {!look ? (
        looks.length > 0 && (
          <Panel>
            <p className="font-display text-xl text-stone-900" data-testid="deck-done">
              You've seen today's looks
            </p>
            <button type="button" className={ROUND} style={solid} onClick={() => update((d) => ({ ...d, at: 0 }))}>
              Go through them again
            </button>
          </Panel>
        )
      ) : (
        <>
          <div ref={stage} tabIndex={0} role="group" aria-label="Look cards. Right arrow saves, left arrow skips." className="relative mx-auto mt-3 h-[410px] w-full max-w-[380px] overflow-hidden rounded-2xl outline-offset-[-2px]" data-testid="deck-stage">
            {[1, 0].map((n) => {
              const l = behind[n];
              return l ? (
                <div key={l.id} aria-hidden className="absolute left-1/2 top-5 h-[360px] w-[230px] -translate-x-1/2 overflow-hidden rounded-2xl p-3 shadow-md ring-1 ring-black/5" style={{ background: TINTS[(at + n + 1) % 3], transform: `translateX(calc(-50% + ${n ? 36 : 22}px)) rotate(${n ? 10 : 5}deg)`, translate: "none" }}>
                  <div className="flex h-full flex-col">
                    <FlatLay pieces={piecesOf(l, byId)} />
                  </div>
                </div>
              ) : null;
            })}
            <div key={look.id} className={`absolute left-[calc(50%-124px)] top-3 h-[385px] w-[248px] cursor-grab select-none ${still ? "" : "active:cursor-grabbing"}`} style={{ ...front, touchAction: "pan-y" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={tap} data-testid="deck-front">
              <DeckCard
                look={look}
                number={at + 1}
                total={looks.length}
                pieces={pieces}
                chips={chipsFor(look)}
                tint={TINTS[at % 3]}
                saved={isSaved(look.id)}
                flipped={flipped}
                onFlip={() => setFlipped((f) => !f)}
                onSave={() => void save(look, !isSaved(look.id))}
                onAddLayer={() => setAdding((a) => !a)}
                adding={adding ? { choices: addChoices(look, items, forecast), pick: (i) => void addPiece(look, i), close: () => setAdding(false) } : null}
              />
            </div>
          </div>

          <div className="mt-2 flex items-center justify-center gap-3">
            <button type="button" className={ROUND} style={solid} onClick={() => advance(-1)} aria-label="Skip this look">
              ✕ Skip
            </button>
            <button type="button" className={ROUND} style={solid} onClick={() => advance(1)} aria-label="Save this look">
              ♥ Save
            </button>
          </div>
          <p aria-hidden className="mt-1 text-center text-[11px] text-stone-500">
            ← Swipe left to skip · Swipe right to save →
          </p>

          <div className="mt-3" data-testid="weather-check">
            <h4 className="font-display text-[1.05rem]">Weather check</h4>
            {!forecast ? (
              <p className="text-xs text-stone-500">No forecast, so nothing is checked. Set your location above.</p>
            ) : (
              <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                {checks.map((c) => (
                  <li key={c.id} data-ok={c.ok} className="flex items-center gap-1.5">
                    <span aria-hidden className={c.ok ? "font-bold text-emerald-700" : "text-stone-400"}>
                      {c.ok ? "✓" : "–"}
                    </span>
                    <span className="sr-only">{c.ok ? "Yes: " : "No: "}</span>
                    {c.text}
                  </li>
                ))}
              </ul>
            )}
            {extras.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Accessories you own" role="group">
                {extras.map((i) => (
                  <button key={i.id} type="button" className="max-w-full truncate rounded-full border-[1px] border-brand/25 px-2.5 py-1 text-[12px] text-stone-800" style={solid} onClick={() => void addPiece(look, i)}>
                    + {i.name}
                  </button>
                ))}
              </div>
            )}
            {look.optionalAdditions.length > 0 && (
              <p className="mt-2 text-xs text-stone-500" data-testid="deck-not-owned">
                Not in your wardrobe: {look.optionalAdditions.join(", ")}
              </p>
            )}
          </div>

          {error && (
            <div role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800" data-testid="remix-error">
              {error.text}{" "}
              <button type="button" className="font-semibold underline" onClick={error.retry}>
                Retry
              </button>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-200 pt-3">
            <button type="button" className={ROUND} style={solid} disabled={working} onClick={() => remix(look)}>
              {working ? "Remixing…" : "Remix Look"}
            </button>
            <button type="button" className={ROUND} style={solid} onClick={() => setScheduling(true)}>
              Schedule to Calendar
            </button>
            <button
              type="button"
              className="grow rounded-full bg-brand-dark px-4 py-2 text-[13px] font-medium text-white shadow-md shadow-brand/30"
              onClick={() => {
                const pin = mainPiece(pieces);
                if (pin) onStyleLook(pin.id, { request: styleRequest(pieces, pin), occasion: "", presets: [] });
              }}
            >
              Style Me in This Look →
            </button>
          </div>
        </>
      )}
      {scheduling && look && (
        <ScheduleFlow
          look={look}
          byId={byId}
          settings={settings}
          onClose={() => setScheduling(false)}
          onDone={(date) => {
            setScheduling(false);
            setStatus(`Scheduled for ${dayName(date)}`);
          }}
        />
      )}
      {status.startsWith("Scheduled") && <p className="mt-2 text-center text-xs text-brand-dark" data-testid="deck-scheduled">{status}</p>}
    </div>
  );
}

/** True when the card fits in the window, so it can stay put while the left column scrolls. */
export function useFitsWindow() {
  // a callback ref: the column appears only after the wardrobe has loaded
  const [el, ref] = useState<HTMLDivElement | null>(null);
  const [fits, setFits] = useState(false);
  useEffect(() => {
    if (!el) return;
    const measure = () => setFits(el.offsetHeight + 24 <= window.innerHeight);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [el]);
  return { ref, fits };
}
