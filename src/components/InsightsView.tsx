import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { computeInsights } from "../lib/insights";
import { aestheticShares, periodDays, periodStats, swatchColour, wearsInWindow, type Period } from "../lib/insightsview";
import { colourShares, paletteNote, previousWears, untriedPair, windowWears, wornShare } from "../lib/insightscards";
import { costPerWear, money, valueSummary } from "../lib/cost";
import { coverageFacts, loadGapReport, shopSearchUrl, wardrobeCoverage } from "../lib/gaps";
import { homeSummary } from "../lib/home";
import { localDate, wearStats } from "../lib/wear";
import type { Settings, WardrobeItem } from "../types";
import { GapsView } from "./GapsView";
import { cap, Empty, InsightCard, Note, pct } from "./insights/Card";
import { Palette, UtilisationRing, VibeDonut } from "./insights/Charts";
import { WeatherCard } from "./insights/WeatherCard";
import { Btn, Modal, Thumb } from "./ui";

const PILL = "rounded-full border-[1px] border-stone-200 px-3.5 py-1.5 text-sm text-stone-700 shadow-sm";
const ACTION = "mt-auto block w-full whitespace-nowrap rounded-lg bg-[#5c2347] px-2 py-2 text-center text-xs font-semibold text-white";
const PODIUM = [1, 0, 2, 3]; // second, first, third, fourth
const PERIODS: Period[] = ["month", 7, 30, 90];

type SheetKey = "pieces" | "outfits" | "category" | "utilisation" | "colours" | "gaps" | null;

export interface InsightsViewProps {
  settings: Settings;
  onStyleItem?: (id: string) => void;
  onTryPair?: (top: WardrobeItem, bottom: WardrobeItem) => void;
  onOpen?: (tab: "saved" | "wardrobe" | "settings") => void;
}

