import { db } from "../db";
import { uid } from "./util";
import type { Collection, Outfit } from "../types";

export const inCollection = (o: Outfit, id: string) => !!o.collectionIds?.includes(id);

export function toggleCollection(o: Outfit, id: string): string[] {
  const cur = o.collectionIds ?? [];
  return cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
}

/** Looks in a collection; "all" = every look. Unknown/deleted collection ids never match anything. */
export function filterByCollection(looks: Outfit[], id: string): Outfit[] {
  return id === "all" ? looks : looks.filter((o) => inCollection(o, id));
}

export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, 40);
}

export function nameTaken(name: string, all: Collection[], exceptId?: string): boolean {
  const n = cleanName(name).toLowerCase();
  return all.some((c) => c.id !== exceptId && c.name.toLowerCase() === n);
}

export async function createCollection(name: string): Promise<Collection | null> {
  const n = cleanName(name);
  if (!n || nameTaken(n, await db.collections.toArray())) return null;
  const c: Collection = { id: uid(), name: n, createdAt: Date.now() };
  await db.collections.add(c);
  return c;
}

export async function renameCollection(id: string, name: string): Promise<boolean> {
  const n = cleanName(name);
  if (!n || nameTaken(n, await db.collections.toArray(), id)) return false;
  await db.collections.update(id, { name: n });
  return true;
}

/** Deletes the collection only; the looks stay saved. */
export async function deleteCollection(id: string): Promise<void> {
  await db.transaction("rw", db.collections, db.outfits, async () => {
    await db.collections.delete(id);
    await db.outfits.toCollection().modify((o) => {
      if (o.collectionIds?.includes(id)) o.collectionIds = o.collectionIds.filter((x) => x !== id);
    });
  });
}
