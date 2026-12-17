// Place search for city / destination fields (Open-Meteo geocoding: free, no key).

export interface Place {
  name: string; // "Lisbon"
  label: string; // "Lisbon, Lisbon, Portugal" with duplicates removed
  lat: number;
  lon: number;
}

export const MIN_QUERY = 3;

/** "Oakland, California, United States"; skips repeated parts (e.g. city and region with the same name). */
export function placeLabel(r: { name?: string; admin1?: string; country?: string }): string {
  const parts: string[] = [];
  for (const p of [r.name, r.admin1, r.country]) if (p && !parts.includes(p)) parts.push(p);
  return parts.join(", ");
}

export function parsePlaces(json: unknown): Place[] {
  const rows = (json as { results?: unknown })?.results;
  if (!Array.isArray(rows)) return [];
  const out: Place[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (typeof o.name !== "string" || typeof o.latitude !== "number" || typeof o.longitude !== "number") continue;
    const label = placeLabel({ name: o.name, admin1: typeof o.admin1 === "string" ? o.admin1 : undefined, country: typeof o.country === "string" ? o.country : undefined });
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({ name: o.name, label, lat: o.latitude, lon: o.longitude });
  }
  return out;
}

export async function searchPlaces(query: string, fetchImpl: typeof fetch = fetch, signal?: AbortSignal): Promise<Place[]> {
  const q = query.trim();
  if (q.length < MIN_QUERY) return [];
  const r = await fetchImpl(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=en&format=json`, { signal });
  if (!r.ok) throw new Error("Place search failed");
  return parsePlaces(await r.json());
}

/** A stored place is only trusted while the text in the box still matches its label. */
export function validPlace(text: string, place: Place | null | undefined): place is Place {
  return !!place && typeof place.lat === "number" && typeof place.lon === "number" && place.label === text.trim();
}

export function normalisePlace(p: unknown): Place | undefined {
  if (!p || typeof p !== "object") return undefined;
  const o = p as Record<string, unknown>;
  if (typeof o.name === "string" && typeof o.label === "string" && typeof o.lat === "number" && typeof o.lon === "number") return { name: o.name, label: o.label, lat: o.lat, lon: o.lon };
  return undefined;
}

/** What the weather functions should be given: coordinates when the text is a picked place, else the raw text. */
export function weatherTarget(text: string, place: Place | null | undefined): Place | string {
  return validPlace(text, place) ? place : text.trim();
}