export function InsightsView({ settings, onStyleItem, onTryPair, onOpen }: InsightsViewProps) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const outfits = useLiveQuery(() => db.outfits.toArray(), []);
  const [period, setPeriod] = useState<Period>("month");
  const [sheet, setSheet] = useState<SheetKey>(null);
  const [refresh, setRefresh] = useState(0);
  const [report, setReport] = useState(loadGapReport);
  const today = localDate();
  const days = periodDays(period, today);
  const ps = useMemo(() => (items && wears && outfits ? periodStats(items, wears, outfits, today, days) : null), [items, wears, outfits, today, days]);
  const all = useMemo(() => (items && wears && outfits ? computeInsights(items, wears, outfits, today) : null), [items, wears, outfits, today]);
  const sum = useMemo(() => (items && wears && outfits ? homeSummary(items, wears, outfits, today) : null), [items, wears, outfits, today]);
  const value = useMemo(() => (items && wears ? valueSummary(items, wearStats(wears)) : null), [items, wears]);
  const pair = useMemo(() => (items && wears && outfits ? untriedPair(items, wears, outfits) : null), [items, wears, outfits]);
  if (!items || !wears || !outfits || !ps || !all || !sum || !value) return null;
  const byId = new Map(items.map((i) => [i.id, i]));
  const hasWears = wears.length > 0;
  const ins = ps.ins;
  const close = () => {
    setSheet(null);
    setReport(loadGapReport());
  };
  const style = (id: string) => {
    close();
    onStyleItem?.(id);
  };

  const now = new Date(`${today}T12:00:00`);
  const monthName = now.toLocaleDateString(undefined, { month: "long" });
  const periodLabel = (p: Period) => (p === "month" ? `This Month (${now.toLocaleDateString(undefined, { month: "short" })} ${now.getFullYear()})` : `Last ${p} days`);
  const inPeriod = period === "month" ? "this month" : `in the last ${period} days`;

  // utilisation
  const share = ps.utilisation ?? 0;
  const idleCount = ps.pieces - ps.wornPieces;
  const before = previousWears(wears, today, period);
  const delta = before.length ? Math.round(share * 100) - Math.round(wornShare(items, before) * 100) : null;

  // most worn, with cost per wear over everything ever logged
  const stats = wearStats(wears);
  const top = ins.mostWorn.slice(0, 4);
  const rated = items.map((i) => costPerWear(i.price, stats.get(i.id)?.count ?? 0)).filter((c): c is number => c !== null);
  const avgCpw = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null;

  const vibes = aestheticShares(outfits, 5);
  const shares = colourShares(items, windowWears(wears, today, period));
  const gap = report?.gaps[0];
  const missing = wardrobeCoverage(items).missingCategories[0];
  const missingName = missing === "accessory" ? "accessories" : missing === "bottom" ? "bottoms" : missing === "top" ? "tops" : missing;

  function exportReport() {
    const lines = [
      `StyleMuse insights, ${periodLabel(period)} (made ${today})`,
      "",
      `Wardrobe utilisation: ${pct(share)} (${ps!.wornPieces} of ${ps!.pieces} pieces worn)`,
      `Outfits logged: ${ps!.outfitsWorn}`,
      "",
      "Most worn:",
      ...(top.length ? top.map((m, i) => `  ${i + 1}. ${m.item.name}: ${m.count}x`) : ["  nothing logged"]),
      ...(avgCpw !== null ? [`Average cost per wear (all time): ${money(avgCpw)}`] : []),
      "",
      "Colours worn:",
      ...(shares.length ? shares.map((c) => `  ${c.name}: ${pct(c.share)}`) : ["  no data"]),
      "",
      "Style vibes (saved or liked looks):",
      ...(vibes ? vibes.map((v) => `  ${v.name}: ${pct(v.share)}`) : ["  not enough looks yet"]),
      "",
      `Not worn ${inPeriod}:`,
      ...items!.filter((i) => !wearStats(wearsInWindow(wears!, today, days)).get(i.id)).map((i) => `  ${i.name}`),
    ];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `stylemuse-insights-${today}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const title = (
    <div>
      <h2 className="hidden font-display text-3xl md:block">
        Style Insights <span aria-hidden className="text-gold">✦</span>
      </h2>
      <p className="text-sm text-stone-600">Visual breakdown of your wardrobe habits, color palette, and wear statistics.</p>
    </div>
  );

  if (items.length === 0)
    return (
      <section className="space-y-4 lg:mx-auto lg:max-w-5xl" data-testid="insights-empty">
        {title}
        <div className="card p-4 text-sm text-stone-600">
          <p className="font-display text-lg text-stone-900">Your insights start with your clothes</p>
          <p className="mt-1">Add a few pieces to My Wardrobe and this page will show what you wear, what you don't, and what is missing.</p>
          {onOpen && (
            <div className="mt-3">
              <Btn onClick={() => onOpen("wardrobe")}>Add clothes</Btn>
            </div>
          )}
        </div>
      </section>
    );

  const sheetBody = () => {
    switch (sheet) {
      case "pieces": {
        const cov = wardrobeCoverage(items);
        return (
          <>
            <h3 className="font-display text-2xl">Your pieces</h3>
            <ul className="flex flex-wrap gap-1.5 text-xs" data-testid="piece-counts">
              {Object.entries(cov.byCategory)
                .filter(([, n]) => n > 0)
                .map(([c, n]) => (
                  <li key={c} className="rounded-full bg-lavender/50 px-2.5 py-1">
                    {n} {c}
                  </li>
                ))}
            </ul>
            <div data-testid="coverage">
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-stone-700">
                {coverageFacts(cov).map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-stone-400">Counted directly from your items; no AI involved.</p>
            </div>
            <div className="text-sm text-stone-700" data-testid="home-stats">
              <ul className="space-y-1">
                <li>
                  {items.length} pieces; your pieces were worn {sum.wears30} time{sum.wears30 === 1 ? "" : "s"} in the last 30 days.
                </li>
                {sum.mostWorn.length > 0 && <li>Most worn: {sum.mostWorn.map((m) => `${m.item.name} (${m.count}×)`).join(", ")}.</li>}
                {value.pricedCount > 0 ? (
                  <>
                    <li data-testid="home-spend">
                      {value.pricedCount} of {items.length} pieces have a price: {money(value.totalSpent)} in total
                      {value.neverWornSpend > 0 ? `, of which ${money(value.neverWornSpend)} is on pieces you haven't worn yet` : ""}.
                    </li>
                    {value.best && <li>Best value so far: {value.best.item.name} at {money(value.best.cpw)} per wear.</li>}
                    {value.worst && <li>Priciest per wear: {value.worst.item.name} at {money(value.worst.cpw)} per wear.</li>}
                  </>
                ) : (
                  <li className="text-stone-500">Add prices to your pieces (tap an item) to see cost per wear.</li>
                )}
              </ul>
            </div>
          </>
        );
      }
      case "outfits":
        return (
          <div className="space-y-3 text-sm text-stone-700" data-testid="habits">
            <h3 className="font-display text-2xl">Your habits <span className="text-sm font-normal text-stone-400">(all time)</span></h3>
            {!hasWears ? (
              <p>Nothing to analyse yet. Tap "I wore this" on a look, or "Wore it today" on a piece, and your habits will show up here.</p>
            ) : (
              <>
                <ul className="space-y-1" data-testid="habit-summary">
                  <li>
                    You logged outfits on {all.wearDays} day{all.wearDays === 1 ? "" : "s"}. {all.worn30} of your {items.length} pieces were worn in the last 30 days ({pct(all.worn30 / items.length)}), {all.worn90} in the last 90.
                  </li>
                  <li data-testid="never-worn">
                    {all.neverWorn.length === 0 ? "Every piece has been worn at least once." : `${all.neverWorn.length} piece${all.neverWorn.length === 1 ? " has" : "s have"} never been worn: ${all.neverWorn.slice(0, 6).map((i) => i.name).join(", ")}${all.neverWorn.length > 6 ? "…" : ""}.`}
                  </li>
                  {all.repeatRate !== null && (
                    <li data-testid="repeat-rate">
                      {all.lookCount} full looks logged; {pct(all.repeatRate)} of them repeated an earlier combination of top, bottom or dress.
                    </li>
                  )}
                  {all.aesthetics.length > 0 && <li data-testid="aesthetics">Looks you saved or liked lean {all.aesthetics.map(([a, n]) => `${a} (${n})`).join(", ")}.</li>}
                </ul>
                {all.mostWorn.length > 0 && (
                  <div data-testid="most-worn">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Most worn</p>
                    <div className="flex flex-wrap gap-2">
                      {all.mostWorn.map((m) => (
                        <div key={m.item.id} className="w-20 text-center">
                          <Thumb blob={m.item.thumb} alt={m.item.name} className="aspect-square w-full rounded" />
                          <p className="truncate text-xs">{m.item.name}</p>
                          <p className="text-[11px] text-stone-500">{m.count}×</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {all.combos.length > 0 && (
                  <div data-testid="combos">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Combinations you keep coming back to</p>
                    <ul className="space-y-1">
                      {all.combos.map((c) => (
                        <li key={c.ids.join("|")} data-testid="combo">
                          {c.ids.map((id) => byId.get(id)?.name ?? "removed piece").join(" + ")}: {c.count}× (last {c.last})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        );
      case "category":
        return (
          <div data-testid="by-category" className="space-y-2">
            <h3 className="font-display text-2xl">Where the wears go <span className="text-sm font-normal text-stone-400">({inPeriod})</span></h3>
            {ins.byCategory.length === 0 && <p className="text-sm text-stone-500">No wears in this period yet.</p>}
            <ul className="space-y-1 text-sm">
              {ins.byCategory.map((c) => (
                <li key={c.category} className="flex items-center gap-2">
                  <span className="w-20 shrink-0">{c.category}</span>
                  <span className="h-2 grow rounded bg-stone-100">
                    <span className="block h-2 rounded bg-brand" style={{ width: pct(c.share) }} />
                  </span>
                  <span className="w-10 text-right text-xs text-stone-500">{pct(c.share)}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      case "colours":
        return (
          <div data-testid="colours" className="space-y-2">
            <h3 className="font-display text-2xl">Colours you actually wear <span className="text-sm font-normal text-stone-400">({inPeriod})</span></h3>
            <ul className="space-y-1 text-sm">
              {ins.colours.map(([c, n]) => (
                <li key={c} className="flex items-center gap-2">
                  <span className="h-5 w-5 rounded-full border border-stone-200" style={{ background: swatchColour(c) }} />
                  {cap(c)} <span className="text-stone-400">· {n} wear{n === 1 ? "" : "s"}</span>
                </li>
              ))}
              {ins.colours.length === 0 && <li className="text-stone-500">No colour data yet.</li>}
            </ul>
          </div>
        );
      case "utilisation": {
        const worn = wearStats(wearsInWindow(wears, today, days));
        const idle = items.filter((i) => !worn.get(i.id)?.count);
        return (
          <div className="space-y-3">
            <h3 className="font-display text-2xl">Wardrobe utilisation</h3>
            <p className="text-sm text-stone-700">
              You wore {ps.wornPieces} of your {ps.pieces} pieces {inPeriod}.
            </p>
            {idle.length > 0 ? (
              <>
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Not worn {inPeriod}</p>
                <ul className="space-y-1.5" data-testid="idle-list">
                  {idle.slice(0, 8).map((i: WardrobeItem) => (
                    <li key={i.id} className="flex items-center gap-2">
                      <Thumb blob={i.thumb} alt={i.name} className="h-11 w-11 rounded-lg" />
                      <span className="grow text-sm">{i.name}</span>
                      {onStyleItem && (
                        <Btn variant="ghost" onClick={() => style(i.id)}>
                          Mix &amp; match
                        </Btn>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-stone-500">Every piece was worn in this period.</p>
            )}
          </div>
        );
      }
      case "gaps":
        return <GapsView settings={settings} />;
      default:
        return null;
    }
  };

  return (
    <section className="space-y-4 lg:mx-auto lg:max-w-5xl" data-testid="insights">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {title}
        <div className="flex flex-wrap gap-2">
          <select aria-label="Time period" value={period} onChange={(e) => setPeriod(e.target.value === "month" ? "month" : (Number(e.target.value) as Period))} className={PILL} style={{ background: "#fff" }}>
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {periodLabel(p)}
              </option>
            ))}
          </select>
          <button type="button" onClick={exportReport} className={PILL} style={{ background: "#fff" }} data-testid="export-report">
            <span aria-hidden>⤓</span> Export Report
          </button>
          <button
            type="button"
            onClick={() => {
              setRefresh((n) => n + 1);
              setReport(loadGapReport());
            }}
            className={PILL}
            style={{ background: "#fff" }}
            title="Fetch the weather again. Your wardrobe numbers update by themselves."
          >
            <span aria-hidden>↻</span> Refresh
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        <InsightCard
          testid="card-utilisation"
          title="Wardrobe Utilization"
          sub={`${pct(share)} of your closet worn ${inPeriod} • ${ps.wornPieces} / ${ps.pieces} items`}
          footer={
            <Note icon="💡" onClick={() => setSheet("utilisation")}>
              {idleCount === 0 ? "Every piece was worn. See details" : `${idleCount} item${idleCount === 1 ? "" : "s"} not worn ${inPeriod} • Tap to style`}
            </Note>
          }
        >
          <button type="button" onClick={() => setSheet("utilisation")} aria-label="Wardrobe utilisation: show details" data-testid="glance-utilisation" className="flex items-center justify-center gap-4 text-left">
            <UtilisationRing value={share} />
            <span className="min-w-0 max-w-[9rem] grow">
              {delta !== null && (
                <span className="mb-3 inline-block rounded-lg border-[1px] border-stone-200 px-2 py-1 text-[11px] text-stone-500" data-testid="delta" style={{ background: "#fff" }}>
                  <span className={`block text-sm font-semibold ${delta >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                    {delta > 0 ? "+" : ""}
                    {delta}%
                  </span>
                  vs {period === "month" ? "last month" : `previous ${period} days`}
                </span>
              )}
              <span className="block h-2 overflow-hidden rounded-full bg-stone-200">
                <span className="block h-2 rounded-full bg-gradient-to-r from-[#5c2347] to-[#d3a27c]" style={{ width: pct(share) }} />
              </span>
              <span className="mt-1 block text-[11px] text-stone-500">{idleCount} unworn item{idleCount === 1 ? "" : "s"} remaining</span>
            </span>
          </button>
        </InsightCard>

        <InsightCard
          testid="card-mostworn"
          title="Most Worn Pieces"
          sub={`Your highest rotation garments ${period === "month" ? `in ${monthName}` : inPeriod}`}
          footer={
            <Note icon="💰" onClick={() => setSheet("pieces")}>
              {avgCpw !== null ? `Average cost per wear: ${money(avgCpw)}` : "Add prices to your pieces to see cost per wear"}
            </Note>
          }
        >
          {top.length ? (
            <div className="flex items-start justify-center gap-2" data-testid="most-worn-row">
              {PODIUM.filter((r) => top[r]).map((r) => {
                const { item, count } = top[r];
                const cpw = costPerWear(item.price, stats.get(item.id)?.count ?? 0);
                return (
                  <button key={item.id} type="button" onClick={() => onStyleItem?.(item.id)} aria-label={`${item.name}, worn ${count} times. Style it`} className={`min-w-0 max-w-[6rem] flex-1 text-center ${r === 0 ? "" : "mt-4"}`}>
                    <span className="relative block rounded-xl bg-gradient-to-b from-white to-stone-100 p-1">
                      <Thumb blob={item.thumb} alt={item.name} className="aspect-[4/5] w-full" />
                      <span className="absolute left-1 top-0.5 text-[11px] text-stone-500">#{r + 1}</span>
                      {r === 0 && (
                        <span aria-hidden className="absolute -right-2 -top-3 text-xl">
                          🏅
                        </span>
                      )}
                    </span>
                    <span className="mt-1 line-clamp-2 text-[11px] font-semibold leading-tight">{item.name}</span>
                    <span className="block text-[10px] text-stone-500">worn {count}×</span>
                    {cpw !== null && <span className="block text-[10px] text-stone-500">{money(cpw)} per wear</span>}
                  </button>
                );
              })}
            </div>
          ) : (
            <Empty>{hasWears ? `Nothing worn ${inPeriod}. Try a longer period.` : 'Tap "I wore this" on a look and your favourites appear here.'}</Empty>
          )}
        </InsightCard>

        <InsightCard
          testid="card-vibes"
          title="Your Style Vibes"
          sub="Aesthetics across the looks you saved or liked"
          footer={
            vibes ? (
              <Note icon="✨" onClick={onOpen ? () => onOpen("saved") : undefined}>
                Dominant vibe: <strong>{cap(vibes[0].name)}</strong>
              </Note>
            ) : undefined
          }
        >
          {vibes ? (
            <div data-testid="personality">
              <VibeDonut parts={vibes} />
            </div>
          ) : (
            <div data-testid="personality-empty">
              <Empty>Save or like a few looks (three or more) and your style vibes show up here.</Empty>
            </div>
          )}
        </InsightCard>

        <InsightCard
          testid="card-colours"
          title="Color Palette Analysis"
          sub={`Most worn hues ${inPeriod}`}
          footer={
            shares.length ? (
              <Note icon="💡" onClick={() => setSheet("colours")}>
                {paletteNote(shares)}
              </Note>
            ) : undefined
          }
        >
          {shares.length ? <Palette shares={shares} /> : <Empty>No colours to show yet. Log what you wear and they appear here.</Empty>}
        </InsightCard>

        <WeatherCard settings={settings} items={items} wears={wears} refresh={refresh} onOpenSettings={onOpen ? () => onOpen("settings") : undefined} />

        <InsightCard testid="card-gaps" title="Closet Gaps & Recommendations" sub="Additions and combinations to try">
          <div className="grid h-full grid-cols-2 gap-2">
            <div className="flex min-w-0 flex-col rounded-xl border-[1px] border-stone-200 p-2 text-center" data-testid="gap-missing">
              <p className="text-left text-xs font-semibold">Missing piece</p>
              <div className="flex grow flex-col items-center justify-center gap-1 py-2">
                <span aria-hidden className="text-4xl">
                  {gap || missing ? "🧥" : "🔍"}
                </span>
                <span className="line-clamp-2 text-[11px]">{gap ? gap.name : missing ? `You have no ${missingName} yet` : report ? "No real gaps found" : "See what would widen your options"}</span>
                {gap && gap.pairsWith.length > 0 && <span className="text-[10px] text-stone-500">Works with {gap.pairsWith.length} of your pieces</span>}
              </div>
              {(gap || missing) && (
                <a className={ACTION} href={shopSearchUrl(gap ? gap.query : missingName!)} target="_blank" rel="noreferrer">
                  + Find item
                </a>
              )}
              <button type="button" onClick={() => setSheet("gaps")} className={gap || missing ? "mt-1 text-[11px] text-brand-dark underline" : ACTION}>
                {report ? "Full analysis" : "Find my gaps"}
              </button>
            </div>
            <div className="flex min-w-0 flex-col rounded-xl border-[1px] border-stone-200 p-2 text-center" data-testid="gap-pair">
              <p className="text-left text-xs font-semibold">Untried combo</p>
              {pair ? (
                <>
                  <div className="flex grow flex-col items-center justify-center gap-1 py-2">
                    <div className="flex w-full items-center justify-center gap-1">
                      <Thumb blob={pair.top.thumb} alt={pair.top.name} className="aspect-square w-[42%]" />
                      <span aria-hidden>+</span>
                      <Thumb blob={pair.bottom.thumb} alt={pair.bottom.name} className="aspect-square w-[42%]" />
                    </div>
                    <span className="line-clamp-2 text-[10px]">
                      {pair.top.name} + {pair.bottom.name}
                    </span>
                    <span className="text-[10px] text-stone-500">Never paired yet{pair.coloursMatch ? " • colours go together" : ""}</span>
                  </div>
                  {onTryPair && (
                    <button type="button" className={ACTION} onClick={() => onTryPair(pair.top, pair.bottom)}>
                      + Try outfit
                    </button>
                  )}
                </>
              ) : (
                <div className="flex grow items-center">
                  <Empty>Every top and bottom you own has been paired.</Empty>
                </div>
              )}
            </div>
          </div>
        </InsightCard>
      </div>

      <div className="flex flex-wrap justify-center gap-2" aria-label="More details">
        {(
          [
            ["glance-pieces", `${items.length} pieces`, "pieces"],
            ["glance-outfits", "Outfit habits", "outfits"],
            ["glance-category", ps.topCategory ? `Most-worn: ${cap(ps.topCategory.category)}` : "Categories", "category"],
          ] as const
        ).map(([id, label, key]) => (
          <button key={id} type="button" data-testid={id} onClick={() => setSheet(key)} className={PILL} style={{ background: "#fff" }}>
            {label} →
          </button>
        ))}
      </div>

      {sheet && (
        <Modal onClose={close}>
          <div className="space-y-3" data-testid="insight-sheet">
            {sheetBody()}
            <div className="pt-1">
              <Btn variant="ghost" onClick={close}>
                Close
              </Btn>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
