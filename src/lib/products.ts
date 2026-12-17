// Real product photos for trend pieces, from Google Shopping through Serper.dev (free key: 2,500 searches, no card).
// Only the picture's address, the product name and the shop are remembered on this device, never the picture itself.
// Each distinct piece is searched once, ever.
import type { Audience, Garment } from "../data/trends";
import type { Lens } from "../types";

export interface Product {
  /** Product photo address (a shop's own thumbnail served by Google). */
  image: string;
  title: string;
  /** The shop, e.g. "Nordstrom". */
  source: string;
  link: string;
}

/** Words a product title must contain (any one) to count as that kind of garment. */
export const GARMENT_WORDS: Record<Garment, string[]> = {
  coat: ["coat", "trench", "parka", "puffer", "overcoat", "peacoat"],
  jacket: ["jacket", "blazer", "bomber"],
  knit: ["knit", "sweater", "jumper", "cardigan", "pullover"],
  tee: ["tee", "t-shirt", "tshirt", "shirt", "top", "tank"],
  shirt: ["shirt", "overshirt", "flannel", "blouse"],
  jeans: ["jean", "denim"],
  trousers: ["trouser", "pant", "slacks"],
  skirt: ["skirt"],
  boots: ["boot"],
  sneakers: ["sneaker", "trainer", "flat", "loafer", "shoe"],
  bag: ["bag", "tote", "purse", "crossbody", "satchel", "clutch"],
  belt: ["belt"],
  scarf: ["scarf", "scarves", "shawl", "wrap"],
  earrings: ["earring", "hoop", "stud"],
  sunglasses: ["sunglass", "shades"],
  necklace: ["necklace", "pendant", "chain"],
};

const STOP = new Set(["with", "and", "the", "for", "women", "womens", "men", "mens"]);

/** What to search for a piece: its own words, a little clearer for a shop ("White tee" -> "white t-shirt"). */
export function pieceQuery(label: string, photo?: string, audience = ""): string {
  const q = (photo ?? label).trim().replace(/\btee\b/i, "t-shirt");
  const base = /\bknit$/i.test(q) ? `${q} sweater` : q;
  return audience ? `${audience} ${base}` : base;
}

/** "men's" / "women's" for a single-gender choice, else nothing. */
export const lensWord = (lens: Lens): string => (lens === "men" ? "men's" : lens === "women" ? "women's" : "");

/** "men's" or "women's" for a trend's shopping searches: its own audience when it has one, else the person's choice; nothing for everything / gender-neutral. */
export function audienceWord(audience: Audience[] | undefined, lens: Lens): string {
  const one = audience && audience.length === 1 ? audience[0] : lens === "women" || lens === "men" ? lens : null;
  return one === "men" ? "men's" : one === "women" ? "women's" : "";
}

/** The best result for the query: it must be the right kind of garment (when given), then the most query words in its title. */
export function pickProduct(results: { title?: string; source?: string; link?: string; imageUrl?: string }[], query: string, garment?: Garment): Product | null {
  const words = query.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length > 2 && !STOP.has(w));
  const kind = garment ? GARMENT_WORDS[garment] : [];
  let best: { r: (typeof results)[number]; score: number } | null = null;
  for (const r of results) {
    if (!r.imageUrl || !/^https:/i.test(r.imageUrl)) continue;
    const t = (r.title ?? "").toLowerCase();
    if (kind.length > 0 && !kind.some((k) => t.includes(k))) continue;
    const score = words.filter((w) => t.includes(w.replace(/s$/, ""))).length;
    if (!best || score > best.score) best = { r, score };
  }
  return best ? { image: best.r.imageUrl ?? "", title: best.r.title ?? query, source: best.r.source ?? "", link: best.r.link ?? "" } : null;
}

export const SERPER_URL = "https://google.serper.dev/shopping";

const KEY = "stylemuse.products.v2"; // v2: results are checked against the garment (v1 could keep a wrong first result)
const MAX = 400;
type Cache = Record<string, Product | 0>;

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
export function cachedProduct(query: string): Product | null | undefined {
  const v = load()[norm(query)];
  return v === undefined ? undefined : v === 0 ? null : v;
}

function remember(query: string, v: Product | null) {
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

export class ShoppingError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** One search. Throws ShoppingError for a bad key (401/403), no credits left (400/402/429) or a browser block (status 0). */
export async function searchProduct(apiKey: string, query: string, endpoint: string = SERPER_URL, fetchImpl: typeof fetch = fetch, garment?: Garment): Promise<Product | null> {
  let res: Response;
  try {
    res = await fetchImpl(endpoint, { method: "POST", headers: { "X-API-KEY": apiKey.trim(), "Content-Type": "application/json" }, body: JSON.stringify({ q: query, gl: "us", hl: "en", num: 8 }) });
  } catch {
    throw new ShoppingError("The browser could not reach the shopping search (it may block direct calls). See the note under the key box.", 0);
  }
  if (res.status === 401 || res.status === 403) throw new ShoppingError("The shopping search did not accept that key.", res.status);
  if (res.status === 400 || res.status === 402 || res.status === 429) throw new ShoppingError("The shopping search says the free searches are used up or too fast.", res.status);
  if (!res.ok) throw new ShoppingError(`The shopping search answered ${res.status}.`, res.status);
  const j = (await res.json()) as { shopping?: { title?: string; source?: string; link?: string; imageUrl?: string }[] };
  return pickProduct(j.shopping ?? [], query, garment);
}

const inflight = new Map<string, Promise<Product | null>>();

/** The remembered product, or one search (shared between callers asking at once), remembered. Errors are not remembered. */
export function productFor(apiKey: string, query: string, endpoint?: string, fetchImpl?: typeof fetch, garment?: Garment): Promise<Product | null> {
  const hit = cachedProduct(query);
  if (hit !== undefined) return Promise.resolve(hit);
  const k = norm(query);
  let p = inflight.get(k);
  if (!p) {
    p = searchProduct(apiKey, query, endpoint || SERPER_URL, fetchImpl, garment)
      .then((v) => {
        remember(query, v);
        return v;
      })
      .finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return p;
}
