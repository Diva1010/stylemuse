import { useMemo, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { computeInsights } from "../lib/insights";
import { aestheticShares, periodStats, repetitionLabel, swatchColour, wearsInWindow, type Period } from "../lib/insightsview";
import { money, valueSummary } from "../lib/cost";
import { coverageFacts, wardrobeCoverage } from "../lib/gaps";
import { homeSummary } from "../lib/home";
import { localDate, wearStats } from "../lib/wear";
import type { Settings, WardrobeItem } from "../types";
import { GapsView } from "./GapsView";
import { BagIcon, BottomIcon, CoatIcon, DressIcon, GridIcon, HangerIcon, ShoeIcon, SparkleIcon, TopIcon } from "./icons";
import { Btn, Modal, Thumb } from "./ui";

const pct = (x: number) => `${Math.round(x * 100)}%`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const PALETTE = ["#6a4a8c", "#b78fb5", "#e3b7a0", "#c9b6a1", "#d8c4e6"];
const CAT_ICON: Record<string, (p: { className?: string }) => ReactNode> = { top: TopIcon, bottom: BottomIcon, dress: DressIcon, outerwear: CoatIcon, shoes: ShoeIcon, accessory: BagIcon };

function Ring({ value, size = 76, stroke = 9, children }: { value: number; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#efe5f5" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#6a4a8c" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${Math.max(0, Math.min(1, value)) * c} ${c}`} />
      </svg>
      <span className="absolute font-display text-lg">{children}</span>
    </span>
  );
}

function Donut({ parts, size = 118 }: { parts: { share: number }[]; size?: number }) {
  const stroke = 22;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let off = 0;
  return (
    <svg width={size} height={size} className="-rotate-90 shrink-0" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#f3ecf7" strokeWidth={stroke} />
      {parts.map((p, i) => {
        const len = p.share * c;
        const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth={stroke} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-off} />;
        off += len;
        return el;
      })}
    </svg>
  );
}

