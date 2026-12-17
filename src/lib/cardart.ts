// Stickers (emoji) and optional photos for the Home cards. Kept in this browser only, like the settings.

export interface CardArt {
  emoji?: string; // "" = deliberately none
  image?: string; // small JPEG data URL
}
export type ArtMap = Record<string, CardArt>;

const KEY = "stylemuse.cardart";

/** Starting stickers; anything the user picks (or clears) replaces them. */
export const DEFAULT_EMOJI: Record<string, string> = {
  work: "💼",
  evening: "🍷",
  weekend: "☕",
  date: "🌹",
  "aes:chic": "🕶️",
  "aes:quiet luxury": "🤍",
  "aes:elegant": "💎",
  "aes:parisian": "🥐",
  "aes:romantic": "💐",
  "aes:sporty chic": "👟",
};

export function loadArt(): ArtMap {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

/** False if the browser refused to store it (quota); the caller can say so. */
export function saveArt(a: ArtMap): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}

/** What to show for a card: the user's choice if any, else the starting sticker. */
export function artFor(art: ArtMap, id: string): { emoji: string; image?: string } {
  const a = art[id];
  const emoji = a && a.emoji !== undefined ? a.emoji : (DEFAULT_EMOJI[id.toLowerCase()] ?? "");
  return { emoji, image: a?.image };
}

/** First emoji in whatever was typed or pasted (from the keyboard's emoji picker, say). "" if none. */
export function firstEmoji(text: string): string {
  const seg: Iterable<{ segment: string }> =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? new (Intl as unknown as { Segmenter: new (l?: string, o?: object) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter(undefined, { granularity: "grapheme" }).segment(text)
      : Array.from(text).map((segment) => ({ segment }));
  for (const { segment } of seg) if (/\p{Extended_Pictographic}/u.test(segment)) return segment;
  return "";
}

/** Move a card's art to a new id (when a card is renamed). */
export function moveArt(a: ArtMap, from: string, to: string): ArtMap {
  if (from === to || !(from in a)) return a;
  const { [from]: moved, ...rest } = a;
  return { ...rest, [to]: moved };
}

export const EMOJI_GROUPS: { name: string; items: string[] }[] = [
  { name: "Occasions", items: ["💼", "👔", "👗", "👠", "👜", "🕶️", "🧥", "🧣", "🎩", "👒", "🥻", "💍"] },
  { name: "Food & drink", items: ["🍷", "🥂", "🍸", "🍽️", "☕", "🍰", "🥐", "🍕", "🍓", "🧁"] },
  { name: "Love & mood", items: ["✨", "💖", "🌹", "💐", "💋", "❤️", "🖤", "🤍", "🔥", "🌟", "🦋", "🎀"] },
  { name: "Out & about", items: ["🏖️", "✈️", "🎓", "🎉", "🎶", "💃", "🏋️", "🧘", "👟", "🚴", "⛷️", "🏔️", "🎭", "🛍️"] },
  { name: "Nature & more", items: ["🌸", "🌿", "🌙", "☀️", "❄️", "🍂", "💎", "👑", "🪩", "🕯️", "📸", "🛋️"] },
];

/** Reads a picture file into a small JPEG data URL (long side 420 px) that is cheap to keep. */
export async function imageToDataUrl(file: Blob, maxSide = 420): Promise<string> {
  const bm = await createImageBitmap(file, { imageOrientation: "from-image" });
  const s = Math.min(1, maxSide / Math.max(bm.width, bm.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bm.width * s));
  c.height = Math.max(1, Math.round(bm.height * s));
  c.getContext("2d")!.drawImage(bm, 0, 0, c.width, c.height);
  bm.close?.();
  return c.toDataURL("image/jpeg", 0.8);
}
