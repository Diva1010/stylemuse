import { db, uid } from "../db";
import { parseIcs, type CalEvent, type IcsResult } from "./ics";
import { addDays } from "./plan";
import { localDate } from "./wear";

export type CalSource = "ics" | "google" | "manual";
export const IMPORT_DAYS = 90;
const KEY = (s: CalSource) => `stylemuse.calendar.${s}`;
const OLD_KEY = "stylemuse.calendar"; // v0.11 stored a single .ics record here

export interface CalendarMeta {
  label: string; // file name, or the Google account's calendar
  importedAt: number;
  count: number;
  from: string;
  to: string;
}

export const sourceOf = (e: CalEvent): CalSource => e.source ?? "ics";

export function loadCalendarMeta(source: CalSource): CalendarMeta | null {
  try {
    let raw = localStorage.getItem(KEY(source));
    if (!raw && source === "ics") raw = localStorage.getItem(OLD_KEY);
    const j = raw ? JSON.parse(raw) : null;
    if (j && typeof j.count === "number") return { label: String(j.label ?? j.fileName ?? "calendar"), importedAt: Number(j.importedAt) || 0, count: j.count, from: String(j.from ?? ""), to: String(j.to ?? "") };
  } catch {
    /* ignore */
  }
  return null;
}

function saveMeta(source: CalSource, meta: CalendarMeta) {
  try {
    localStorage.setItem(KEY(source), JSON.stringify(meta));
    if (source === "ics") localStorage.removeItem(OLD_KEY);
  } catch {
    /* ignore */
  }
}

export function clearCalendarMeta() {
  try {
    for (const s of ["ics", "google", "manual"] as const) localStorage.removeItem(KEY(s));
    localStorage.removeItem(OLD_KEY);
  } catch {
    /* ignore */
  }
}

export const importWindow = (today = localDate()) => ({ from: today, to: addDays(today, IMPORT_DAYS) });

/** Replaces the events that came from this source with `events`. Other sources and typed-in notes are left alone. */
export async function replaceSource(source: CalSource, events: CalEvent[], label: string, today = localDate()): Promise<CalendarMeta> {
  const tagged = events.map((e) => ({ ...e, source }));
  await db.transaction("rw", db.events, async () => {
    const old = (await db.events.toArray()).filter((e) => sourceOf(e) === source).map((e) => e.id);
    await db.events.bulkDelete(old);
    await db.events.bulkPut(tagged);
  });
  const { from, to } = importWindow(today);
  const meta: CalendarMeta = { label, importedAt: Date.now(), count: tagged.length, from, to };
  saveMeta(source, meta);
  return meta;
}

/** Imports an .ics file. Importing again refreshes the previous file's events. */
export async function importCalendar(text: string, fileName: string, today = localDate()): Promise<IcsResult & { meta: CalendarMeta }> {
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error("That doesn't look like a calendar (.ics) file.");
  const res = parseIcs(text, importWindow(today));
  const meta = await replaceSource("ics", res.events, fileName, today);
  return { ...res, meta };
}

export async function clearSource(source: "ics" | "google"): Promise<void> {
  const ids = (await db.events.toArray()).filter((e) => sourceOf(e) === source).map((e) => e.id);
  await db.events.bulkDelete(ids);
  try {
    localStorage.removeItem(KEY(source));
    if (source === "ics") localStorage.removeItem(OLD_KEY);
  } catch {
    /* ignore */
  }
}

/** A note typed for one day ("client dinner 7pm"). Returns false for empty text. */
export async function addNote(date: string, text: string): Promise<boolean> {
  const title = text.trim().replace(/\s+/g, " ").slice(0, 120);
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  await db.events.add({ id: `m-${uid()}`, date, title, allDay: false, location: "", source: "manual" });
  return true;
}

export async function deleteEvent(id: string): Promise<void> {
  await db.events.delete(id);
}

export const eventsByDate = (events: CalEvent[]): Map<string, CalEvent[]> => {
  const m = new Map<string, CalEvent[]>();
  for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
  // timed events by time, then all-day and notes
  for (const [k, v] of m) m.set(k, [...v].sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99") || a.title.localeCompare(b.title)));
  return m;
};
