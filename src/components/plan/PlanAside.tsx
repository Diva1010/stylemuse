import { useState } from "react";
import { Thumb } from "../ui";
import type { Outlook } from "../../lib/weekview";
import type { WardrobeItem } from "../../types";

const ICON = "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg";

function Ring({ done, total }: { done: number; total: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14 shrink-0 -rotate-90 text-brand" aria-hidden>
      <circle cx="28" cy="28" r={r} fill="none" stroke="currentColor" strokeWidth="6" className="opacity-15" />
      {done > 0 && <circle cx="28" cy="28" r={r} fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray={`${(done / total) * c} ${c}`} strokeLinecap="round" />}
    </svg>
  );
}

export interface PlanAsideProps {
  planned: number;
  total: number;
  mostWorn?: { item: WardrobeItem; count: number };
  rotated: number;
  outlook: Outlook | null;
  place: string;
  tip: string;
  days: { date: string; label: string; text: string }[];
  onOpenInsights?: () => void;
}

export function PlanAside({ planned, total, mostWorn, rotated, outlook, place, tip, days, onOpenInsights }: PlanAsideProps) {
  const [open, setOpen] = useState(false);
  return (
    <aside className="space-y-3">
      <div className="card p-4" data-testid="plan-insights">
        <div className="flex items-center justify-between gap-2 border-b border-stone-200 pb-2">
          <h3 className="whitespace-nowrap font-display text-[15px]">
            <span aria-hidden>📊</span> Your Style Insights
          </h3>
          <button type="button" className="shrink-0 text-xs text-brand-dark" onClick={onOpenInsights} disabled={!onOpenInsights}>
            View insights →
          </button>
        </div>
        {/* side by side on narrow screens, stacked in the column */}
        <div className="flex flex-wrap items-center gap-x-4 lg:block">
          <div className="flex items-center gap-4 py-3 lg:justify-between lg:border-b lg:border-stone-200">
            <p data-testid="days-planned">
              <span className="font-display text-3xl">
                {planned} / {total}
              </span>
              <span className="block text-xs text-stone-500">days planned</span>
            </p>
            <Ring done={planned} total={total} />
          </div>
          <ul className="min-w-0 flex-1 space-y-2 py-2 text-sm lg:space-y-3 lg:py-3">
            <li className="flex items-center gap-3">
              <span className="hidden lg:block">{mostWorn ? <Thumb blob={mostWorn.item.thumb} alt="" className="h-9 w-9" /> : <span aria-hidden className={`${ICON} bg-brand-soft`}>👗</span>}</span>
              <span className="min-w-0">
                <span className="block text-[11px] text-stone-500">Most worn</span>
                <span className="block truncate font-medium">{mostWorn ? `${mostWorn.item.name} (${mostWorn.count}×)` : "Nothing logged yet"}</span>
              </span>
            </li>
            <li className="flex items-center gap-3">
              <span aria-hidden className={`${ICON} hidden bg-brand-soft lg:flex`}>🔄</span>
              <span>
                <span className="hidden text-[11px] text-stone-500 lg:block">Rotation</span>
                <span className="text-xs lg:text-sm lg:font-medium">
                  {rotated} unworn piece{rotated === 1 ? "" : "s"} rotated
                </span>
              </span>
            </li>
            {outlook && (
              <li className="hidden items-center gap-3 lg:flex">
                <span aria-hidden className={`${ICON} bg-[#e4edfb]`}>{outlook.avgRain >= 30 ? "🌧️" : "☀️"}</span>
                <span>
                  <span className="block text-[11px] text-stone-500">Weather outlook</span>
                  <span className="font-medium">
                    {outlook.avgHigh}°F avg · {outlook.avgRain}% rain chance
                  </span>
                </span>
              </li>
            )}
          </ul>
        </div>
        {tip && (
          <p className="hidden rounded-xl bg-stone-100 px-3 py-2 text-xs text-stone-600 lg:block">
            <span aria-hidden>💡</span> {tip}
          </p>
        )}
      </div>
      {outlook && (
        <div className="card hidden p-3 lg:block">
          <button type="button" className="flex w-full items-center gap-3 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span aria-hidden className="text-2xl">{outlook.avgRain >= 30 ? "🌧️" : "🌤️"}</span>
            <span className="min-w-0 grow">
              <span className="block text-sm font-semibold">Weekly Forecast Summary</span>
              <span className="block truncate text-xs text-stone-500">
                {outlook.headline} · {place}
              </span>
            </span>
            <span aria-hidden className="text-stone-500">{open ? "⌃" : "⌄"}</span>
          </button>
          {open && (
            <ul className="mt-2 space-y-1 border-t border-stone-200 pt-2 text-xs text-stone-600" data-testid="forecast-days">
              {days.map((d) => (
                <li key={d.date} className="flex gap-2">
                  <span className="w-9 shrink-0 font-medium">{d.label}</span>
                  <span>{d.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}
