// Open-Meteo: free, no key, non-commercial. Attribution: https://open-meteo.com
import type { Place } from "./places";

export interface Daily {
  time: string[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_probability_max: number[];
  wind_speed_10m_max: number[];
}

export function summariseWeather(d: Daily, dayIdx: number, unit = "°F"): string {
  const hi = Math.round(d.temperature_2m_max[dayIdx]);
  const lo = Math.round(d.temperature_2m_min[dayIdx]);
  const rain = Math.round(d.precipitation_probability_max[dayIdx] ?? 0);
  const wind = Math.round(d.wind_speed_10m_max[dayIdx] ?? 0);
  const parts = [`high ${hi}${unit}, low ${lo}${unit}`];
  if (rain >= 30) parts.push(`${rain}% chance of rain (consider water-friendly footwear/outer layer)`);
  if (wind >= 20) parts.push(`windy (about ${wind})`);
  return parts.join(", ");
}

/** A picked Place already has coordinates; free text is geocoded (first match). */
async function locate(target: string | Place, fetchImpl: typeof fetch): Promise<{ name: string; latitude: number; longitude: number }> {
  if (typeof target !== "string") return { name: target.name, latitude: target.lat, longitude: target.lon };
  const g = await fetchImpl(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(target)}&count=1&language=en&format=json`);
  if (!g.ok) throw new Error("Weather lookup failed (geocoding)");
  const loc = (await g.json())?.results?.[0];
  if (!loc) throw new Error(`Couldn't find a place called "${target}". Pick one from the suggestions list.`);
  return loc;
}

/** One day's forecast as numbers (°F, mph), plus the same text `fetchWeather` returns. */
export interface DayForecast {
  hi: number;
  lo: number;
  rain: number; // % chance
  wind: number;
  text: string;
}

export async function fetchDay(city: string | Place, dayIdx: number, fetchImpl: typeof fetch = fetch): Promise<DayForecast> {
  const loc = await locate(city, fetchImpl);
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max` +
    `&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=4`;
  const w = await fetchImpl(url);
  if (!w.ok) throw new Error("Weather lookup failed (forecast)");
  const wj = await w.json();
  if (!wj?.daily) throw new Error("Weather lookup returned no data");
  const d = wj.daily as Daily;
  return {
    hi: Math.round(d.temperature_2m_max[dayIdx]),
    lo: Math.round(d.temperature_2m_min[dayIdx]),
    rain: Math.round(d.precipitation_probability_max[dayIdx] ?? 0),
    wind: Math.round(d.wind_speed_10m_max[dayIdx] ?? 0),
    text: `${loc.name}: ${summariseWeather(d, dayIdx)}`,
  };
}

export async function fetchWeather(city: string | Place, dayIdx: number, fetchImpl: typeof fetch = fetch): Promise<string> {
  return (await fetchDay(city, dayIdx, fetchImpl)).text;
}

/** Per-date summaries for the next `days` days (Open-Meteo forecasts up to 16). Keys are YYYY-MM-DD in the place's own time zone. */
export async function fetchForecast(
  city: string | Place,
  days: number,
  fetchImpl: typeof fetch = fetch,
): Promise<{ place: string; byDate: Record<string, string> }> {
  const loc = await locate(city, fetchImpl);
  const n = Math.min(16, Math.max(1, Math.round(days)));
  const w = await fetchImpl(
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max` +
      `&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=${n}`,
  );
  if (!w.ok) throw new Error("Weather lookup failed (forecast)");
  const daily = (await w.json())?.daily as Daily | undefined;
  if (!daily?.time) throw new Error("Weather lookup returned no data");
  const byDate: Record<string, string> = {};
  daily.time.forEach((d, i) => (byDate[d] = summariseWeather(daily, i)));
  return { place: loc.name as string, byDate };
}
