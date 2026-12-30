import { db } from "../db";
import type { CalEvent } from "./ics";
import type { Challenge, Collection, Outfit, PlanDay, Trip, WardrobeItem, WearLog } from "../types";
import { base64ToBlob, blobToBase64 } from "./image";

type PackedItem = Omit<WardrobeItem, "image" | "thumb" | "original"> & {
  image: string;
  thumb: string;
  imageType: string;
  thumbType: string;
  original?: string; // only when the backup was made with originals
  originalType?: string;
};

export interface BackupFile {
  app: "stylemuse";
  version: 1;
  exportedAt: string;
  items: PackedItem[];
  outfits: Outfit[];
  wears?: WearLog[]; // absent in backups made before wear history existed
  collections?: Collection[]; // absent in backups made before collections existed
  plans?: PlanDay[];
  trips?: Trip[];
  events?: CalEvent[];
  challenges?: Challenge[]; // absent in backups made before the Daily Challenge
}

export async function exportBackup(opts: { includeOriginals?: boolean } = {}): Promise<Blob> {
  const items = await db.items.toArray();
  const packed: PackedItem[] = [];
  for (const { original, ...it } of items) {
    packed.push({
      ...it,
      ...(opts.includeOriginals && original ? { original: await blobToBase64(original), originalType: original.type || "image/jpeg" } : {}),
      image: await blobToBase64(it.image),
      thumb: await blobToBase64(it.thumb),
      imageType: it.image.type || "image/webp",
      thumbType: it.thumb.type || "image/webp",
    });
  }
  const file: BackupFile = {
    app: "stylemuse",
    version: 1,
    exportedAt: new Date().toISOString(),
    items: packed,
    outfits: await db.outfits.toArray(),
    wears: await db.wears.toArray(),
    collections: await db.collections.toArray(),
    plans: await db.plans.toArray(),
    trips: await db.trips.toArray(),
    events: await db.events.toArray(),
    challenges: await db.challenges.toArray(),
  };
  return new Blob([JSON.stringify(file)], { type: "application/json" });
}

export function parseBackup(text: string): BackupFile {
  const j = JSON.parse(text);
  if (j?.app !== "stylemuse" || !Array.isArray(j.items) || !Array.isArray(j.outfits)) {
    throw new Error("This doesn't look like a StyleMuse backup file.");
  }
  return j as BackupFile;
}

export async function importBackup(file: BackupFile): Promise<{ items: number; outfits: number }> {
  const items: WardrobeItem[] = file.items.map(({ original, originalType, ...p }) => ({
    ...p,
    image: base64ToBlob(p.image, p.imageType),
    thumb: base64ToBlob(p.thumb, p.thumbType),
    ...(original ? { original: base64ToBlob(original, originalType || "image/jpeg") } : {}),
  }));
  const wears = Array.isArray(file.wears) ? file.wears : [];
  const collections = Array.isArray(file.collections) ? file.collections : [];
  const plans = Array.isArray(file.plans) ? file.plans : [];
  const trips = Array.isArray(file.trips) ? file.trips : [];
  const events = Array.isArray(file.events) ? file.events : [];
  const challenges = Array.isArray(file.challenges) ? file.challenges : [];
  await db.transaction("rw", [db.items, db.outfits, db.wears, db.collections, db.plans, db.trips, db.events, db.challenges], async () => {
    await db.items.bulkPut(items);
    await db.outfits.bulkPut(file.outfits);
    await db.wears.bulkPut(wears);
    await db.collections.bulkPut(collections);
    await db.plans.bulkPut(plans);
    await db.trips.bulkPut(trips);
    await db.events.bulkPut(events);
    // a day finished here is never turned back into an unfinished one
    for (const c of challenges) {
      if (!c.outfitId && (await db.challenges.get(c.date))?.outfitId) continue;
      await db.challenges.put(c);
    }
  });
  return { items: items.length, outfits: file.outfits.length };
}
