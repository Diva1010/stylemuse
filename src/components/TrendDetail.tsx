import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { CURATED_AS_OF, CURATED_TRENDS, GARMENT_EMOJI } from "../data/trends";
import { findTrend, liveWanted } from "../lib/trendsource";
import { lookStatus } from "../lib/curatedtrends";
import { audienceWord, pieceQuery } from "../lib/products";
import { normaliseProfile } from "../lib/profile";
import { shopSearchUrl } from "../lib/elevate";
import type { Settings } from "../types";
import type { Prefill } from "./HomeView";
import { ProductTile, TrendCover } from "./PhotoTile";
import { ItemEditor } from "./ItemEditor";
import { SparkleIcon } from "./icons";
import { Thumb } from "./ui";

/** One trend: the look, how much of it you own, what to add, and a way to style it from your own wardrobe. */
export function TrendDetail({ trendId, settings, onStyle }: { trendId: string; settings: Settings; onStyle: (p: Prefill) => void }) {
  const trend = findTrend(trendId);
  const items = useLiveQuery(() => db.items.toArray(), []);
  const [editId, setEditId] = useState<string | null>(null);
  const status = useMemo(() => (trend && items ? lookStatus(items, trend) : null), [trend, items]);
  if (!trend) return <p className="text-sm text-stone-500">That trend is no longer in the list.</p>;
  const editing = items?.find((i) => i.id === editId);
  const asOf = new Date(`${CURATED_AS_OF}T00:00:00`).toLocaleString("en-US", { month: "long", year: "numeric" });
  const idx = Math.max(0, trendId.startsWith("live-") ? Number(trendId.slice(5)) || 0 : CURATED_TRENDS.findIndex((t) => t.id === trendId));
  const live = trendId.startsWith("live-");
  const word = audienceWord(trend.audience, normaliseProfile(settings.profile).lens ?? "all");

  function style() {
    if (!trend) return;
    const own = status?.rows.map((r) => r.owned ?? r.close).filter((i): i is NonNullable<typeof i> => !!i).map((i) => i.name) ?? [];
    const parts = trend.look.map((p) => p.label.toLowerCase()).join(", ");
    onStyle({
      request: `Style me in the "${trend.name}" trend: ${trend.howToWear} The look is ${parts}.${own.length ? ` Start from pieces I own, like ${own.slice(0, 3).join(", ")}.` : ""}`,
      occasion: "",
      presets: [],
    });
  }

  return (
    <article className="mx-auto w-full min-w-0 max-w-xl space-y-4" data-testid="trend-page">
      <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-white/70">
        <div className="relative">
          <TrendCover trend={trend} index={idx} settings={settings} size="hero" className="relative h-72 w-full" />
          <span className="absolute left-3 top-3 rounded-full bg-white/85 px-2.5 py-0.5 text-xs font-medium text-brand-dark">{trend.tag}</span>
        </div>
        <div className="px-4 py-3">
          <h2 className="font-display text-2xl leading-tight">{trend.name}</h2>
          <p className="text-sm text-stone-600">{trend.howToWear}</p>
        </div>
      </div>

      <section className="card p-4" data-testid="trend-owned">
        {!status ? (
          <p className="text-sm text-stone-500">Loading…</p>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-display text-xl" data-testid="trend-count">
                {status.have} of {status.total} pieces in your wardrobe
              </p>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-stone-100" role="progressbar" aria-label="Pieces you own" aria-valuemin={0} aria-valuemax={status.total} aria-valuenow={status.have}>
              <div className="h-full rounded-full bg-gradient-to-r from-brand to-lavender transition-all" style={{ width: `${(status.have / status.total) * 100}%` }} data-testid="trend-progress" />
            </div>
            <button type="button" onClick={style} data-testid="trend-style" className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-brand py-3 text-base font-medium text-white shadow-lg shadow-brand/30 transition hover:bg-brand-dark">
              Style this with my wardrobe <SparkleIcon className="h-4 w-4" />
            </button>
          </>
        )}
      </section>

      {status && (
        <section data-testid="trend-pieces">
          <h3 className="mb-2 font-display text-xl">Build the look</h3>
          <ul className="grid grid-cols-3 gap-2.5">
            {status.rows.map(({ piece, owned: exact, close }) => {
              const owned = exact ?? close;
              return (
              <li key={piece.id} data-testid={exact ? "piece-owned" : close ? "piece-close" : "piece-missing"}>
                {owned ? (
                  <button type="button" aria-label={`Open ${owned.name}`} onClick={() => setEditId(owned.id)} className="block w-full text-left">
                    <div className="relative">
                      <Thumb blob={owned.thumb} alt={owned.name} className="aspect-[3/4] w-full rounded-2xl" />
                      <span className={`absolute left-1.5 top-1.5 rounded-full bg-white/95 px-1.5 py-0.5 text-[10px] font-medium shadow-sm ${exact ? "text-emerald-800" : "text-amber-800"}`}>{exact ? "✓ You own" : "Similar"}</span>
                    </div>
                    <span className="mt-1 line-clamp-2 block text-xs text-stone-700">{piece.label}</span>
                  </button>
                ) : (
                  <div>
                    <div className="relative">
                      <ProductTile query={pieceQuery(piece.label, piece.photo, word)} garment={piece.garment} settings={settings} emoji={GARMENT_EMOJI[piece.garment]} className="aspect-[3/4] w-full rounded-2xl" />
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-medium text-brand-dark">Add</span>
                    </div>
                    <span className="mt-1 line-clamp-2 block text-xs text-stone-700">{piece.label}</span>
                  </div>
                )}
              </li>
              );
            })}
          </ul>
        </section>
      )}

      {status && status.worthAdding.length > 0 && (
        <section className="card p-4" data-testid="trend-add">
          <h3 className="font-display text-xl">Worth adding</h3>
          <ul className="mt-2 space-y-2">
            {status.worthAdding.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <ProductTile query={pieceQuery(p.label, p.photo, word)} garment={p.garment} settings={settings} emoji={GARMENT_EMOJI[p.garment]} className="h-12 w-12 shrink-0 rounded-2xl [&_span]:text-2xl" />
                <span className="grow text-sm">{p.label}</span>
                <a className="shrink-0 rounded-full border border-lavender px-3 py-1 text-xs text-brand-dark" href={shopSearchUrl(p.label)} target="_blank" rel="noreferrer" aria-label={`Find ${p.label}`}>
                  Explore
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="px-1 text-[11px] text-stone-400" data-testid="trend-sources">
        <summary className="cursor-pointer">Sources · updated {asOf}</summary>
        <p className="mt-1">
          {trend.sources.map((src, i) => (
            <span key={src.url}>
              {i > 0 && ", "}
              <a className="underline" href={src.url} target="_blank" rel="noreferrer">
                {src.title}
              </a>
            </span>
          ))}
        </p>
        {live && <p className="mt-1">Trends found by Gemini with Google Search; check the sources.</p>}
        {settings.shopKey?.trim() && <p className="mt-1" data-testid="shop-credit">Product photos are examples from Google Shopping, shown for the look, not a recommendation of a shop.</p>}
      </details>

      {editing && (
        <ItemEditor
          key={editing.id}
          item={editing}
          bgModel={settings.bgModel}
          ai={{ apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs }}
          onClose={() => setEditId(null)}
        />
      )}
    </article>
  );
}
