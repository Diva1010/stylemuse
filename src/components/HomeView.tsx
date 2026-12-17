import { TrendsCard } from "./TrendsCard";
import { useEffect, useMemo, useState } from "react";
import type React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { homeSummary } from "../lib/home";
import { normaliseProfile } from "../lib/profile";
import { weatherTarget } from "../lib/places";
import { fetchWeather } from "../lib/weather";
import { daysBetween, localDate } from "../lib/wear";
import type { Outfit, Settings, WardrobeItem } from "../types";
import { LookBoard } from "./LookBoard";
import { Thumb } from "./ui";
import { DEFAULT_INSPIRATION, OCCASION_SUGGESTIONS, cleanCards, defaultOccasionCards, inspirationList, occasionCardList } from "../lib/occasions";
import { artFor, loadArt, saveArt, type ArtMap } from "../lib/cardart";
import { STYLE_PRESETS, type HomeCard } from "../types";
import { CardEditor } from "./CardEditor";
import { LocationSheet } from "./LocationSheet";
import { BookmarkIcon, CalendarIcon, ChartIcon, ChevronRight, HeartIcon, SparkleIcon, SuitcaseIcon } from "./icons";
import { CompleteLook } from "./CompleteLook";
import { vibeList, vibePrefill } from "../lib/vibes";
import { usePhoto } from "./PhotoTile";

export interface Prefill {
  request: string;
  occasion: string;
  presets: string[];
  /** Set when the Stylist is opened from "Plan this day": the look can then be planned for that date. */
  planDate?: string;
}

const ShuffleIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 7h3.5c2 0 3.2 1 4.5 3l2 4c1.300 2 2.500 3 4.500 3H21M3 17h3.500c2 0 3.200-1 4.500-3M13 10c1.300-2 2.500-3 4.500-3H21" />
    <path d="m18.500 4.500 2.500 2.500-2.500 2.500M18.500 14.500l2.500 2.500-2.500 2.500" />
  </svg>
);

const MOOD_TINT = ["from-[#f6e0e8] to-[#e9cfe0]", "from-[#efe3d5] to-[#e2cfc0]", "from-[#f4dfe0] to-[#e8c3cc]", "from-[#e8e1f6] to-[#d6cdee]", "from-[#f7dbe5] to-[#ecc3d6]", "from-[#dcebf3] to-[#cbdcec]"];

/** A look as a small flat-lay collage of the user's own pieces. */
function LookCard({ o, items, onOpen, onHeart }: { o: Outfit; items: Map<string, WardrobeItem>; onOpen: () => void; onHeart: () => void }) {
  return (
    <div className="card relative w-40 shrink-0 snap-start p-2" data-testid="home-look">
      <button onClick={onOpen} aria-label={`Open ${o.name}`} className="block w-full text-left">
        <LookBoard outfit={o} byId={items} className="!rounded-xl" />
        <p className="mt-2 truncate font-display text-[0.95rem]">{o.name}</p>
        <p className="truncate text-[11px] text-stone-500">{o.aesthetic}</p>
      </button>
      <button aria-label={o.saved ? `Unsave ${o.name}` : `Save ${o.name}`} onClick={onHeart} className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow-sm">
        <HeartIcon className={`h-4 w-4 ${o.saved ? "text-brand" : "text-stone-400"}`} filled={o.saved} />
      </button>
    </div>
  );
}

/** A vibe card: the user's own picture if they set one, else a Pexels photo of the vibe when there is a key, else the sticker. */
function VibeTile({ id, label, art, pexelsKey, tint, selected, onClick }: { id: string; label: string; art: { emoji: string; image?: string }; pexelsKey?: string; tint: string; selected: boolean; onClick: () => void }) {
  const photo = usePhoto(art.image ? undefined : pexelsKey, `${label} outfit`);
  return <Tile id={id} label={label} art={photo ? { ...art, image: photo.thumb } : art} tint={tint} selected={selected} onClick={onClick} className="h-[7.5rem] w-[5rem] shrink-0 snap-start" small />;
}

