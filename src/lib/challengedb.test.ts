// The version 6 upgrade and backup/restore, on an in-memory IndexedDB.
import "fake-indexeddb/auto";
import Dexie from "dexie";
import { beforeAll, describe, expect, it } from "vitest";
import { clearAllData, db } from "../db";
import { exportBackup, importBackup, parseBackup, type BackupFile } from "./backup";

const V5 = { items: "id, category, favourite, createdAt", outfits: "id, saved, createdAt", wears: "id, date, outfitId, createdAt", collections: "id, createdAt", plans: "date, outfitId", trips: "id, createdAt", events: "id, date" };
const blob = () => new Blob(["picture"], { type: "image/png" });
const rows = {
  items: { id: "i", name: "Tee", category: "top", favourite: true, createdAt: 1, image: blob(), thumb: blob() },
  outfits: { id: "o", name: "Look", saved: true, createdAt: 2, items: [{ itemId: "i", role: "top" }] },
  wears: { id: "w", date: "2026-12-01", itemIds: ["i"], createdAt: 3 },
  collections: { id: "c", name: "Mine", createdAt: 4 },
  plans: { date: "2026-12-30", outfitId: "o" },
  trips: { id: "t", name: "Trip", createdAt: 5, packed: [] },
  events: { id: "e", date: "2026-12-30", title: "Lunch" },
};

beforeAll(async () => {
  const old = new Dexie("stylemuse");
  old.version(5).stores(V5);
  for (const [table, row] of Object.entries(rows)) await old.table(table).add(row);
  old.close();
});

describe("upgrade from version 5", () => {
  it("keeps every record and adds an empty challenges table", async () => {
    await db.open();
    expect(db.verno).toBe(6);
    for (const [table, row] of Object.entries(rows)) {
      const [got] = await db.table(table).toArray();
      expect(Object.keys(got).sort()).toEqual(Object.keys(row).sort());
    }
    expect(await db.challenges.count()).toBe(0);
  });
});

const done = { date: "2026-12-28", type: "three" as const, itemIds: ["i"], outfitId: "o" };
const open = { date: "2026-12-29", type: "colour" as const, itemIds: [], colours: ["navy", "white"] as [string, string] };
const read = async (b: Blob) => parseBackup(await b.text());

describe("backup and restore", () => {
  it("round trip brings challenges back", async () => {
    await db.challenges.bulkPut([done, open]);
    const file = await read(await exportBackup());
    await clearAllData();
    expect(await db.challenges.count()).toBe(0);
    expect(await db.items.count()).toBe(0);
    await importBackup(file);
    expect(await db.challenges.toArray()).toEqual([done, open]);
    expect(await db.items.count()).toBe(1);
  });
  it("restores an older backup with no challenges, leaving the ones here", async () => {
    const { challenges: _drop, ...old } = await read(await exportBackup());
    await importBackup(old as BackupFile);
    expect(await db.challenges.count()).toBe(2);
  });
  it("never replaces a finished day with an unfinished one", async () => {
    const file = await read(await exportBackup());
    file.challenges = [{ ...done, outfitId: undefined, itemIds: [] }, { ...open, outfitId: "o" }];
    await importBackup(file);
    expect((await db.challenges.get(done.date))?.outfitId).toBe("o");
    expect((await db.challenges.get(open.date))?.outfitId).toBe("o"); // a finished one does replace an unfinished one
  });
});
