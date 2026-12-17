import { db, uid } from "../db";
import type { Settings, WardrobeItem } from "../types";
import { dominantColours, dominantColoursIgnoringBackdrop } from "./colour";
import { classifyBatch, type ClassifyInput } from "./classify";
import { removeBackground } from "./bgremoval";
import { applyGains, lightingGains, measureBackdrop, refineAlpha } from "./lighting";
import {
  canvasFromBitmap,
  canvasToJpegBase64OnWhite,
  loadBitmap,
  scaleCanvas,
  toBlob,
  trimTransparent,
} from "./image";

/** Longest side of a kept original, in pixels. */
export const ORIGINAL_MAX = 1600;
/** Photos are worked on at this size, and the stored picture / tile thumbnail are this big (longest side). */
export const WORK_MAX = 1600;
export const IMAGE_MAX = 1400;
export const THUMB_MAX = 512;

export interface Processed {
  image: Blob;
  thumb: Blob;
  colours: string[];
  classifyB64: string;
  original?: Blob;
  bgRemoved: boolean;
  bgError?: string; // why background removal failed (when it was requested but the original was kept)
}

/** Brightness/cast correction from the photo's backdrop (see lighting.ts). In place. */
function evenOutLighting(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const gains = lightingGains(measureBackdrop(img.data, canvas.width, canvas.height));
  applyGains(img.data, gains);
  ctx.putImageData(img, 0, 0);
}

/** Snaps the fuzzy edge of a cutout mask. In place. */
function cleanEdges(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  refineAlpha(img.data);
  ctx.putImageData(img, 0, 0);
}

export async function processFile(
  file: File,
  opts: { removeBg: boolean; bgModel: string; keepOriginal?: boolean; onStatus?: (m: string) => void },
): Promise<Processed> {
  const bm = await loadBitmap(file);
  let canvas = canvasFromBitmap(bm, WORK_MAX);
  const original = opts.keepOriginal ? await toBlob(canvasFromBitmap(bm, ORIGINAL_MAX), "image/jpeg", 0.88) : undefined;
  bm.close?.();
  evenOutLighting(canvas);
  let bgRemoved = false;
  let bgError: string | undefined;
  if (opts.removeBg) {
    try {
      canvas = await removeBackground(canvas, opts.bgModel, opts.onStatus);
      cleanEdges(canvas);
      canvas = trimTransparent(canvas, 20, 0.04);
      bgRemoved = true;
    } catch (e) {
      console.warn("Background removal failed, keeping original", e);
      bgError = e instanceof Error ? e.message : String(e);
      opts.onStatus?.("Background removal unavailable; keeping the original photo");
    }
  }
  canvas = scaleCanvas(canvas, IMAGE_MAX);
  const ctx = canvas.getContext("2d")!;
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const colours = bgRemoved
    ? dominantColours(px)
    : dominantColoursIgnoringBackdrop(px, canvas.width, canvas.height);
  const image = await toBlob(canvas, "image/webp", 0.92);
  const thumb = await toBlob(scaleCanvas(canvas, THUMB_MAX), "image/webp", 0.9);
  const classifyB64 = await canvasToJpegBase64OnWhite(canvas, 512);
  return { image, thumb, colours, classifyB64, original, bgRemoved, bgError };
}

export function newItemFrom(p: Processed): WardrobeItem {
  const now = Date.now();
  return {
    id: uid(),
    name: "Untitled item",
    category: "other",
    subcategory: "",
    colours: p.colours,
    pattern: "solid",
    material: "",
    fit: "",
    silhouette: "",
    styleTags: [],
    seasonTags: [],
    occasionTags: [],
    notes: "",
    brand: "",
    favourite: false,
    needsReview: true,
    image: p.image,
    thumb: p.thumb,
    ...(p.original ? { original: p.original } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

/** Classify queued items in batches of 4 images per request (saves free-tier quota). */
export async function classifyAndUpdate(
  settings: Settings,
  queue: { id: string; b64: string }[],
  onStatus: (m: string) => void,
): Promise<{ ok: number; failed: number; error?: string }> {
  let ok = 0;
  let failed = 0;
  let error: string | undefined;
  const BATCH = 4;
  for (let i = 0; i < queue.length; i += BATCH) {
    const slice = queue.slice(i, i + BATCH);
    onStatus(`Classifying ${Math.min(i + BATCH, queue.length)}/${queue.length}…`);
    const inputs: ClassifyInput[] = slice.map((q) => ({ id: q.id, base64Jpeg: q.b64 }));
    try {
      const res = await classifyBatch(
        { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs },
        inputs,
      );
      for (let j = 0; j < slice.length; j++) {
        const c = res[j];
        if (!c) {
          failed++;
          continue;
        }
        // Gemini's colours win (it can see past bad lighting); pixel colours stay if it returned none
        const { colours, ...rest } = c;
        await db.items.update(slice[j].id, { ...rest, ...(colours.length ? { colours } : {}), updatedAt: Date.now() });
        ok++;
      }
    } catch (e) {
      failed += slice.length;
      error = (e as Error).message;
      if (/quota|429|API key|not found/i.test(error)) break; // no point continuing
    }
  }
  return { ok, failed: failed + Math.max(0, queue.length - ok - failed), error };
}

/**
 * Rebuilds an item's picture from its kept original: with the background cut out, or as the full photo.
 * Name, category, colours and the rest of the details are left alone.
 */
export async function rebuildImage(
  item: WardrobeItem,
  mode: "cutout" | "full",
  bgModel: string,
  onStatus?: (m: string) => void,
): Promise<{ bgRemoved: boolean; bgError?: string }> {
  if (!item.original) throw new Error("This item has no kept original photo.");
  const p = await processFile(new File([item.original], "original.jpg", { type: item.original.type || "image/jpeg" }), {
    removeBg: mode === "cutout",
    bgModel,
    onStatus,
  });
  if (mode === "cutout" && !p.bgRemoved) throw new Error(p.bgError ?? "Background removal failed.");
  await db.items.update(item.id, { image: p.image, thumb: p.thumb, updatedAt: Date.now() });
  return { bgRemoved: p.bgRemoved, bgError: p.bgError };
}

export interface OriginalsUsage {
  count: number;
  bytes: number;
}

export async function originalsUsage(): Promise<OriginalsUsage> {
  let count = 0;
  let bytes = 0;
  await db.items.each((i) => {
    if (i.original) {
      count++;
      bytes += i.original.size;
    }
  });
  return { count, bytes };
}

export async function deleteAllOriginals(): Promise<number> {
  let n = 0;
  await db.transaction("rw", db.items, async () => {
    await db.items.toCollection().modify((i) => {
      if (i.original) {
        delete i.original;
        n++;
      }
    });
  });
  return n;
}

export const formatBytes = (b: number): string => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