/** A Home card: a sticker above the name, or the user's photo behind it. */
function Tile({ id, label, art, tint, onClick, className, big, small, selected }: { id: string; label: string; art: { emoji: string; image?: string }; tint: string; onClick: () => void; className: string; big?: boolean; small?: boolean; selected?: boolean }) {
  return (
    <button
      data-focus={id}
      data-label={label}
      onClick={onClick}
      {...(selected === undefined ? {} : { "aria-pressed": selected })}
      className={`relative flex flex-col items-center justify-end overflow-hidden rounded-2xl bg-gradient-to-br ${tint} p-2 text-center shadow-sm transition hover:-translate-y-0.5 ${selected ? "ring-2 ring-brand ring-offset-2 ring-offset-white" : ""} ${className}`}
    >
      {art.image ? (
        <>
          <img src={art.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
          {art.emoji && (
            <span aria-hidden className="absolute left-2 top-1.5 text-2xl drop-shadow">
              {art.emoji}
            </span>
          )}
        </>
      ) : (
        art.emoji && (
          <span aria-hidden className={`flex grow items-center justify-center leading-none ${big ? "text-[4.25rem]" : "text-5xl"}`}>
            {art.emoji}
          </span>
        )
      )}
      {selected && (
        <span aria-hidden className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[11px] text-white">
          ✓
        </span>
      )}
      <span className={`relative rounded-full bg-white/85 font-display leading-tight text-stone-900 ${big ? "px-3 py-1 text-sm" : small ? "px-1.5 py-0.5 text-[0.72rem]" : "px-2 py-0.5 text-[0.8rem]"}`}>{label}</span>
    </button>
  );
}

function Hero({ onOpen, empty, greeting, weather, city, onLocation }: { onOpen: (tab: "wardrobe" | "stylist") => void; empty: boolean; greeting: string; weather: string; city: string; onLocation: () => void }) {
  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#fff3f6] via-[#fbe3ec] to-[#f3dcf0] px-6 pb-6 pt-7 shadow-[0_18px_40px_-24px_rgba(106,74,140,0.55)] ring-1 ring-white/70" data-testid="hero">
      <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/50 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-8 h-40 w-40 rounded-full bg-lavender/30 blur-2xl" />
      {/* Optional picture: drop a file at public/art/hero.webp and it appears here. */}
      <img src="art/hero.webp" alt="" className="pointer-events-none absolute inset-y-0 right-0 h-full w-1/2 object-cover object-top opacity-95 [mask-image:linear-gradient(to_left,black_60%,transparent)]" onError={(e) => (e.currentTarget.style.display = "none")} />
      <div className="relative max-w-[78%] sm:max-w-[60%]">
        <div className="flex items-center gap-1.5">
          <SparkleIcon className="h-4 w-4 text-gold" />
          <p className="font-display text-xl text-stone-900">StyleMuse</p>
        </div>
        <button type="button" aria-label="Change location" onClick={onLocation} data-testid="location-pill" className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs text-stone-700 shadow-sm">
          <span aria-hidden>📍</span>
          <span className="truncate">{city ? city.split(",").slice(0, 2).join(",") : "Set your location"}</span>
          <span aria-hidden className="text-stone-400">⌄</span>
        </button>
        <p className="mt-5 font-script text-2xl text-brand">{greeting}</p>
        <h2 className="mt-1 font-display text-[2.2rem] leading-[1.05] text-stone-900">What are we dressing for?</h2>
        {weather && (
          <p className="mt-2 text-sm text-stone-600" data-testid="home-weather">
            Today · {weather}
          </p>
        )}
      </div>
      <div className="relative mt-5">
        <button aria-label="Create my look" onClick={() => onOpen(empty ? "wardrobe" : "stylist")} className="flex w-full items-center justify-center gap-2 rounded-full bg-brand py-3.5 text-base font-medium text-white shadow-lg shadow-brand/30 transition hover:bg-brand-dark sm:w-72">
          {empty ? "Add your first pieces" : "Create my look"} <SparkleIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function Banner({ icon, title, sub, cta, onClick, label }: { icon: React.ReactNode; title: string; sub: string; cta?: string; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} aria-label={label} className="card flex w-full items-center gap-3 p-3 text-left transition hover:-translate-y-0.5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">{icon}</span>
      <span className="min-w-0 grow">
        <span className="block font-display text-lg leading-tight">{title}</span>
        <span className="block text-xs text-stone-500">{sub}</span>
      </span>
      {cta ? <span className="shrink-0 rounded-full bg-brand px-3.5 py-1.5 text-xs font-medium text-white">{cta}</span> : <ChevronRight className="h-4 w-4 shrink-0 text-stone-400" />}
    </button>
  );
}

export function LinkTile({ icon, title, sub, onClick, label }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void; label: string }) {
  return <Banner icon={icon} title={title} sub={sub} onClick={onClick} label={label} />;
}

