// A real photo for a trend's Home card, from Google Images through Serper.dev (the same free key as the shopping photos).
// Only the picture's address is remembered on this device, never the picture. Each distinct search is made once, ever.
import { SERPER_URL } from "./products";

export interface TrendImage {
  image: string;
  title: string;
  link: string;
}

export const SERPER_IMAGES_URL = SERPER_URL.replace("/shopping", "/images");

/** The first usable result: an https picture that is not tiny and not a wide banner. */
export function pickImage(results: { title?: string; link?: string; imageUrl?: string; imageWidth?: number; imageHeight?: number }[]): TrendImage | null {
  for (const r of results) {
    if (!r.imageUrl || !/^https:/i.test(r.imageUrl)) continue;
    const w = r.imageWidth ?? 0;
    const h = r.imageHeight ?? 0;
    if (w && h && (w < 300 || h < 300 || w / h > 1.8)) continue;
    return { image: r.imageUrl, title: r.title ?? "", link: r.link ?? "" };
  }
  return null;
}

const KEY = "stylemuse.trendimg.v1";
const MAX = 120;
type Cache = Record<string, TrendImage | 0>;
const norm = (q: string) => q.trim().toLowerCase().replace(/\s+/g, " ");
const load = (): Cache => {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return c && typeof c === "object" ? c : {};
  } catch {
    return {};
  }
};

/** undefined = never asked; null = asked, nothing found. */
export function cachedTrendImage(query: string): TrendImage | null | undefined {
  const v = load()[norm(query)];
  return v === undefined ? undefined : v === 0 ? null : v;
}

function remember(query: string, v: TrendImage | null) {
  const c = load();
  c[norm(query)] = v ?? 0;
  const keys = Object.keys(c);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete c[k];
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* not remembered */
  }
}

const inflight = new Map<string, Promise<TrendImage | null>>();

/** The remembered image, or one search (shared between callers asking at once), remembered. Errors are not remembered. */
export function trendImageFor(apiKey: string, query: string, relay?: string, fetchImpl: typeof fetch = fetch): Promise<TrendImage | null> {
  const hit = cachedTrendImage(query);
  if (hit !== undefined) return Promise.resolve(hit);
  const k = norm(query);
  let p = inflight.get(k);
  if (!p) {
    const endpoint = relay?.trim() ? relay.trim().replace("/shopping", "/images") : SERPER_IMAGES_URL;
    p = fetchImpl(endpoint, { method: "POST", headers: { "X-API-KEY": apiKey.trim(), "Content-Type": "application/json" }, body: JSON.stringify({ q: query, gl: "us", hl: "en", num: 10 }) })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Image search answered ${res.status}`);
        const j = (await res.json()) as { images?: Parameters<typeof pickImage>[0] };
        const v = pickImage(j.images ?? []);
        remember(query, v);
        return v;
      })
      .finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return p;
}
