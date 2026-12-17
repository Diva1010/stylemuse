// Real photos for Home from Pexels (free key; the photos load straight from Pexels' own servers).
// Only the address and the photographer's credit are remembered on this device, never the picture itself.
export interface Photo {
  /** Tall photo, for cards. */
  url: string;
  /** Small photo, for tiles. */
  thumb: string;
  photographer: string;
  photographerUrl: string;
  pageUrl: string;
}

const KEY = "stylemuse.photos";
const MAX = 300;
type Cache = Record<string, Photo | 0>;

const load = (): Cache => {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return c && typeof c === "object" ? c : {};
  } catch {
    return {};
  }
};
const norm = (q: string) => q.trim().toLowerCase().replace(/\s+/g, " ");

/** undefined = never asked; null = asked, nothing found. */
export function cachedPhoto(query: string): Photo | null | undefined {
  const v = load()[norm(query)];
  return v === undefined ? undefined : v === 0 ? null : v;
}

function remember(query: string, v: Photo | null) {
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

export class PexelsError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** One search. Throws PexelsError for a bad key (401/403) or a rate limit (429). */
export async function searchPhoto(apiKey: string, query: string, fetchImpl: typeof fetch = fetch): Promise<Photo | null> {
  const res = await fetchImpl(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=3&orientation=portrait`, { headers: { Authorization: apiKey.trim() } });
  if (res.status === 401 || res.status === 403) throw new PexelsError("Pexels did not accept that key.", res.status);
  if (res.status === 429) throw new PexelsError("Pexels says too many requests this hour. Photos will load again later.", 429);
  if (!res.ok) throw new PexelsError(`Pexels answered ${res.status}.`, res.status);
  const j = (await res.json()) as { photos?: { url?: string; photographer?: string; photographer_url?: string; src?: { portrait?: string; medium?: string; large?: string } }[] };
  const p = j.photos?.find((x) => x.src?.portrait || x.src?.large);
  if (!p) return null;
  return {
    url: p.src?.portrait ?? p.src?.large ?? "",
    thumb: p.src?.medium ?? p.src?.portrait ?? "",
    photographer: p.photographer ?? "Pexels",
    photographerUrl: p.photographer_url ?? "https://www.pexels.com",
    pageUrl: p.url ?? "https://www.pexels.com",
  };
}

const inflight = new Map<string, Promise<Photo | null>>();

/** The cached photo, or one search (shared between callers asking at once), remembered. Errors are not remembered. */
export function photoFor(apiKey: string, query: string, fetchImpl?: typeof fetch): Promise<Photo | null> {
  const hit = cachedPhoto(query);
  if (hit !== undefined) return Promise.resolve(hit);
  const k = norm(query);
  let p = inflight.get(k);
  if (!p) {
    p = searchPhoto(apiKey, query, fetchImpl)
      .then((v) => {
        remember(query, v);
        return v;
      })
      .finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return p;
}