export function HomeView({
  settings,
  onQuickStyle,
  onStyleItem,
  onOpenRotation,
  onOpenTrend,
  onOpenSaved,
  onOpenLook,
  onOpen,
  onOpenCategory,
  onSettings,
  focusId,
  onFocused,
}: {
  settings: Settings;
  onQuickStyle: (p: Prefill) => void;
  onStyleItem: (id: string) => void;
  onOpenRotation?: () => void;
  onOpenTrend: (id: string) => void;
  onOpenSaved: () => void;
  onOpenLook: (id: string) => void;
  onOpen: (tab: "wardrobe" | "stylist" | "plan" | "gaps" | "style") => void;
  onOpenCategory: (id: string) => void;
  onSettings: (s: Settings) => void;
  /** Collection last opened: scrolled back into view when Home returns. */
  focusId?: string | null;
  onFocused?: () => void;
}) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const outfits = useLiveQuery(() => db.outfits.toArray(), []);
  const [weather, setWeather] = useState("");
  const [managing, setManaging] = useState<"occasions" | "inspiration" | null>(null);
  const [locating, setLocating] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [editMenu, setEditMenu] = useState(false);
  const [art, setArtState] = useState<ArtMap>(loadArt);
  const setArt = (a: ArtMap) => {
    setArtState(a);
    return saveArt(a);
  };
  const city = settings.city.trim();
  const cityKey = `${city}|${settings.cityPlace?.lat ?? ""}`;

  useEffect(() => {
    let live = true;
    setWeather("");
    if (city && settings.weatherEnabled !== false)
      fetchWeather(weatherTarget(city, settings.cityPlace), 0)
        .then((w) => live && setWeather(w))
        .catch(() => undefined); // a weather hiccup shouldn't touch the dashboard
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cityKey, settings.weatherEnabled]);

  const today = localDate();
  const trips = useLiveQuery(() => db.trips.toArray(), []);
  const plans = useLiveQuery(() => db.plans.toArray(), []);
  const ready = !!items;
  useEffect(() => {
    if (!ready || !focusId) return;
    const el = [...document.querySelectorAll("[data-focus]")].find((n) => n.getAttribute("data-focus") === focusId);
    el?.scrollIntoView({ block: "center", inline: "center" });
    onFocused?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  const sum = useMemo(() => (items && wears && outfits ? homeSummary(items, wears, outfits, today) : null), [items, wears, outfits, today]);
  if (!items || !sum) return null;
  const byId = new Map(items.map((i) => [i.id, i]));
  const profile = normaliseProfile(settings.profile);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const savedCount = (outfits ?? []).filter((o) => o.saved).length;
  const planned = (plans ?? []).filter((p) => daysBetween(today, p.date) >= 0 && daysBetween(today, p.date) < 7).length;
  const nextTrip = (trips ?? [])
    .map((tr) => ({ tr, d: daysBetween(today, tr.startDate) }))
    .filter((x) => x.d >= 0 && x.d <= 30)
    .sort((a, b) => a.d - b.d)[0];

  if (items.length === 0)
    return (
      <div className="space-y-4">
        <Hero onOpen={() => onOpen("wardrobe")} empty greeting={greeting} weather={weather} city={city} onLocation={() => setLocating(true)} />
        <div className="card p-6 text-center text-stone-600">
          <p className="font-display text-xl text-stone-800">Welcome to StyleMuse</p>
          <p className="mt-1 text-sm">Add photos of your clothes in My Wardrobe, then come back here for quick looks and ideas.</p>
        </div>
        {locating && <LocationSheet settings={settings} onChange={onSettings} onClose={() => setLocating(false)} />}
      </div>
    );

  return (
    <section className="space-y-6">
      <Hero onOpen={onOpen} empty={false} greeting={greeting} weather={weather} city={city} onLocation={() => setLocating(true)} />

      <div className="grid grid-cols-2 gap-3" data-testid="quick-access">
        <button type="button" data-testid="home-saved" aria-label="Open saved looks" onClick={onOpenSaved} className="card flex min-h-[5.25rem] items-center gap-3 bg-gradient-to-br from-white to-brand-soft/70 p-3.5 text-left transition hover:-translate-y-0.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-brand shadow-sm">
            <BookmarkIcon className="h-6 w-6" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-lg leading-tight">Saved Looks</span>
            <span className="block text-xs text-stone-500" data-testid="saved-count">{savedCount > 0 ? `${savedCount} ${savedCount === 1 ? "look" : "looks"}` : "None yet"}</span>
          </span>
        </button>
        <button type="button" data-testid="home-rotation-card" aria-label="Open rotation builder" onClick={() => onOpenRotation?.()} className="card flex min-h-[5.25rem] items-center gap-3 bg-gradient-to-br from-white to-lavender/40 p-3.5 text-left transition hover:-translate-y-0.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-brand shadow-sm">
            <ShuffleIcon className="h-6 w-6" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-lg leading-tight">Rotation Builder</span>
            <span className="block text-xs text-stone-500">Mix your wardrobe</span>
          </span>
        </button>
      </div>

      <div className="card p-4" data-testid="quick-styles">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-display text-2xl">Select your vibe</h3>
          <button aria-label="Edit vibe cards" aria-expanded={editMenu} onClick={() => setEditMenu((v) => !v)} className="text-sm text-stone-600">
            Edit
          </button>
        </div>
        {editMenu && (
          <div className="mb-2 flex gap-2" data-testid="vibe-edit-menu">
            <button aria-label="Manage occasion cards" onClick={() => { setEditMenu(false); setManaging("occasions"); }} className="rounded-full border border-lavender px-3 py-1 text-xs text-brand-dark">
              Occasion cards
            </button>
            <button aria-label="Manage inspiration cards" onClick={() => { setEditMenu(false); setManaging("inspiration"); }} className="rounded-full border border-lavender px-3 py-1 text-xs text-brand-dark">
              Style cards
            </button>
          </div>
        )}
        <div className="-mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-2" data-testid="vibe-row">
          {vibeList(settings).map((v, i) => (
            <VibeTile key={v.id} id={v.id} label={v.label} art={artFor(art, v.id)} pexelsKey={settings.pexelsKey} tint={MOOD_TINT[i % 6]} selected={picked.includes(v.id)} onClick={() => setPicked((p) => (p.includes(v.id) ? p.filter((x) => x !== v.id) : [...p, v.id]))} />
          ))}
        </div>
        {settings.pexelsKey?.trim() && (
          <p className="text-[10px] text-stone-400" data-testid="photo-credit">
            Vibe photos from{" "}
            <a className="underline" href="https://www.pexels.com" target="_blank" rel="noreferrer">
              Pexels
            </a>
          </p>
        )}
        {picked.length > 0 && (
          <div className="mt-1 space-y-2" data-testid="vibe-bar">
            <p className="text-sm text-stone-700" data-testid="vibe-picked">
              {vibeList(settings).filter((v) => picked.includes(v.id)).map((v) => v.label).join(" + ")}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-label="Create looks for my vibe" onClick={() => onQuickStyle(vibePrefill(picked, settings))} className="grow rounded-full bg-brand px-4 py-2.5 text-sm font-medium text-white shadow-md shadow-brand/30">
                Create looks ✨
              </button>
              {picked.length === 1 && (
                <button type="button" aria-label="See saved looks for this vibe" onClick={() => onOpenCategory(picked[0])} className="rounded-full border border-lavender px-4 py-2.5 text-sm text-brand-dark">
                  Saved looks
                </button>
              )}
              <button type="button" aria-label="Clear vibe" onClick={() => setPicked([])} className="rounded-full px-3 py-2.5 text-sm text-stone-500">
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {managing === "inspiration" && (
        <CardEditor
          title="Style inspiration cards"
          blurb="Each card opens your saved looks in that aesthetic, or offers to create one. Tap a sticker to change it or add a photo."
          cards={inspirationList(settings).map((l) => ({ id: `aes:${l}`, label: l }))}
          onChange={(xs) => onSettings({ ...settings, inspirationCards: cleanCards(xs.map((x) => x.label)) })}
          makeId={(l) => `aes:${l}`}
          renameKeepsId={false}
          suggestions={[...new Set([...STYLE_PRESETS, ...DEFAULT_INSPIRATION])]}
          art={art}
          onArt={setArt}
          onReset={() => {
            onSettings({ ...settings, inspirationCards: [...DEFAULT_INSPIRATION] });
            setArt(Object.fromEntries(Object.entries(art).filter(([k]) => !k.startsWith("aes:"))));
          }}
          onClose={() => setManaging(null)}
          testId="inspiration-editor"
          rowTestId="insp-row"
        />
      )}
      {managing === "occasions" && (
        <CardEditor
          title="Occasion cards"
          blurb="Each card collects your saved looks for that occasion, or offers to create one. Add your own, rename, reorder, and give each a sticker or photo."
          cards={occasionCardList(settings)}
          onChange={(xs) => {
            const old = new Map(occasionCardList(settings).map((c) => [c.id, c]));
            onSettings({ ...settings, occasionCards: xs.map((x): HomeCard => ({ id: x.id, label: x.label, ...(old.get(x.id)?.base ? { base: old.get(x.id)!.base } : {}) })) });
          }}
          makeId={() => `occ:${Math.random().toString(36).slice(2, 9)}`}
          renameKeepsId
          suggestions={OCCASION_SUGGESTIONS}
          art={art}
          onArt={setArt}
          onReset={() => {
            onSettings({ ...settings, occasionCards: defaultOccasionCards() });
            setArt(Object.fromEntries(Object.entries(art).filter(([k]) => k.startsWith("aes:"))));
          }}
          onClose={() => setManaging(null)}
          testId="occasion-editor"
          rowTestId="occ-row"
        />
      )}

      <TrendsCard settings={settings} weather={weather} onOpenTrend={onOpenTrend} onProfile={() => onOpen("style")} />

      <CompleteLook items={items} weather={weather} settings={settings} onAsk={onQuickStyle} />

      <div className="grid grid-cols-2 gap-3" data-testid="dashboard-tiles">
        <button type="button" aria-label="Open week planner" onClick={() => onOpen("plan")} className="card flex min-h-[7.5rem] flex-col justify-between bg-gradient-to-br from-lavender/40 to-white p-4 text-left transition hover:-translate-y-0.5">
          <CalendarIcon className="h-7 w-7 text-brand" />
          <span>
            <span className="block font-display text-lg leading-tight">Plan your week</span>
            <span className="block text-xs text-stone-500">{planned > 0 ? `${planned} of the next 7 days planned` : "Outfits for upcoming events"}</span>
          </span>
        </button>
        <button type="button" aria-label="Open wardrobe habits and gaps" onClick={() => onOpen("gaps")} className="card flex min-h-[7.5rem] flex-col justify-between bg-gradient-to-br from-blush/60 to-white p-4 text-left transition hover:-translate-y-0.5">
          <ChartIcon className="h-7 w-7 text-brand" />
          <span>
            <span className="block font-display text-lg leading-tight">Your insights</span>
            <span className="block text-xs text-stone-500">Habits, numbers and gaps</span>
          </span>
        </button>
      </div>

      {nextTrip && (
        <Banner
          icon={<SuitcaseIcon className="h-6 w-6" />}
          title={nextTrip.d === 0 ? `${nextTrip.tr.name} starts today` : `${nextTrip.tr.name} is in ${nextTrip.d} day${nextTrip.d === 1 ? "" : "s"}`}
          sub="Plan your outfits and packing"
          label="Trip coming up"
          onClick={() => onOpen("plan")}
        />
      )}

      <div data-testid="home-recent">
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="font-display text-2xl">Your recent looks</h3>
          <button onClick={onOpenSaved} className="text-sm text-stone-600">
            See all ›
          </button>
        </div>
        {sum.recent.length === 0 ? (
          <p className="text-sm text-stone-500">Nothing yet. Ask the stylist for a look.</p>
        ) : (
          <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2">
            {sum.recent.map((o) => (
              <LookCard key={o.id} o={o} items={byId} onOpen={() => onOpenLook(o.id)} onHeart={() => db.outfits.update(o.id, { saved: !o.saved })} />
            ))}
          </div>
        )}
      </div>

      {sum.idle.length > 0 && (
        <div data-testid="home-idle" className="space-y-2.5">
          <div className="flex items-end justify-between gap-2">
            <h3 className="font-display text-2xl">Give these pieces a second life</h3>
            {onOpenRotation && (
              <button type="button" onClick={onOpenRotation} data-testid="home-rotation" className="shrink-0 pb-1 text-sm text-brand-dark underline">
                Build looks
              </button>
            )}
          </div>
          {sum.idle.slice(0, 2).map((i) => (
            <div key={i.id} className="card flex items-center gap-3 p-2.5" data-testid="idle-item">
              <Thumb blob={i.thumb} alt={i.name} className="h-16 w-16 shrink-0 rounded-xl" />
              <div className="min-w-0 grow">
                <p className="truncate font-medium">{i.name}</p>
                <p className="text-xs text-stone-500">You haven't worn this in a while.</p>
              </div>
              <button className="shrink-0 rounded-full bg-brand px-3.5 py-1.5 text-xs font-medium text-white" onClick={() => onStyleItem(i.id)}>
                Mix &amp; match
              </button>
            </div>
          ))}
        </div>
      )}

      <Banner icon={<SparkleIcon className="h-6 w-6" />} title="My Style Profile" sub={profile.aesthetics.length ? profile.aesthetics.slice(0, 3).join(" · ") : "Tell your stylist about your taste"} label="Open my style profile" onClick={() => onOpen("style")} />
      {locating && <LocationSheet settings={settings} onChange={onSettings} onClose={() => setLocating(false)} />}
    </section>
  );
}
