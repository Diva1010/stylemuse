import Dexie, { type EntityTable } from "dexie";
import type { CalEvent } from "./lib/ics";
import type { Collection, Outfit, PlanDay, Trip, Settings, WardrobeItem, WearLog } from "./types";
import { DEFAULT_SETTINGS } from "./types";
import { normaliseProfile } from "./lib/profile";

class StyleMuseDB extends Dexie {
  items!: EntityTable<WardrobeItem, "id">;
  outfits!: EntityTable<Outfit, "id">;
  wears!: EntityTable<WearLog, "id">;
  collections!: EntityTable<Collection, "id">;
  plans!: EntityTable<PlanDay, "date">;
  trips!: EntityTable<Trip, "id">;
  events!: EntityTable<CalEvent, "id">;

  constructor() {
    super("stylemuse");
    this.version(1).stores({
      items: "id, category, favourite, createdAt",
      outfits: "id, saved, createdAt",
    });
    this.version(2).stores({
      items: "id, category, favourite, createdAt",
      outfits: "id, saved, createdAt",
      wears: "id, date, outfitId, createdAt",
    });
    this.version(3).stores({
      items: "id, category, favourite, createdAt",
      outfits: "id, saved, createdAt",
      wears: "id, date, outfitId, createdAt",
      collections: "id, createdAt",
    });
    this.version(4).stores({
      items: "id, category, favourite, createdAt",
      outfits: "id, saved, createdAt",
      wears: "id, date, outfitId, createdAt",
      collections: "id, createdAt",
      plans: "date, outfitId",
      trips: "id, createdAt",
    });
    this.version(5).stores({
      items: "id, category, favourite, createdAt",
      outfits: "id, saved, createdAt",
      wears: "id, date, outfitId, createdAt",
      collections: "id, createdAt",
      plans: "date, outfitId",
      trips: "id, createdAt",
      events: "id, date",
    });
  }
}

export const db = new StyleMuseDB();

const SETTINGS_KEY = "stylemuse.settings";

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const stored = JSON.parse(raw);
      const s = { ...DEFAULT_SETTINGS, ...stored };
      // v0.26: wardrobe rotation became off by default; settings saved before that carried the old "soft" default
      if (!stored.rotationDefaultOff) {
        s.rotationMode = "off";
        s.rotationDefaultOff = true;
      }
      return { ...s, profile: normaliseProfile(s.profile), cityPlace: normalisePlace(s.cityPlace) };
    }
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

import { normalisePlace } from "./lib/places";
export { uid } from "./lib/util";
