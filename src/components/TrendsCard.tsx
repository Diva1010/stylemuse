import { useMemo, useState } from "react";
import { CURATED_AS_OF } from "../data/trends";
import { climateNow, curatedIsStale, trendsForClimate } from "../lib/curatedtrends";
import { LENSES, type Settings } from "../types";
import { fetchTrends, type TrendReport } from "../lib/trends";
import { liveTrends, loadLive } from "../lib/trendsource";

const liveTrendsAvailable = (r: TrendReport) => liveTrends(r).length >= 2;
import { normaliseProfile } from "../lib/profile";
import { searchConfig } from "../lib/grounded";
import { Btn } from "./ui";
import { ChevronRight } from "./icons";
import { TrendCover } from "./PhotoTile";
import { activeTrends, liveWanted, setLiveWanted, LIVE_KEY } from "../lib/trendsource";

export function TrendsCard({ settings, weather, onOpenTrend, onProfile }: { settings: Settings; weather: string; onOpenTrend: (id: string) => void; onProfile: () => void }) {
  const [rep, setRep] = useState<TrendReport | null>(loadLive);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [live, setLive] = useState(() => !!loadLive()); // a saved live check stays visible
  const profile = normaliseProfile(settings.profile);
  const lens = profile.lens ?? "all";
  const clim = useMemo(() => climateNow(weather), [weather]);
  const [wantLive, setWantLive] = useState(liveWanted);
  const place = settings.city.trim().split(",")[0]?.trim();
  const active = useMemo(() => activeTrends(rep, settings.city.trim(), wantLive, Date.now(), lens), [rep, settings.city, wantLive, lens]);
  const rows = useMemo(() => trendsForClimate(clim.band, lens, active.trends), [clim.band, lens, active]);
  const asOf = new Date(`${CURATED_AS_OF}T00:00:00`).toLocaleString("en-US", { month: "long", year: "numeric" });

  async function run() {
    setErr("");
    setBusy(true);
    try {
      const r = await fetchTrends(
        searchConfig(settings),
        { monthYear: new Date().toLocaleString("en-US", { month: "long", year: "numeric" }), place: settings.city.trim(), aesthetics: profile.aesthetics, lens },
      );
      setRep(r);
      try {
        localStorage.setItem(LIVE_KEY, JSON.stringify(r));
        setLiveWanted(true);
        setWantLive(true);
      } catch {
        /* not remembered */
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid="trends">
      <div className="mb-2">
        <h3 className="font-display text-2xl">Trending now</h3>
        <p className="text-xs text-stone-500" data-testid="trends-asof">
          {active.live
            ? `Live from Google Search · ${place || "your area"} · checked ${new Date(active.checked ?? 0).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
            : clim.fromWeather
              ? `Trending around ${place || "you"} · Today · ${clim.high}°F`
              : `Trending this season · ${asOf}`}
        </p>
        <p className="text-xs text-stone-400" data-testid="trends-lens">
          {lens === "all" ? (
            <>
              Women's and men's trends together.{" "}
              <button type="button" onClick={onProfile} className="underline" data-testid="trends-lens-set">
                Choose yours in your profile
              </button>
            </>
          ) : (
            <>
              {LENSES.find((l) => l.id === lens)?.label}.{" "}
              <button type="button" onClick={onProfile} className="underline" data-testid="trends-lens-set">
                Change
              </button>
            </>
          )}
        </p>
        {!active.live && !clim.fromWeather && <p className="text-xs text-stone-400">Set your location to match trends to your weather.</p>}
      </div>
      {!active.live && curatedIsStale() && (
        <p className="mb-1 text-xs text-amber-800" data-testid="trends-stale">
          This list is a few months old and may be out of date.
        </p>
      )}
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2" data-testid="trend-carousel">
        {rows.map((t, i) => (
          <article key={t.id} className="relative h-56 w-36 shrink-0 snap-start overflow-hidden rounded-3xl shadow-sm ring-1 ring-white/70" data-testid="curated-trend">
            <button type="button" aria-label={`About ${t.name}`} onClick={() => onOpenTrend(t.id)} className="absolute inset-0 block h-full w-full text-left">
              <TrendCover trend={t} index={i} settings={settings} className="absolute inset-0" />
              <span className="absolute right-2 top-2 rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-medium text-brand-dark" data-testid="trend-tag">
                {t.tag}
              </span>
              <span className="absolute inset-x-2 bottom-2 flex items-center gap-1.5">
                <span className="min-w-0 grow rounded-2xl bg-white/90 px-2.5 py-1.5 font-display text-[0.9rem] leading-tight text-stone-900 shadow-sm">{t.name}</span>
                <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/90 text-brand shadow-sm">
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </span>
            </button>
          </article>
        ))}
      </div>

      {settings.shopKey?.trim() && (
        <p className="text-[10px] text-stone-400" data-testid="shop-credit">
          Product photos from Google Shopping. Open a trend to see each piece.
        </p>
      )}
      {rep && liveTrendsAvailable(rep) && (
        <p className="text-xs text-stone-500">
          <button type="button" data-testid="trend-source-toggle" className="underline" onClick={() => { setLiveWanted(!wantLive); setWantLive(!wantLive); }}>
            {active.live ? "Use the curated list instead" : "Use live trends again"}
          </button>
        </p>
      )}
      <div className="mt-1">
        <button type="button" aria-expanded={live} onClick={() => setLive((v) => !v)} className="text-sm text-stone-600 underline">
          {live ? "Hide live trend check" : rep ? "Live trend check" : "Check live trends (optional)"}
        </button>
      </div>
      {live && (
      <div className="card mt-2 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Btn variant="ghost" onClick={run} disabled={busy || !settings.apiKey} title={settings.apiKey ? "" : "Add your Gemini key in Settings"}>
          {busy ? "Searching…" : rep ? "Refresh" : "Check live trends"}
        </Btn>
        <span className="text-xs text-stone-400">Optional. Uses Google Search, which needs a Gemini key with billing enabled.{rep ? ` Last checked ${new Date(rep.createdAt).toLocaleDateString()}.` : ""}</span>
      </div>
      {err && <p className="mt-2 text-sm text-red-700" data-testid="trends-error">{err}</p>}
      {rep && (
        <div className="mt-3 space-y-3">
          {rep.trends.map((t, i) => (
            <article key={i} className="rounded-xl bg-stone-50 p-3" data-testid="trend">
              <p className="font-medium">{t.name}</p>
              <p className="text-sm text-stone-700">{t.what}</p>
              {t.howToWear && <p className="mt-1 text-sm text-stone-600">Wear it: {t.howToWear}</p>}
              {t.lookFor && <p className="text-xs text-stone-500">Look for: {t.lookFor}</p>}
            </article>
          ))}
          {rep.sources.length > 0 ? (
            <div className="text-xs text-stone-500" data-testid="trend-sources">
              Sources the search used:
              <ul className="mt-1 list-disc pl-5">
                {rep.sources.map((s) => (
                  <li key={s.url}>
                    <a className="underline" href={s.url} target="_blank" rel="noreferrer">
                      {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-amber-800" data-testid="trend-nosources">No sources came back with this answer, so treat it as the model's general view, not researched.</p>
          )}
          <p className="text-xs text-stone-400">Summarised by Gemini from Google Search. It can be wrong; check the sources. Trends are general, not tailored to your wardrobe.</p>
        </div>
      )}
      </div>
      )}
    </div>
  );
}
