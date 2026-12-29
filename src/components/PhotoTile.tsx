import { useEffect, useState } from "react";
import { GARMENT_EMOJI, type CuratedTrend, type Garment } from "../data/trends";
import { cachedPhoto, photoFor, type Photo } from "../lib/pexels";
import { audienceWord, cachedProduct, pieceQuery, productFor, type Product } from "../lib/products";
import { normaliseProfile } from "../lib/profile";
import { cachedTrendImage, trendImageFor, type TrendImage } from "../lib/trendimage";
import { vibeQuery, type VibeTitle } from "../lib/vibephoto";
import type { Settings } from "../types";

/** The photo for a search, or undefined while it loads / when there is no key / when it could not be fetched. */
export function usePhoto(apiKey: string | undefined, query: string): Photo | null | undefined {
  const key = (apiKey ?? "").trim();
  const [photo, setPhoto] = useState<Photo | null | undefined>(() => (key ? cachedPhoto(query) : undefined));
  useEffect(() => {
    if (!key) {
      setPhoto(undefined);
      return;
    }
    let live = true;
    const hit = cachedPhoto(query);
    if (hit !== undefined) setPhoto(hit);
    else {
      setPhoto(undefined);
      photoFor(key, query)
        .then((p) => live && setPhoto(p))
        .catch(() => undefined); // a photo hiccup never touches the page: the sticker stays
    }
    return () => {
      live = false;
    };
  }, [key, query]);
  return photo;
}

