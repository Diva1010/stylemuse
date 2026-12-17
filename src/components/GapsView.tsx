import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { analyseGaps, shopSearchUrl, type GapReport } from "../lib/gaps";
import type { Settings } from "../types";
import { preferenceText } from "../lib/profile";
import { Btn, Thumb, inputCls } from "./ui";
import { fetchOptions, TIER_ORDER, type ShopResult } from "../lib/shopping";
import { searchConfig } from "../lib/grounded";

const TIER_LABEL = { budget: "Budget", mid: "Mid-range", premium: "Premium" } as const;

const KEY = "stylemuse.gaps";
const load = (): GapReport | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
};

const BADGE = {
  essential: "bg-red-100 text-red-900",
  useful: "bg-amber-100 text-amber-900",
  nice: "bg-stone-200 text-stone-700",
} as const;

export function GapsView({ settings }: { settings: Settings }) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const [budget, setBudget] = useState(settings.profile?.budget ?? "");
  const [report, setReport] = useState<GapReport | null>(load);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [shop, setShop] = useState<Record<number, ShopResult>>({});
  const [shopBusy, setShopBusy] = useState<number | null>(null);
  const [shopErr, setShopErr] = useState<Record<number, string>>({});
  if (!items) return null;
  const byId = new Map(items.map((i) => [i.id, i]));

  async function run() {
    setErr("");
    setBusy(true);
    try {
      const rep = await analyseGaps(
        { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs },
        items!,
        { preferences: preferenceText(settings), budget },
      );
      setReport(rep);
      try {
        localStorage.setItem(KEY, JSON.stringify(rep));
      } catch {
        /* storage full or blocked: report just isn't remembered */
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function findOptions(i: number, g: { name: string; why: string; query: string }) {
    setShopErr((e) => ({ ...e, [i]: "" }));
    setShopBusy(i);
    try {
      const r = await fetchOptions(searchConfig(settings), g, { budget, preferences: preferenceText(settings) });
      setShop((s) => ({ ...s, [i]: r }));
    } catch (e) {
      setShopErr((s) => ({ ...s, [i]: (e as Error).message }));
    } finally {
      setShopBusy(null);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-xl">Your wardrobe opportunities</h2>
      </div>
      <div className="card space-y-2 p-3" data-testid="gap-controls">
        <p className="text-sm text-stone-600">Missing essentials that would work with what you already own.</p>
        <div className="flex flex-wrap items-center gap-2">
          <input id="gap-budget" className={`${inputCls} max-w-xs`} placeholder="Budget note (optional), e.g. under $80 each" value={budget} onChange={(e) => setBudget(e.target.value)} />
          <Btn onClick={run} disabled={busy || items.length < 5}>
            {busy ? "Analysing…" : report ? "Run again" : "Find my gaps"}
          </Btn>
          {items.length < 5 && <span className="text-xs text-stone-500">Add at least 5 pieces first.</span>}
        </div>
        {err && <p className="text-sm text-red-700">{err}</p>}
      </div>

      {report && (
        <div className="space-y-3" data-testid="gap-report">
          {report.summary && <p className="line-clamp-2 text-sm text-stone-600">{report.summary}</p>}
          {report.gaps.length === 0 && <p className="text-sm text-stone-600">No real gaps found. Nothing here is worth buying.</p>}
          {report.gaps.map((g, i) => (
            <article key={i} className="card p-3" data-testid="gap">
              <div className="flex gap-3">
                <div className="grid w-20 shrink-0 grid-cols-2 gap-0.5 self-start">
                  {g.pairsWith.slice(0, 4).map((id) => {
                    const it = byId.get(id);
                    return it ? <Thumb key={id} blob={it.thumb} alt={it.name} className="aspect-square w-full rounded" /> : null;
                  })}
                </div>
                <div className="min-w-0 grow">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] ${BADGE[g.priority]}`}>{g.priority}</span>
                  <h3 className="mt-1 font-display text-lg leading-tight">{g.name}</h3>
                  <p className="line-clamp-2 text-sm text-stone-600">{g.why}</p>
                  {g.pairsWith.length > 0 && <p className="mt-0.5 text-xs text-stone-500">Would work with {g.pairsWith.length} of your pieces</p>}
                </div>
              </div>
              <a className="mt-2 inline-block rounded-full bg-lavender/60 px-3 py-1 text-xs text-brand-dark" href={shopSearchUrl(g.query)} target="_blank" rel="noreferrer">
                Find similar pieces
              </a>
              <div className="mt-2" data-testid="find-options">
                <Btn variant="ghost" onClick={() => findOptions(i, g)} disabled={shopBusy !== null || !settings.apiKey}>
                  {shopBusy === i ? "Searching…" : shop[i] ? "Search again" : "Explore options"}
                </Btn>
                {shopErr[i] && <p className="mt-1 text-sm text-red-700" data-testid="shop-error">{shopErr[i]}</p>}
                {shop[i] && (
                  <div className="mt-2 space-y-2" data-testid="shop-options">
                    {TIER_ORDER.map((tier) => {
                      const opts = shop[i].options.filter((o) => o.tier === tier);
                      return opts.length === 0 ? null : (
                        <div key={tier}>
                          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{TIER_LABEL[tier]}</p>
                          <ul className="space-y-1 text-sm">
                            {opts.map((o, k) => (
                              <li key={k}>
                                <span className="font-medium">{o.name}</span>
                                {o.store && <span className="text-stone-600"> · {o.store}</span>}
                                <span className="text-stone-600"> · {o.price}</span>
                                {o.note && <span className="block text-xs text-stone-500">{o.note}</span>}
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                    {shop[i].sources.length > 0 && (
                      <div className="text-xs text-stone-500" data-testid="shop-sources">
                        Pages the search used:
                        <ul className="list-disc pl-5">
                          {shop[i].sources.map((s) => (
                            <li key={s.url}>
                              <a className="underline" href={s.url} target="_blank" rel="noreferrer">
                                {s.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <p className="text-xs text-amber-800">Prices and availability come from search snippets and are not verified. Open the source before you buy. The model may have mixed up details.</p>
                  </div>
                )}
              </div>
            </article>
          ))}
          {report.notes.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-stone-600">
              {report.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-stone-400">General styling knowledge, not live product research. Links are plain shopping searches.</p>
        </div>
      )}
    </section>
  );
}
