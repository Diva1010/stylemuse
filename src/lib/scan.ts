import { z } from "zod";
import { generateJson, type GeminiConfig } from "./gemini";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Detected {
  label: string;
  rect: Rect; // pixels
}

const MIN_SIDE = 0.04; // a box thinner than 4% of the photo is noise
const MAX_PIECES = 12;
const rawBox = z.object({ label: z.string().catch(""), box_2d: z.array(z.coerce.number()).length(4) });
const rawResponse = z.object({ items: z.array(z.unknown()) });

export const buildScanPrompt = () =>
  `GARMENT DETECTION. This photo may show several separate clothing pieces, shoes or accessories laid out or hung up. Find each distinct piece (one box per piece; a matching set worn together counts as separate pieces). Ignore people's faces, hangers, furniture and the background.
For each piece return a short label and its bounding box as [ymin, xmin, ymax, xmax] with every value an integer from 0 to 1000 (fractions of the image height and width).
Return JSON only: {"items":[{"label":"white shirt","box_2d":[ymin,xmin,ymax,xmax]}]}. If the photo shows a single piece, return one item.`;

const iou = (a: number[], b: number[]) => {
  const [ay0, ax0, ay1, ax1] = a;
  const [by0, bx0, by1, bx1] = b;
  const iw = Math.max(0, Math.min(ax1, bx1) - Math.max(ax0, bx0));
  const ih = Math.max(0, Math.min(ay1, by1) - Math.max(ay0, by0));
  const inter = iw * ih;
  const uni = (ax1 - ax0) * (ay1 - ay0) + (bx1 - bx0) * (by1 - by0) - inter;
  return uni > 0 ? inter / uni : 0;
};

/** One 0..1000 box [ymin,xmin,ymax,xmax] from model output: clamped, corners fixed; null if unusable or too thin. */
export function normaliseBox(raw: unknown): [number, number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const n = raw.map((v) => (typeof v === "number" || typeof v === "string" ? Number(v) : NaN));
  if (!n.every(Number.isFinite)) return null;
  const [y0, x0, y1, x1] = [Math.min(n[0], n[2]), Math.min(n[1], n[3]), Math.max(n[0], n[2]), Math.max(n[1], n[3])];
  const box: [number, number, number, number] = [Math.max(0, y0), Math.max(0, x0), Math.min(1000, y1), Math.min(1000, x1)];
  if ((box[2] - box[0]) / 1000 < MIN_SIDE || (box[3] - box[1]) / 1000 < MIN_SIDE) return null;
  return box;
}

/** Validates what the model returned: clamps to the image, drops degenerate and duplicate boxes, caps the count, orders left-to-right/top-to-bottom. */
export function parseDetections(json: unknown): { label: string; box: [number, number, number, number] }[] {
  const r = rawResponse.safeParse(json);
  if (!r.success) return [];
  const kept: { label: string; box: [number, number, number, number] }[] = [];
  for (const entry of r.data.items) {
    const b = rawBox.safeParse(entry);
    if (!b.success) continue;
    let [y0, x0, y1, x1] = b.data.box_2d;
    if (![y0, x0, y1, x1].every(Number.isFinite)) continue;
    [y0, y1] = [Math.min(y0, y1), Math.max(y0, y1)];
    [x0, x1] = [Math.min(x0, x1), Math.max(x0, x1)];
    const box: [number, number, number, number] = [Math.max(0, y0), Math.max(0, x0), Math.min(1000, y1), Math.min(1000, x1)];
    if ((box[2] - box[0]) / 1000 < MIN_SIDE || (box[3] - box[1]) / 1000 < MIN_SIDE) continue;
    if (kept.some((k) => iou(k.box, box) > 0.7)) continue;
    kept.push({ label: b.data.label.trim().slice(0, 40), box });
    if (kept.length >= MAX_PIECES) break;
  }
  // reading order: rows of roughly equal height first, then left to right
  return kept.sort((a, b) => Math.round(a.box[0] / 150) - Math.round(b.box[0] / 150) || a.box[1] - b.box[1]);
}

/** Normalised 0..1000 box -> pixel rectangle with a little breathing room, kept inside the image. */
export function boxToRect(box: [number, number, number, number], width: number, height: number, pad = 0.03): Rect {
  const [y0, x0, y1, x1] = box;
  const px = (x1 - x0) * pad;
  const py = (y1 - y0) * pad;
  const left = Math.max(0, Math.floor(((x0 - px) / 1000) * width));
  const top = Math.max(0, Math.floor(((y0 - py) / 1000) * height));
  const right = Math.min(width, Math.ceil(((x1 + px) / 1000) * width));
  const bottom = Math.min(height, Math.ceil(((y1 + py) / 1000) * height));
  return { x: left, y: top, w: Math.max(1, right - left), h: Math.max(1, bottom - top) };
}

export async function detectGarments(
  cfg: GeminiConfig,
  base64Jpeg: string,
  width: number,
  height: number,
  fetchImpl?: typeof fetch,
): Promise<Detected[]> {
  const json = await generateJson(cfg, [{ text: buildScanPrompt() }, { inline_data: { mime_type: "image/jpeg", data: base64Jpeg } }], {
    fetchImpl,
    temperature: 0.1,
  });
  return parseDetections(json).map((d) => ({ label: d.label, rect: boxToRect(d.box, width, height) }));
}