/** A photo filling its box, with a sticker behind it until the photo is there (or for good if there is none). */
export function PhotoTile({ query, apiKey, emoji, className = "", small = false }: { query: string; apiKey?: string; emoji: string; className?: string; small?: boolean }) {
  const photo = usePhoto(apiKey, query);
  const [broken, setBroken] = useState(false);
  const src = photo ? (small ? photo.thumb : photo.url) : "";
  return (
    <div className={`relative flex items-center justify-center overflow-hidden ${className}`} data-testid="photo-tile" data-photo={src && !broken ? "yes" : "no"}>
      <span aria-hidden className={`leading-none ${small ? "text-4xl" : "text-6xl"}`}>
        {emoji}
      </span>
      {src && !broken && <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover" />}
    </div>
  );
}

/** The real product for a search, or undefined while it loads / when there is no key / when it could not be fetched. */
export function useProduct(shopKey: string | undefined, shopUrl: string | undefined, query: string, garment?: Garment): Product | null | undefined {
  const key = (shopKey ?? "").trim();
  const [product, setProduct] = useState<Product | null | undefined>(() => (key ? cachedProduct(query) : undefined));
  useEffect(() => {
    if (!key) {
      setProduct(undefined);
      return;
    }
    let live = true;
    const hit = cachedProduct(query);
    if (hit !== undefined) setProduct(hit);
    else {
      setProduct(undefined);
      productFor(key, query, shopUrl, undefined, garment)
        .then((p) => live && setProduct(p))
        .catch(() => undefined); // a shopping hiccup never touches the page: the sticker stays
    }
    return () => {
      live = false;
    };
  }, [key, shopUrl, query, garment]);
  return product;
}

/** A real product photo on white, with a sticker until it is there (or for good if there is none). */
export function ProductTile({ query, garment, settings, emoji, className = "" }: { query: string; garment: Garment; settings: Pick<Settings, "shopKey" | "shopUrl">; emoji: string; className?: string }) {
  const product = useProduct(settings.shopKey, settings.shopUrl, query, garment);
  const [broken, setBroken] = useState(false);
  const show = !!product && !broken;
  return (
    <div className={`relative flex items-center justify-center overflow-hidden ${className}`} data-testid="product-tile" data-photo={show ? "yes" : "no"}>
      <span aria-hidden className="text-4xl leading-none">
        {emoji}
      </span>
      {show && <img src={product!.image} alt={product!.title} title={product!.title} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-contain p-1" />}
    </div>
  );
}

/** A trend's picture: its real pieces as product photos in a collage when there is a shopping key, otherwise its pieces as stickers. */
export function TrendCover({ trend, settings, className = "", size = "card" }: { trend: CuratedTrend; index?: number; settings: Pick<Settings, "shopKey" | "shopUrl" | "profile">; className?: string; size?: "card" | "hero" }) {
  const pieces = [...trend.look].sort((x, y) => Number(!!y.hero) - Number(!!x.hero)).slice(0, 4);
  const hasKey = !!settings.shopKey?.trim();
  const word = audienceWord(trend.audience, normaliseProfile(settings.profile).lens ?? "all");
  return (
    <div className={`overflow-hidden bg-white ${className}`} data-testid="trend-art" data-collage={hasKey ? "yes" : "no"}>
      <div className={`absolute inset-0 grid grid-cols-2 ${size === "hero" ? "gap-2.5 p-3" : "gap-1.5 p-2 pb-14"}`} aria-hidden={!hasKey}>
        {pieces.map((p) =>
          hasKey ? (
            <ProductTile key={p.id} query={pieceQuery(p.label, p.photo, word)} garment={p.garment} settings={settings} emoji={GARMENT_EMOJI[p.garment]} className="" />
          ) : (
            <span key={p.id} className={`flex items-center justify-center leading-none ${size === "hero" ? "text-6xl" : "text-4xl"}`}>
              {GARMENT_EMOJI[p.garment]}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

/** What to search Google Images for a trend: its own picture words (or name), as an outfit, for the right audience. */
export const trendImageQuery = (trend: CuratedTrend, lens: Parameters<typeof audienceWord>[1]): string => `${audienceWord(trend.audience, lens)} ${trend.photo ?? trend.name} outfit`.trim();

/** A real photo for a trend card (Google Images via the shopping key). Until it is there, or when there is no key, a soft wash with no icons. */
export function TrendPhoto({ trend, settings }: { trend: CuratedTrend; settings: Pick<Settings, "shopKey" | "shopUrl" | "profile"> }) {
  const key = (settings.shopKey ?? "").trim();
  const query = trendImageQuery(trend, normaliseProfile(settings.profile).lens ?? "all");
  const [img, setImg] = useState<TrendImage | null | undefined>(() => (key ? cachedTrendImage(query) : undefined));
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
    if (!key) {
      setImg(undefined);
      return;
    }
    let live = true;
    const hit = cachedTrendImage(query);
    if (hit !== undefined) setImg(hit);
    else {
      setImg(undefined);
      trendImageFor(key, query, settings.shopUrl)
        .then((v) => live && setImg(v))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [key, query, settings.shopUrl]);
  const show = !!img && !broken;
  return (
    <div className="absolute inset-0 bg-gradient-to-br from-[#f6e0e8] via-[#efe3d5] to-[#e8e1f6]" data-testid="trend-art" data-photo={show ? "yes" : "no"}>
      {show && <img src={img!.image} alt={img!.title || trend.name} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover" />}
    </div>
  );
}

/** A real photo for a "Select your vibe" tile, from the same search and cache as the trend cards. The wash and emoji stay when there is none. */
export function VibePhoto({ title, emoji, tint, settings }: { title: VibeTitle; emoji: string; tint: string; settings: Pick<Settings, "shopKey" | "shopUrl" | "profile"> }) {
  const key = (settings.shopKey ?? "").trim();
  const query = vibeQuery(title, normaliseProfile(settings.profile).lens ?? "all");
  const [img, setImg] = useState<TrendImage | null | undefined>(() => (key ? cachedTrendImage(query) : undefined));
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
    if (!key) {
      setImg(undefined);
      return;
    }
    let live = true;
    const hit = cachedTrendImage(query);
    if (hit !== undefined) setImg(hit);
    else {
      setImg(undefined);
      trendImageFor(key, query, settings.shopUrl)
        .then((v) => live && setImg(v))
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [key, query, settings.shopUrl]);
  const show = !!img && !broken;
  return (
    <span className={`absolute inset-0 flex items-center justify-center bg-gradient-to-br ${tint}`} data-testid="vibe-photo" data-photo={show ? "yes" : "no"}>
      <span aria-hidden className="text-3xl leading-none">{emoji}</span>
      {show && <img src={img!.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover object-top" />}
    </span>
  );
}
