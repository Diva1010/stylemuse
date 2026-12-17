// A small iCalendar (.ics) reader: enough for exports from Google Calendar, Apple Calendar and Outlook.
// Handles all-day and timed events, UTC / floating / TZID times, multi-day events, cancelled events,
// and the common recurrence rules (DAILY, WEEKLY with BYDAY, MONTHLY and YEARLY on the same date,
// INTERVAL, COUNT, UNTIL, EXDATE). Anything fancier is reported, not guessed.

import { addDays, parseDay } from "./plan";
import { daysBetween } from "./wear";

export interface CalEvent {
  id: string;
  date: string; // YYYY-MM-DD (local calendar day the event falls on)
  title: string;
  time?: string; // HH:MM start, absent for all-day
  endTime?: string;
  allDay: boolean;
  location: string;
  source?: "ics" | "google" | "manual"; // events saved before v0.11.1 have none and count as "ics"
}

export interface IcsResult {
  events: CalEvent[];
  notes: string[]; // things that couldn't be handled exactly
  seen: number; // events found in the file, before the date window
}

const MAX_EVENTS = 500;
const MAX_EXPAND_DAYS = 3650;

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

const unescapeText = (s: string) => s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();

function unfold(text: string): string[] {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

function parseLine(line: string): Prop | null {
  const colon = line.indexOf(":");
  if (colon < 1) return null;
  const head = line.slice(0, colon).split(";");
  const params: Record<string, string> = {};
  for (const p of head.slice(1)) {
    const [k, ...v] = p.split("=");
    if (k) params[k.toUpperCase()] = v.join("=").replace(/^"|"$/g, "");
  }
  return { name: head[0].toUpperCase(), params, value: line.slice(colon + 1) };
}

interface When {
  date: string;
  time?: string;
  allDay: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** DTSTART/DTEND/EXDATE value -> local calendar day and wall-clock time. UTC values are converted to the viewer's time zone. */
export function parseWhen(value: string, params: Record<string, string>): When | null {
  const v = value.trim();
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, hh, mm, , z] = m;
  if (params.VALUE === "DATE" || hh === undefined) return { date: `${y}-${mo}-${d}`, allDay: true };
  if (z) {
    const dt = new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mm));
    return { date: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`, time: `${pad(dt.getHours())}:${pad(dt.getMinutes())}`, allDay: false };
  }
  return { date: `${y}-${mo}-${d}`, time: `${hh}:${mm}`, allDay: false };
}

interface Rule {
  freq: string;
  interval: number;
  count?: number;
  until?: string;
  byday: number[]; // 0 = Sunday
  unsupported: boolean;
}

const DAYS: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

function parseRule(value: string): Rule {
  const r: Rule = { freq: "", interval: 1, byday: [], unsupported: false };
  for (const part of value.split(";")) {
    const [k, v = ""] = part.split("=");
    switch (k.toUpperCase()) {
      case "FREQ":
        r.freq = v.toUpperCase();
        break;
      case "INTERVAL":
        r.interval = Math.max(1, parseInt(v, 10) || 1);
        break;
      case "COUNT":
        r.count = parseInt(v, 10) || undefined;
        break;
      case "UNTIL": {
        const w = parseWhen(v, {});
        if (w) r.until = w.date;
        break;
      }
      case "BYDAY":
        for (const d of v.split(",")) {
          if (/^[+-]?\d/.test(d)) r.unsupported = true; // "first Monday of the month"
          const code = d.replace(/^[+-]?\d+/, "").toUpperCase();
          if (code in DAYS) r.byday.push(DAYS[code]);
        }
        break;
      case "BYMONTHDAY":
      case "BYSETPOS":
      case "BYWEEKNO":
      case "BYYEARDAY":
      case "BYMONTH":
        r.unsupported = true;
        break;
    }
  }
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(r.freq)) r.unsupported = true;
  if (r.byday.length && r.freq !== "WEEKLY") r.unsupported = true;
  return r;
}

const dow = (date: string) => parseDay(date).getDay();

function occursOn(rule: Rule, start: string, day: string): boolean {
  const n = daysBetween(start, day);
  if (n < 0) return false;
  const s = parseDay(start);
  const d = parseDay(day);
  switch (rule.freq) {
    case "DAILY":
      return n % rule.interval === 0;
    case "WEEKLY": {
      const off = (dow(start) + 6) % 7; // Monday-based week of the start date
      if (Math.floor((n + off) / 7) % rule.interval !== 0) return false;
      return (rule.byday.length ? rule.byday : [dow(start)]).includes(dow(day));
    }
    case "MONTHLY":
      return d.getDate() === s.getDate() && ((d.getFullYear() - s.getFullYear()) * 12 + d.getMonth() - s.getMonth()) % rule.interval === 0;
    case "YEARLY":
      return d.getMonth() === s.getMonth() && d.getDate() === s.getDate() && (d.getFullYear() - s.getFullYear()) % rule.interval === 0;
  }
  return false;
}

/** Days an event or recurring series falls on, inside [from, to]. */
function occurrenceDays(start: string, rule: Rule | null, exdates: Set<string>, from: string, to: string, spanDays: number): string[] {
  const out: string[] = [];
  if (!rule || rule.unsupported) {
    for (let k = 0; k <= spanDays; k++) {
      const d = addDays(start, k);
      if (d >= from && d <= to) out.push(d);
    }
    return out;
  }
  let seen = 0;
  const last = to < (rule.until ?? "9999") ? to : rule.until!;
  const capDays = Math.min(daysBetween(start, last), MAX_EXPAND_DAYS);
  for (let k = 0; k <= capDays; k++) {
    const d = addDays(start, k);
    if (!occursOn(rule, start, d)) continue;
    seen++;
    if (rule.count && seen > rule.count) break;
    if (exdates.has(d)) continue;
    for (let j = 0; j <= spanDays; j++) {
      const dd = addDays(d, j);
      if (dd >= from && dd <= to) out.push(dd);
    }
  }
  return out;
}

export function parseIcs(text: string, win: { from: string; to: string }): IcsResult {
  const lines = unfold(text);
  const notes: string[] = [];
  const events: CalEvent[] = [];
  let seen = 0;
  let cur: Prop[] | null = null;
  let unsupportedRules = 0;
  let n = 0;

  const finish = (props: Prop[]) => {
    const get = (name: string) => props.find((p) => p.name === name);
    const status = get("STATUS")?.value.trim().toUpperCase();
    if (status === "CANCELLED") return;
    const ds = get("DTSTART");
    if (!ds) return;
    const start = parseWhen(ds.value, ds.params);
    if (!start) return;
    seen++;
    const de = get("DTEND");
    const end = de ? parseWhen(de.value, de.params) : null;
    let spanDays = 0;
    if (end && end.date > start.date) {
      spanDays = daysBetween(start.date, end.date);
      // an all-day DTEND is exclusive; a timed event ending exactly at midnight doesn't reach the next day either
      if (end.allDay || end.time === "00:00") spanDays -= 1;
      spanDays = Math.max(0, Math.min(spanDays, 60));
    }
    const rr = get("RRULE");
    const rule = rr ? parseRule(rr.value) : null;
    if (rule?.unsupported) unsupportedRules++;
    const ex = new Set(props.filter((p) => p.name === "EXDATE").flatMap((p) => p.value.split(",").map((v) => parseWhen(v, p.params)?.date ?? "")));
    const title = unescapeText(get("SUMMARY")?.value ?? "").slice(0, 80) || "(no title)";
    const location = unescapeText(get("LOCATION")?.value ?? "").slice(0, 80);
    for (const date of occurrenceDays(start.date, rule, ex, win.from, win.to, spanDays)) {
      if (events.length >= MAX_EVENTS) return;
      events.push({
        id: `${get("UID")?.value ?? "e"}|${date}|${start.time ?? "all"}|${n++}`,
        date,
        title,
        ...(start.time && date === start.date ? { time: start.time } : {}),
        ...(end?.time && !start.allDay && date === start.date && end.date === start.date ? { endTime: end.time } : {}),
        allDay: start.allDay || date !== start.date,
        location,
      });
    }
  };

  for (const line of lines) {
    if (/^BEGIN:VEVENT/i.test(line)) cur = [];
    else if (/^END:VEVENT/i.test(line)) {
      if (cur) finish(cur);
      cur = null;
    } else if (cur) {
      const p = parseLine(line);
      if (p) cur.push(p);
    }
  }
  if (unsupportedRules) notes.push(`${unsupportedRules} repeating event${unsupportedRules === 1 ? "" : "s"} use rules this reader can't expand (for example "first Monday of the month"); only the first date is shown.`);
  if (events.length >= MAX_EVENTS) notes.push(`Stopped at ${MAX_EVENTS} events.`);
  events.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title));
  return { events, notes, seen };
}

/** "9:00 Standup (Zoom)" lines for a day, used in the stylist prompt and the planner. */
export function eventLine(e: CalEvent): string {
  return `${e.allDay ? "all day" : e.time ?? ""}${e.allDay || e.time ? " " : ""}${e.title}${e.location ? ` (${e.location})` : ""}`.trim();
}
