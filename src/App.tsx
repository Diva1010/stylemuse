import type React from "react";
import { useEffect, useRef, useState } from "react";
import { setBgHostOverride } from "./lib/bgmodel";
import { forgetScroll, restoreScroll, saveScroll } from "./lib/scrollmem";
import { loadSettings, saveSettings } from "./db";
import type { Settings } from "./types";
import { CategoryView } from "./components/CategoryView";
import { categoryFor } from "./lib/occasions";
import { HomeView, type Prefill } from "./components/HomeView";
import { PlanView } from "./components/PlanView";
import { InsightsView } from "./components/InsightsView";
import { SavedView } from "./components/SavedView";
import { SettingsView } from "./components/SettingsView";
import { StyleProfileView } from "./components/StyleProfileView";
import { StylistView } from "./components/StylistView";
import { StudioView } from "./components/StudioView";
import { RotationView } from "./components/RotationView";
import { TrendDetail } from "./components/TrendDetail";
import { WardrobeView } from "./components/WardrobeView";
import { ThemeLayer } from "./themes/ThemeLayer";
import { BackIcon, CalendarIcon, HangerIcon, HomeIcon, SparkleIcon, UserIcon } from "./components/icons";

type Tab = "style" | "category" | "home" | "wardrobe" | "stylist" | "saved" | "studio" | "rotation" | "plan" | "gaps" | "settings" | "trend";
const TABS: { id: Tab; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "wardrobe", label: "My Wardrobe" },
  { id: "stylist", label: "AI Stylist" },
  { id: "plan", label: "Plan" },
  { id: "saved", label: "Saved Looks" },
  { id: "gaps", label: "Insights" },
  { id: "settings", label: "Settings" },
];
// Phone bottom bar: five tabs. Insights is reached from Home or Plan; Saved Looks from the bookmark in the Stylist (and Home).
const BOTTOM: { id: Tab; short: string; full: string; icon: (p: { className?: string; filled?: boolean }) => React.JSX.Element }[] = [
  { id: "home", short: "Home", full: "Home", icon: HomeIcon },
  { id: "wardrobe", short: "Wardrobe", full: "My Wardrobe", icon: HangerIcon },
  { id: "stylist", short: "Stylist", full: "AI Stylist", icon: SparkleIcon },
  { id: "plan", short: "Plan", full: "Plan", icon: CalendarIcon },
  { id: "settings", short: "Profile", full: "Settings", icon: UserIcon },
];
const SUB: Partial<Record<Tab, string>> = { gaps: "Insights", studio: "Mix & Match", rotation: "Rotation builder", style: "My Style Profile", saved: "Saved Looks", trend: "Trending" };

