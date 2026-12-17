import type { Outfit, WardrobeItem } from "../types";

export interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoardLayout {
  width: number;
  height: number;
  headerH: number;
  tiles: TileRect[]; // one per item, reading order
  captionH: number;
}

const WIDTH = 1080;
const MARGIN = 48;
const GAP = 24;
const HEADER = 150;
const FOOTER = 70;
const CAPTION = 44;

/** Columns for n tiles: 1-2 pieces side by side, up to 4 in 2x2, otherwise 3 across. */
export const boardColumns = (n: number) => (n <= 2 ? Math.max(1, n) : n <= 4 ? 2 : 3);

/** Pure geometry, so it can be tested without a canvas. Tiles are 3:4 portrait; the last row is centred. */
export function boardLayout(count: number): BoardLayout {
  const n = Math.max(1, count);
  const cols = boardColumns(n);
  const rows = Math.ceil(n / cols);
  const tileW = Math.floor((WIDTH - 2 * MARGIN - (cols - 1) * GAP) / cols);
  const imgH = Math.round((tileW * 4) / 3);
  const tileH = imgH + CAPTION;
  const tiles: TileRect[] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols);
    const inRow = r === rows - 1 ? n - r * cols : cols;
    const rowW = inRow * tileW + (inRow - 1) * GAP;
    const x0 = Math.round((WIDTH - rowW) / 2);
    tiles.push({ x: x0 + (i - r * cols) * (tileW + GAP), y: HEADER + r * (tileH + GAP), w: tileW, h: imgH });
  }
  return { width: WIDTH, height: HEADER + rows * tileH + (rows - 1) * GAP + FOOTER, headerH: HEADER, tiles, captionH: CAPTION };
}

const HERO_ORDER = ["dress", "outerwear", "top", "bottom"];

/**
 * Magazine-spread geometry for one look (fractions 0..1 of the board). One hero garment fills the left side; the other
 * pieces are smaller frames stacked down the right. The hero is the dress, else the coat, else the top. Rects follow the
 * order of `roles`; `hero` is the index of the big one.
 */
export function magazineLayout(roles: string[]): { rects: TileRect[]; hero: number } {
  const M = 0.04;
  const G = 0.025;
  const n = roles.length;
  const rects: TileRect[] = roles.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
  if (n === 0) return { rects, hero: -1 };
  let hero = 0;
  for (const r of HERO_ORDER) {
    const i = roles.indexOf(r);
    if (i >= 0) {
      hero = i;
      break;
    }
  }
  if (n === 1) {
    rects[0] = { x: 0.1, y: 0.06, w: 0.8, h: 0.88 };
    return { rects, hero };
  }
  const heroW = 0.6;
  rects[hero] = { x: M, y: M, w: heroW, h: 1 - 2 * M };
  const rest = roles.map((_, i) => i).filter((i) => i !== hero);
  const x = M + heroW + G;
  const w = 1 - M - x;
  const h = (1 - 2 * M - (rest.length - 1) * G) / rest.length;
  rest.forEach((k, j) => (rects[k] = { x, y: M + j * (h + G), w, h }));
  return { rects, hero };
}

const ROLE_ORDER = ["outerwear", "top", "dress", "bottom", "shoes", "bag", "jewellery", "belt", "scarf", "accessory", "other"];
const rank = (role: string) => {
  const i = ROLE_ORDER.indexOf(role);
  return i < 0 ? ROLE_ORDER.length : i;
};

/** Items in the order they appear on the look card, skipping pieces that no longer exist. */
export function boardItems(outfit: Pick<Outfit, "items">, byId: Map<string, WardrobeItem>): WardrobeItem[] {
  return [...outfit.items]
    .sort((a, b) => rank(a.role) - rank(b.role))
    .map((r) => byId.get(r.itemId))
    .filter((i): i is WardrobeItem => !!i);
}

