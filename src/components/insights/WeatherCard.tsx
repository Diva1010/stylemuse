import { useEffect, useMemo, useState } from "react";
import { dressedFor } from "../../lib/insightscards";
import { fetchRecent, type PastDay } from "../../lib/weather";
import type { Settings, WardrobeItem, WearLog } from "../../types";
import { Empty, InsightCard, Note } from "./Card";

const sky = (d: PastDay) => (d.code >= 71 && d.code <= 86 && !(d.code >= 80 && d.code <= 82) ? "❄️" : d.wet ? "🌧️" : d.code <= 1 ? "☀️" : d.code === 2 ? "⛅" : "☁️");
const weekday = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" });

/** Smooth line through the points. */
function curve(pts: [number, number][]) {
  return pts.reduce((d, [x, y], i) => {
    if (!i) return `M${x},${y}`;
    const [px, py] = pts[i - 1];
    const mid = (px + x) / 2;
    return `${d} C${mid},${py} ${mid},${y} ${x},${y}`;
  }, "");
}

export function WeatherCard({ settings, items, wears, refresh, onOpenSettings }: { settings: Settings; items: WardrobeItem[]; wears: WearLog[]; refresh: number; onOpenSettings?: () => void }) {
  const on = settings.weatherEnabled !== false && !!settings.city.trim();
  const [data, setData] = useState<{ place: string; days: PastDay[] } | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const place = settings.cityPlace && settings.cityPlace.name && settings.city.startsWith(settings.cityPlace.name) ? settings.cityPlace : null;

  useEffect(() => {
    if (!on) return;
    let live = true;
    setError("");
    fetchRecent(place ?? settings.city, 7)
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [on, settings.city, refresh, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  const judged = useMemo(() => (data ? data.days.map((d) => ({ ...d, ready: dressedFor(items, wears, d) })) : []), [data, items, wears]);
  const known = judged.filter((d) => d.ready !== null);
  const good = known.filter((d) => d.ready).length;
  const rainy = judged.filter((d) => d.wet).length;

  let body;
  if (!on)
    body = (
      <Empty>
        Add your city to see how your outfits matched the weather.
        {onOpenSettings && (
          <button type="button" onClick={onOpenSettings} className="mt-2 block w-full text-brand-dark underline">
            Open Settings
          </button>
        )}
      </Empty>
    );
  else if (error)
    body = (
      <Empty>
        {error}
        <button type="button" onClick={() => setRetry((n) => n + 1)} className="mt-2 block w-full text-brand-dark underline">
          Try again
        </button>
      </Empty>
    );
  else if (!data) body = <Empty>Looking up the last 7 days…</Empty>;
  else if (!judged.length) body = <Empty>No weather data for the last 7 days.</Empty>;
  else {
    const his = judged.map((d) => d.hi);
    const min = Math.min(...his);
    const span = Math.max(10, Math.max(...his) - min);
    const pts = judged.map((d, i): [number, number] => [22 + (i * 276) / Math.max(1, judged.length - 1), 108 - ((d.hi - min) / span) * 56]);
    const line = curve(pts);
    body = (
      <>
        <p className="text-right" data-testid="weather-ready">
          <span className="font-display text-2xl text-[#5c2347]">{known.length ? `${Math.round((good / known.length) * 100)}%` : "–"}</span>
          <span className="block text-[11px] text-stone-500">{known.length ? `weather-ready, ${good} of ${known.length} logged day${known.length === 1 ? "" : "s"}` : "log a full look to get a score"}</span>
        </p>
        <svg viewBox="0 0 320 140" className="w-full" role="img" aria-label={judged.map((d) => `${weekday(d.date)} high ${d.hi}`).join(", ")}>
          <path d={`${line} L${pts.at(-1)![0]},118 L${pts[0][0]},118 Z`} fill="#6d2b55" opacity="0.1" />
          <path d={line} fill="none" stroke="#6d2b55" strokeWidth="2" />
          {judged.map((d, i) => {
            const [x, y] = pts[i];
            const word = d.ready === null ? "nothing logged" : d.ready ? "dressed for it" : "not quite dressed for it";
            return (
              <g key={d.date}>
                <title>{`${weekday(d.date)}: high ${d.hi}°F${d.wet ? ", wet" : ""}, ${word}`}</title>
                <text x={x} y={y - 24} textAnchor="middle" fontSize="15">
                  {sky(d)}
                </text>
                <text x={x} y={y - 9} textAnchor="middle" fontSize="9.5" fill="#6b5868">
                  {d.hi}°
                </text>
                <circle cx={x} cy={y} r="4.5" fill={d.ready === null ? "#fff" : d.ready ? "#3f7d5a" : "#d0607f"} stroke="#6d2b55" strokeWidth="1.5" />
                <text x={x} y="134" textAnchor="middle" fontSize="10" fill="#6b5868">
                  {weekday(d.date)}
                </text>
              </g>
            );
          })}
        </svg>
        <p className="text-center text-[10px] text-stone-400">Green: dressed for it · Pink: not quite · White: nothing logged · Weather by Open-Meteo</p>
      </>
    );
  }

  const wetGood = known.filter((d) => d.wet && d.ready).length;
  const wetKnown = known.filter((d) => d.wet).length;
  return (
    <InsightCard
      testid="card-weather"
      title="Weather & Wear Matching"
      sub={data && on ? `Your last 7 days against ${data.place}'s weather` : "How your outfits matched the weather"}
      footer={
        data && on && !error ? <Note icon="☔">{rainy === 0 ? "No rain in the last 7 days" : `${rainy} rainy day${rainy === 1 ? "" : "s"}${wetKnown ? `, rain-ready on ${wetGood} of ${wetKnown} logged` : ", nothing logged on them"}`}</Note> : undefined
      }
    >
      {body}
    </InsightCard>
  );
}