export default function App() {
  const [tab, setTabState] = useState<Tab>("home");
  const tabRef = useRef<Tab>("home");
  /** Every move between pages remembers where the page we leave was scrolled, so Back lands on the same spot. */
  const setTab = (next: Tab) => {
    if (next !== tabRef.current) saveScroll(`tab:${tabRef.current}`);
    tabRef.current = next;
    if (next !== "saved") setStartLook(null);
    setTabState(next);
  };
  /** A tap on the bottom bar or header is a fresh start: that page opens at the top. */
  const goTab = (next: Tab) => {
    forgetScroll(`tab:${next}`);
    setTab(next);
  };
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [catId, setCatId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [studioId, setStudioId] = useState<string | null>(null);
  const [trendId, setTrendId] = useState<string | null>(null);
  const [startLook, setStartLook] = useState<string | null>(null); // a look opened straight from a Home card
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [savedFrom, setSavedFrom] = useState<Tab>("stylist"); // where the back arrow on Saved Looks returns to

  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => setBgHostOverride(settings.bgHost), [settings.bgHost]);

  // Arriving on a page: where we left it if we are going back, else the top.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    return restoreScroll(`tab:${tab}`);
  }, [tab]);

  const sub = tab === "category" ? categoryFor(catId ?? "", settings)?.label : SUB[tab];
  return (
    <div className="safe-bottom app-shell relative z-[1] mx-auto max-w-6xl px-4 pt-5 md:pb-16">
      <ThemeLayer settings={settings} />
      <h1 className="sr-only md:hidden">StyleMuse</h1>
      <header className="mb-6 hidden flex-wrap items-end justify-between gap-3 border-b border-stone-200 pb-3 md:flex">
        <div>
          <h1 className="font-display text-3xl tracking-tight">StyleMuse</h1>
          <p className="text-sm text-stone-500">Look stylish with what you already own.</p>
        </div>
        <nav className="flex gap-1" aria-label="Main">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => goTab(t.id)}
              className={`rounded-full px-4 py-1.5 text-sm transition ${tab === t.id ? "bg-brand text-white shadow-sm" : "text-stone-600 hover:bg-white/70"}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      {sub && (
        <div className={`mb-4 flex items-center gap-2 ${tab === "saved" || tab === "studio" || tab === "rotation" || tab === "trend" ? "" : "md:hidden"}`}>
          <button onClick={() => setTab(tab === "saved" ? savedFrom : tab === "studio" || tab === "rotation" ? "stylist" : "home")} aria-label={tab === "saved" || tab === "studio" || tab === "rotation" ? "Back" : "Back to Home"} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-stone-700 shadow-sm">
            <BackIcon />
          </button>
          <h2 className="font-display text-2xl">{sub}</h2>
        </div>
      )}
      {tab === "home" && (
        <HomeView
          settings={settings}
          onQuickStyle={(p) => {
            setPinnedId(null);
            setPrefill(p);
            setTab("stylist");
          }}
          onStyleItem={(id) => {
            setStudioId(id);
            setTab("studio");
          }}
          onOpenRotation={() => setTab("rotation")}
          onOpenTrend={(id) => {
            setTrendId(id);
            setTab("trend");
          }}
          onOpenSaved={() => {
            setSavedFrom("home");
            setStartLook(null);
            setTab("saved");
          }}
          onOpenLook={(id) => {
            setSavedFrom("home");
            setStartLook(id);
            setTab("saved");
          }}
          onOpen={(x) => setTab(x)}
          onSettings={setSettings}
          onOpenSettings={() => setTab("settings")}
          onStyleLook={(id, p) => {
            setPinnedId(id);
            setPrefill(p);
            setTab("stylist");
          }}
          focusId={catId}
          onFocused={() => setCatId(null)}
          onOpenCategory={(id) => {
            setCatId(id);
            setTab("category");
          }}
        />
      )}
      {tab === "wardrobe" && (
        <WardrobeView
          settings={settings}
          onSettings={setSettings}
          photosOpen={photosOpen}
          onPhotosClosed={() => setPhotosOpen(false)}
          onStyle={(id) => {
            setPinnedId(id);
            setTab("stylist");
          }}
          onMix={(id) => {
            setStudioId(id);
            setTab("studio");
          }}
        />
      )}
      {tab === "rotation" && <RotationView settings={settings} />}
      {tab === "studio" && <StudioView settings={settings} itemId={studioId} onPick={setStudioId} />}
      {tab === "stylist" && <StylistView settings={settings} onSettings={setSettings} onOpenStyle={() => setTab("style")} onOpenStudio={() => { setStudioId(null); setTab("studio"); }} onOpenRotation={() => setTab("rotation")} onOpenSaved={() => {
          setSavedFrom("stylist");
          setTab("saved");
        }} pinnedId={pinnedId} clearPinned={() => setPinnedId(null)} prefill={prefill} clearPrefill={() => setPrefill(null)} onPlanned={() => setTab("plan")} />}
      {tab === "category" && catId && <CategoryView catId={catId} settings={settings} onAddClothes={() => setTab("wardrobe")} onSettings={() => setTab("settings")} onBack={() => setTab("home")} />}
      {tab === "saved" && <SavedView key={startLook ?? "list"} settings={settings} startId={startLook} onExit={() => setTab("home")} />}
      {tab === "plan" && (
        <PlanView
          settings={settings}
          onSettings={setSettings}
          onOpenSettings={() => setTab("settings")}
          onOpenInsights={() => setTab("gaps")}
          onCreateLook={(date, occasion) => {
            setPinnedId(null);
            setPrefill({ request: "", occasion, presets: [], planDate: date });
            setTab("stylist");
          }}
        />
      )}
      {tab === "trend" && trendId && <TrendDetail trendId={trendId} settings={settings} onStyle={(p) => { setPinnedId(null); setPrefill(p); setTab("stylist"); }} />}
      {tab === "style" && <StyleProfileView settings={settings} onChange={setSettings} />}
      {tab === "gaps" && (
        <InsightsView
          settings={settings}
          onStyleItem={(id) => {
            setStudioId(id);
            setTab("studio");
          }}
          onOpen={(x) => setTab(x)}
        />
      )}
      {tab === "settings" && <SettingsView
          settings={settings}
          onChange={setSettings}
          onOpen={(x) => {
            if (x === "photos") setPhotosOpen(true);
            setTab(x === "photos" ? "wardrobe" : x);
          }}
        />}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/70 bg-white/90 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-8px_24px_-14px_rgba(106,74,140,0.35)] backdrop-blur md:hidden" aria-label="Main (phone)">
        <ul className="mx-auto flex max-w-md items-stretch justify-between">
          {BOTTOM.map((b) => {
            const on = tab === b.id || ((tab === "saved" || tab === "studio" || tab === "rotation") && b.id === "stylist") || (tab !== "settings" && tab !== "saved" && tab !== "studio" && tab !== "rotation" && b.id === "home" && !!sub);
            const Icon = b.icon;
            return (
              <li key={b.id} className="flex-1">
                <button onClick={() => goTab(b.id)} aria-label={b.full} aria-current={tab === b.id ? "page" : undefined} className={`flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] ${on ? "text-brand" : "text-stone-400"}`}>
                  <Icon className="h-6 w-6" />
                  <span className={on ? "font-semibold" : ""}>{b.short}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