export function boardFileName(outfit: Outfit): string {
  const slug = outfit.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `stylemuse-${slug || "look"}.png`;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

/** Draws the look as one shareable collage: title, aesthetic/occasion, then the real cutouts arranged together. */
export async function renderBoard(outfit: Outfit, byId: Map<string, WardrobeItem>): Promise<HTMLCanvasElement> {
  const items = boardItems(outfit, byId);
  const W = 1080;
  const top = 150;
  const boardH = Math.round(W * 1.25);
  const c = document.createElement("canvas");
  c.width = W;
  c.height = top + boardH + 70;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#faf9f6";
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = "#1c1917";
  ctx.textAlign = "left";
  ctx.font = "600 54px Georgia, 'Times New Roman', serif";
  ctx.fillText(fitText(ctx, outfit.name, W - 2 * MARGIN), MARGIN, 82);
  ctx.fillStyle = "#78716c";
  ctx.font = "28px system-ui, sans-serif";
  const sub = [outfit.aesthetic, outfit.occasion].filter(Boolean).join(" · ");
  if (sub) ctx.fillText(fitText(ctx, sub, W - 2 * MARGIN), MARGIN, 124);

  const grad = ctx.createLinearGradient(MARGIN, top, W - MARGIN, top + boardH);
  grad.addColorStop(0, "#fbeef0");
  grad.addColorStop(1, "#ece6f6");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(MARGIN, top, W - 2 * MARGIN, boardH, 28);
  ctx.fill();

  const bw = W - 2 * MARGIN;
  const { rects, hero } = magazineLayout(items.map((i) => roleOf(outfit, i.id)));
  for (let i = 0; i < items.length; i++) {
    const t = rects[i];
    const bx = MARGIN + t.x * bw;
    const by = top + t.y * boardH;
    const bwid = t.w * bw;
    const bh = t.h * boardH;
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.beginPath();
    ctx.roundRect(bx, by, bwid, bh, 24);
    ctx.fill();
    try {
      const bm = await createImageBitmap(items[i].image);
      const pad = i === hero ? 18 : 12;
      const s = Math.min((bwid - 2 * pad) / bm.width, (bh - 2 * pad) / bm.height);
      const w = bm.width * s;
      const h = bm.height * s;
      ctx.save();
      ctx.shadowColor = "rgba(60,40,80,0.18)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.drawImage(bm, bx + (bwid - w) / 2, by + (bh - h) / 2, w, h);
      ctx.restore();
      bm.close?.();
    } catch {
      /* an undecodable image leaves a gap rather than failing the whole export */
    }
  }
  ctx.fillStyle = "#a8a29e";
  ctx.textAlign = "right";
  ctx.font = "22px system-ui, sans-serif";
  ctx.fillText("StyleMuse", W - MARGIN, c.height - 28);
  return c;
}

/** The role an item plays in a look (falls back to its own category). */
export function roleOf(outfit: Pick<Outfit, "items">, itemId: string): string {
  return outfit.items.find((r) => r.itemId === itemId)?.role ?? "other";
}

/** Saves the board as a PNG; on phones that support it, opens the share sheet instead. */
export async function exportBoard(outfit: Outfit, byId: Map<string, WardrobeItem>): Promise<"shared" | "downloaded"> {
  const canvas = await renderBoard(outfit, byId);
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't create the image."))), "image/png"));
  const name = boardFileName(outfit);
  const file = new File([blob], name, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: outfit.name });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "shared"; // user closed the sheet: nothing more to do
      /* any other share failure: fall through to a normal download */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}


/** A throw-away look made from piece ids (trip days, worn logs) so it can be drawn as a board. Roles come from each piece's category. */
export function pseudoOutfit(itemIds: string[], byId: Map<string, WardrobeItem>): Pick<Outfit, "items"> {
  return {
    items: [...new Set(itemIds)]
      .map((id) => byId.get(id))
      .filter((i): i is WardrobeItem => !!i)
      .map((i) => ({ itemId: i.id, role: i.category === "accessory" ? i.subcategory || "accessory" : i.category })),
  };
}