function Tile({ onClick, label, children, testid }: { onClick: () => void; label: string; children: ReactNode; testid: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={`${label}: show details`} data-testid={testid} className="card flex min-h-[7.5rem] flex-col items-center justify-center gap-1 p-3 text-center transition hover:-translate-y-0.5">
      {children}
      <span className="text-xs text-stone-500">{label}</span>
    </button>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-xl">{title}</h2>
        {hint && <span className="text-xs text-stone-400">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function Prompt({ children, testid }: { children: ReactNode; testid?: string }) {
  return (
    <div className="card bg-gradient-to-br from-lavender/30 to-white p-4 text-sm text-stone-600" data-testid={testid}>
      {children}
    </div>
  );
}

type SheetKey = "pieces" | "outfits" | "category" | "utilisation" | "repeat" | "colours" | null;

export function InsightsView({ settings, onStyleItem, onOpen }: { settings: Settings; onStyleItem?: (id: string) => void; onOpen?: (tab: "saved" | "wardrobe") => void }) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const outfits = useLiveQuery(() => db.outfits.toArray(), []);
  const [period, setPeriod] = useState<Period>(30);
  const [sheet, setSheet] = useState<SheetKey>(null);
  const today = localDate();
  const ps = useMemo(() => (items && wears && outfits ? periodStats(items, wears, outfits, today, period) : null), [items, wears, outfits, today, period]);
  const all = useMemo(() => (items && wears && outfits ? computeInsights(items, wears, outfits, today) : null), [items, wears, outfits, today]);
  const sum = useMemo(() => (items && wears && outfits ? homeSummary(items, wears, outfits, today) : null), [items, wears, outfits, today]);
  const value = useMemo(() => (items && wears ? valueSummary(items, wearStats(wears)) : null), [items, wears]);
  if (!items || !wears || !outfits || !ps || !all || !sum || !value) return null;
  const byId = new Map(items.map((i) => [i.id, i]));
  const personality = aestheticShares(outfits);
  const hasWears = wears.length > 0;
  const ins = ps.ins;
  const close = () => setSheet(null);
  const style = (id: string) => {
    close();
    onStyleItem?.(id);
  };

  const periodBar = (
    <div className="inline-flex rounded-full bg-white/80 p-1 shadow-sm" role="group" aria-label="Time period">
      {([7, 30, 90] as Period[]).map((d) => (
        <button key={d} type="button" aria-pressed={period === d} onClick={() => setPeriod(d)} className={`rounded-full px-3.5 py-1.5 text-sm transition ${period === d ? "bg-brand text-white" : "text-stone-600"}`}>
          {d}d
        </button>
      ))}
    </div>
  );

  if (items.length === 0)
    return (
      <div className="space-y-4" data-testid="insights-empty">
        <p className="font-display text-sm italic text-stone-500">Discover your style, smarter.</p>
        <Prompt>
          <p className="font-display text-lg text-stone-900">Your insights start with your clothes</p>
          <p className="mt-1">Add a few pieces to My Wardrobe and this page will show what you wear, what you don't, and what is missing.</p>
          {onOpen && (
            <div className="mt-3">
              <Btn onClick={() => onOpen("wardrobe")}>Add clothes</Btn>
            </div>
          )}
        </Prompt>
      </div>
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
      case "repeat":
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
            <h3 className="font-display text-2xl">Where the wears go <span className="text-sm font-normal text-stone-400">(last {period} days)</span></h3>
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
            <h3 className="font-display text-2xl">Colours you actually wear <span className="text-sm font-normal text-stone-400">(last {period} days)</span></h3>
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
        const stats = wearStats(wearsInWindow(wears, today, period));
        const idle = items.filter((i) => !stats.get(i.id)?.count);
        return (
          <div className="space-y-3">
            <h3 className="font-display text-2xl">Wardrobe utilisation</h3>
            <p className="text-sm text-stone-700">
              You wore {ps.wornPieces} of your {ps.pieces} pieces in the last {period} days.
            </p>
            {idle.length > 0 ? (
              <>
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Not worn in the last {period} days</p>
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
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6" data-testid="insights">
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-sm italic text-stone-500">Discover your style, smarter.</p>
        {periodBar}
      </div>

      <Section title="Your wardrobe at a glance">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile testid="glance-pieces" label="Pieces" onClick={() => setSheet("pieces")}>
            <HangerIcon className="h-6 w-6 text-brand" />
            <span className="font-display text-3xl leading-none">{items.length}</span>
          </Tile>
          {hasWears ? (
            <>
              <Tile testid="glance-outfits" label="Outfits worn" onClick={() => setSheet("outfits")}>
                <SparkleIcon className="h-6 w-6 text-brand" />
                <span className="font-display text-3xl leading-none">{ps.outfitsWorn}</span>
              </Tile>
              <Tile testid="glance-category" label="Most-worn" onClick={() => setSheet("category")}>
                <GridIcon className="h-6 w-6 text-brand" />
                <span className="font-display text-2xl leading-none">{ps.topCategory ? cap(ps.topCategory.category) : "–"}</span>
              </Tile>
              <Tile testid="glance-utilisation" label="Wardrobe utilisation" onClick={() => setSheet("utilisation")}>
                <Ring value={ps.utilisation ?? 0}>{pct(ps.utilisation ?? 0)}</Ring>
              </Tile>
            </>
          ) : (
            <div className="col-span-1 sm:col-span-3">
              <Prompt testid="habits">
                <p className="font-display text-lg text-stone-900">Nothing to analyse yet</p>
                <p className="mt-1">Tap "I wore this" on a look, or "Wore it today" on a piece, and your numbers will show up here.</p>
              </Prompt>
            </div>
          )}
        </div>
      </Section>

      <Section title="Your style personality" hint="Based on looks you saved or liked">
        {personality ? (
          <div className="grid gap-3 sm:grid-cols-2" data-testid="personality">
            <div className="card flex items-center gap-4 p-4">
              <span className="relative inline-flex">
                <Donut parts={personality} />
                <span className="absolute inset-0 flex flex-col items-center justify-center text-center leading-tight">
                  <span className="max-w-[4.5rem] truncate font-display text-sm">{cap(personality[0].name)}</span>
                  <span className="text-sm text-stone-500">{pct(personality[0].share)}</span>
                </span>
              </span>
              <ul className="min-w-0 grow space-y-1 text-sm">
                {personality.map((p, i) => (
                  <li key={p.name} className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
                    <span className="truncate">{cap(p.name)}</span>
                    <span className="ml-auto text-xs text-stone-500">{pct(p.share)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="card flex flex-col justify-between gap-3 bg-gradient-to-br from-lavender/50 to-white p-4">
              <p className="font-display text-lg leading-snug">
                {cap(personality[0].name)} makes up {pct(personality[0].share)} of the looks you saved or liked.
              </p>
              {onOpen && (
                <div>
                  <Btn onClick={() => onOpen("saved")}>Explore looks →</Btn>
                </div>
              )}
            </div>
          </div>
        ) : (
          <Prompt testid="personality-empty">Save or like a few looks (three or more) and your style personality shows up here.</Prompt>
        )}
      </Section>

      <Section title="Your most-worn pieces" hint={`Last ${period} days`}>
        {ins.mostWorn.length > 0 ? (
          <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1" data-testid="most-worn-row">
            {ins.mostWorn.map((m) => (
              <button key={m.item.id} type="button" onClick={() => onStyleItem?.(m.item.id)} aria-label={`${m.item.name}, worn ${m.count} times. Style it`} className="relative w-28 shrink-0 text-left">
                <Thumb blob={m.item.thumb} alt={m.item.name} className="aspect-square w-full rounded-2xl" />
                <span className="absolute right-1.5 top-1.5 rounded-full bg-white/90 px-2 py-0.5 text-xs shadow-sm">{m.count}×</span>
                <span className="mt-1 block truncate text-xs">{m.item.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <Prompt testid="mostworn-empty">{hasWears ? `Nothing worn in the last ${period} days. Try a longer period.` : "Your favourites will appear here once you log what you wear."}</Prompt>
        )}
      </Section>

      <Section title="Your outfit habits" hint={`Last ${period} days`}>
        <div className="grid grid-cols-3 gap-2.5">
          <button type="button" onClick={() => setSheet("repeat")} aria-label="Outfit repetition: show details" data-testid="habit-repeat" className="card flex flex-col items-center gap-1.5 p-3 text-center">
            <span className="text-xs text-stone-500">Outfit repetition</span>
            {ins.repeatRate !== null ? (
              <>
                <Ring value={ins.repeatRate} size={64} stroke={8}>
                  <span className="text-base">{pct(ins.repeatRate)}</span>
                </Ring>
                <span className="text-[11px] leading-tight text-stone-500">{repetitionLabel(ins.repeatRate)}</span>
              </>
            ) : (
              <span className="py-4 text-[11px] leading-tight text-stone-400">Log two or more looks</span>
            )}
          </button>
          <button type="button" onClick={() => setSheet("colours")} aria-label="Favourite colours: show details" data-testid="habit-colours" className="card flex flex-col items-center gap-2 p-3 text-center">
            <span className="text-xs text-stone-500">Favourite colours</span>
            {ins.colours.length > 0 ? (
              <span className="flex flex-wrap justify-center gap-1.5">
                {ins.colours.slice(0, 5).map(([c]) => (
                  <span key={c} title={c} className="h-6 w-6 rounded-full border border-stone-200" style={{ background: swatchColour(c) }} />
                ))}
              </span>
            ) : (
              <span className="py-4 text-[11px] text-stone-400">No data yet</span>
            )}
          </button>
          <button type="button" onClick={() => setSheet("category")} aria-label="Top categories: show details" data-testid="habit-categories" className="card flex flex-col items-center gap-2 p-3 text-center">
            <span className="text-xs text-stone-500">Top categories</span>
            {ins.byCategory.length > 0 ? (
              <span className="grid grid-cols-2 gap-x-3 gap-y-1">
                {ins.byCategory.slice(0, 4).map((c) => {
                  const Icon = CAT_ICON[c.category] ?? GridIcon;
                  return (
                    <span key={c.category} className="flex flex-col items-center text-[11px] text-stone-500" title={c.category}>
                      <Icon className="h-5 w-5 text-brand" />
                      {pct(c.share)}
                    </span>
                  );
                })}
              </span>
            ) : (
              <span className="py-4 text-[11px] text-stone-400">No data yet</span>
            )}
          </button>
        </div>
      </Section>

      <GapsView settings={settings} />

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
    </div>
  );
}
