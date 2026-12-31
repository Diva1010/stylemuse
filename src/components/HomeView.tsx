import { TrendsCard } from "./TrendsCard";
import { useEffect, useMemo, useState } from "react";
import type React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { homeSummary } from "../lib/home";
import { normaliseProfile } from "../lib/profile";
import { characterFor } from "../themes/winter/art";
import { weatherTarget } from "../lib/places";
import { fetchDay, type DayForecast } from "../lib/weather";
import { StyleDeck, useFitsWindow } from "./deck/StyleDeck";
import { daysBetween, localDate } from "../lib/wear";
import type { Outfit, Settings, WardrobeItem } from "../types";
import { LookBoard } from "./LookBoard";
import { Thumb } from "./ui";
import { LocationSheet } from "./LocationSheet";
import { BookmarkIcon, CalendarIcon, ChartIcon, ChevronRight, HeartIcon, SparkleIcon, SuitcaseIcon } from "./icons";
import { VibeScene } from "./VibeScenes";
import { vibeList, vibePrefill } from "../lib/vibes";
import { themeOf } from "../themes";
import { AvatarStage } from "./avatar/AvatarStage";
import { lookFor, startWearDrag, type Look } from "../themes/wear";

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

/** A vibe card: a small illustrated scene that plays on a loop (see VibeScenes). */
function VibeTile({ id, label, selected, look, onClick }: { id: string; label: string; selected: boolean; look: Look | null; onClick: () => void }) {
  return (
    <button
      data-focus={id}
      data-label={label}
      onClick={onClick}
      onPointerDown={look ? (e) => startWearDrag(e, look) : undefined}
      aria-pressed={selected}
      className={`vs-tile ${look ? "cursor-grab select-none [-webkit-touch-callout:none]" : ""} relative h-36 w-full overflow-hidden rounded-2xl bg-gradient-to-b from-[#fffaf8] to-[#fbeef0] shadow-sm ring-1 ring-stone-200/70 transition hover:-translate-y-0.5 sm:h-40 ${selected ? "!ring-2 !ring-brand" : ""}`}
    >
      <VibeScene id={id} />
      {selected && (
        <span aria-hidden className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[11px] text-white">
          ✓
        </span>
      )}
      <span className="absolute inset-x-1.5 bottom-1.5 truncate rounded-full bg-white/90 px-2 py-0.5 text-center font-display text-[0.8rem] leading-tight text-stone-900 shadow-sm sm:text-sm">{label}</span>
    </button>
  );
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

function Hero({ onOpen, empty, greeting, weather, city, onLocation, avatar }: { onOpen: (tab: "wardrobe" | "stylist") => void; empty: boolean; greeting: string; weather: string; city: string; onLocation: () => void; avatar: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#fff3f6] via-[#fbe3ec] to-[#f3dcf0] px-6 pb-6 pt-7 shadow-[0_18px_40px_-24px_rgba(106,74,140,0.55)] ring-1 ring-white/70" data-testid="hero">
      <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/50 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-8 h-40 w-40 rounded-full bg-lavender/30 blur-2xl" />
      <div className="relative grid gap-4 sm:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="flex min-w-0 flex-col items-start">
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
          <button aria-label="Create my look" onClick={() => onOpen(empty ? "wardrobe" : "stylist")} className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-brand py-3.5 text-base font-medium text-white shadow-lg shadow-brand/30 transition hover:bg-brand-dark sm:mt-auto sm:w-64">
            {empty ? "Add your first pieces" : "Create my look"} <SparkleIcon className="h-4 w-4" />
          </button>
        </div>
        {avatar}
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

/** Two columns from this width. */
const WIDE = "(min-width: 1024px)";
const WEATHER_WAIT = 8000;

function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const m = window.matchMedia(WIDE);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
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
  onOpenSettings,
  onStyleLook,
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
  onOpenSettings: () => void;
  onStyleLook: (pinId: string, prefill: Prefill) => void;
  /** Collection last opened: scrolled back into view when Home returns. */
  focusId?: string | null;
  onFocused?: () => void;
}) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const outfits = useLiveQuery(() => db.outfits.toArray(), []);
  const [locating, setLocating] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const city = settings.city.trim();
  const cityKey = `${city}|${settings.cityPlace?.lat ?? ""}`;

  // today's forecast, tagged with the place it is for, so a change of city is never read as the old city's weather
  const weatherFor = settings.weatherEnabled !== false && city ? cityKey : "";
  const [got, setGot] = useState<{ for: string; day: DayForecast | null }>({ for: "", day: null });
  useEffect(() => {
    if (!weatherFor) return;
    let live = true;
    const done = (day: DayForecast | null) => live && setGot({ for: weatherFor, day });
    const giveUp = setTimeout(() => done(null), WEATHER_WAIT);
    fetchDay(weatherTarget(city, settings.cityPlace), 0)
      .then(done)
      .catch(() => done(null)) // a weather hiccup shouldn't touch the dashboard
      .finally(() => clearTimeout(giveUp));
    return () => {
      live = false;
      clearTimeout(giveUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weatherFor]);
  const weatherReady = !weatherFor || got.for === weatherFor;
  const forecast = weatherFor && got.for === weatherFor ? got.day : null;
  const weather = forecast?.text ?? "";
  const wide = useWide();
  const sticky = useFitsWindow();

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
  const avatar = <AvatarStage settings={settings} onChange={onSettings} forecast={forecast} />;
  const savedCount = (outfits ?? []).filter((o) => o.saved).length;
  const planned = (plans ?? []).filter((p) => daysBetween(today, p.date) >= 0 && daysBetween(today, p.date) < 7).length;
  const nextTrip = (trips ?? [])
    .map((tr) => ({ tr, d: daysBetween(today, tr.startDate) }))
    .filter((x) => x.d >= 0 && x.d <= 30)
    .sort((a, b) => a.d - b.d)[0];

  const deck = (
    <StyleDeck settings={settings} items={items} wears={wears ?? []} onOpenLook={onOpenLook} forecast={forecast} weatherReady={weatherReady} onSettings={onOpenSettings} onAddClothes={() => onOpen("wardrobe")} onStyleLook={onStyleLook} />
  );

  if (items.length === 0)
    return (
      <div className="space-y-4">
        <Hero onOpen={() => onOpen("wardrobe")} empty greeting={greeting} weather={weather} city={city} onLocation={() => setLocating(true)} avatar={avatar} />
        <div className="card p-6 text-center text-stone-600">
          <p className="font-display text-xl text-stone-800">Welcome to StyleMuse</p>
          <p className="mt-1 text-sm">Add photos of your clothes in My Wardrobe, then come back here for quick looks and ideas.</p>
        </div>
        {deck}
        {locating && <LocationSheet settings={settings} onChange={onSettings} onClose={() => setLocating(false)} />}
      </div>
    );

  return (
    <section className="home-columns flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start xl:grid-cols-[minmax(0,1fr)_440px]">
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
      <div className="order-1 lg:order-none">
        <Hero onOpen={onOpen} empty={false} greeting={greeting} weather={weather} city={city} onLocation={() => setLocating(true)} avatar={avatar} />
      </div>
      <div className="card order-3 p-4 lg:order-none" data-testid="quick-styles">
        <div className="mb-3">
          <h3 className="font-display text-2xl">Select your vibe</h3>
          <p className="text-xs text-stone-500">Drag a card onto your avatar{themeOf(settings) === "winter" ? " or the person under the lamp" : ""} to dress them.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 pb-2 md:grid-cols-4" data-testid="vibe-row">
          {vibeList(settings).map((v) => (
            <VibeTile key={v.id} id={v.id} label={v.label} selected={picked.includes(v.id)} look={lookFor(v.id, characterFor(profile.lens ?? "all") === "man" ? "men" : "women")} onClick={() => setPicked((p) => (p.includes(v.id) ? p.filter((x) => x !== v.id) : [...p, v.id]))} />
          ))}
        </div>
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

      <div className="order-4 lg:order-none">
        <TrendsCard settings={settings} weather={weather} onOpenTrend={onOpenTrend} onProfile={() => onOpen("style")} />
      </div>


      {nextTrip && (
        <div className="order-7 lg:order-none"><Banner
          icon={<SuitcaseIcon className="h-6 w-6" />}
          title={nextTrip.d === 0 ? `${nextTrip.tr.name} starts today` : `${nextTrip.tr.name} is in ${nextTrip.d} day${nextTrip.d === 1 ? "" : "s"}`}
          sub="Plan your outfits and packing"
          label="Trip coming up"
          onClick={() => onOpen("plan")}
        /></div>
      )}

      {sum.idle.length > 0 && (
        <div data-testid="home-idle" className="order-9 space-y-2.5 lg:order-none">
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

      </div>
      {/* under the hero on narrow screens; its own column beside everything from 1024 px */}
      <div ref={sticky.ref} className={`order-2 min-w-0 lg:order-none ${wide && sticky.fits ? "lg:sticky lg:top-4" : ""}`} data-testid="deck-column">
        {deck}
      </div>

      {locating && <LocationSheet settings={settings} onChange={onSettings} onClose={() => setLocating(false)} />}
    </section>
  );
}
