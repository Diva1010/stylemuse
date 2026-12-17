// Optional read-only Google Calendar connection, straight from the browser (Google Identity Services "token model").
// Needs the user's own OAuth client ID (Settings). The access token is kept in memory only: it is never stored.

import { addDays, parseDay } from "./plan";
import { daysBetween } from "./wear";
import { replaceSource, importWindow, type CalendarMeta } from "./calendar";
import type { CalEvent } from "./ics";

/** Client ID baked in at build time (VITE_GOOGLE_CLIENT_ID); lets users connect with one click. Not a secret. */
export const BUILT_IN_CLIENT_ID: string = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_GOOGLE_CLIENT_ID ?? "").trim();
/** The client ID to use: the user's own (Settings) wins, else the built-in one. */
export function effectiveClientId(settings: { googleClientId: string }): string {
  return settings.googleClientId.trim() || BUILT_IN_CLIENT_ID;
}

export const GIS_URL = "https://accounts.google.com/gsi/client";
export const CAL_SCOPE = "https://www.googleapis.com/auth/calendar.events.readonly";
const MAX_PAGES = 4;

/* ---------- pure: Google event -> our events ---------- */

interface GItem {
  id?: string;
  status?: string;
  eventType?: string;
  summary?: string;
  location?: string;
  attendees?: { self?: boolean; responseStatus?: string }[];
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
}

const pad = (n: number) => String(n).padStart(2, "0");
const localParts = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
};

export function mapGoogleEvents(items: unknown[], win: { from: string; to: string }): CalEvent[] {
  const out: CalEvent[] = [];
  for (const raw of items) {
    const it = raw as GItem;
    if (!it || typeof it !== "object" || !it.start) continue;
    if (it.status === "cancelled") continue;
    if (it.eventType === "workingLocation") continue; // "Home" / "Office" markers are noise for outfits
    if (it.attendees?.some((a) => a.self && a.responseStatus === "declined")) continue;
    const title = (it.summary ?? "").replace(/\s+/g, " ").trim().slice(0, 80) || "(no title)";
    const location = (it.location ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    const id = it.id ?? title;
    const days: { date: string; time?: string; endTime?: string; allDay: boolean }[] = [];
    if (it.start.date) {
      const endExcl = it.end?.date && it.end.date > it.start.date ? it.end.date : addDays(it.start.date, 1);
      const n = Math.min(60, Math.max(1, daysBetween(it.start.date, endExcl)));
      for (let k = 0; k < n; k++) days.push({ date: addDays(it.start.date, k), allDay: true });
    } else if (it.start.dateTime) {
      const s = localParts(it.start.dateTime);
      const e = it.end?.dateTime ? localParts(it.end.dateTime) : null;
      if (!s) continue;
      days.push({ date: s.date, time: s.time, ...(e && e.date === s.date ? { endTime: e.time } : {}), allDay: false });
      if (e && e.date > s.date) {
        const last = e.time === "00:00" ? addDays(e.date, -1) : e.date;
        for (let d = addDays(s.date, 1); d <= last && daysBetween(s.date, d) <= 60; d = addDays(d, 1)) days.push({ date: d, allDay: true });
      }
    }
    for (const d of days) {
      if (d.date < win.from || d.date > win.to) continue;
      out.push({ id: `g|${id}|${d.date}`, date: d.date, title, ...(d.time ? { time: d.time } : {}), ...(d.endTime ? { endTime: d.endTime } : {}), allDay: d.allDay, location, source: "google" });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title));
}

/** RFC 3339 bounds for the Calendar API: start of `from` to the start of the day after `to`, in the device's time zone. */
export function timeBounds(win: { from: string; to: string }): { timeMin: string; timeMax: string } {
  const startOf = (day: string) => {
    const d = parseDay(day);
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  };
  return { timeMin: startOf(win.from), timeMax: startOf(addDays(win.to, 1)) };
}

/* ---------- Google Identity Services ---------- */

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken: (o?: { prompt?: string }) => void;
}
interface TokenInit {
  client_id: string;
  scope: string;
  callback: (r: TokenResponse) => void;
  error_callback?: (e: { type?: string; message?: string }) => void;
}
type GoogleWin = Window & { google?: { accounts?: { oauth2?: { initTokenClient: (c: TokenInit) => TokenClient } } } };

let gisLoading: Promise<void> | null = null;
export function loadGis(): Promise<void> {
  if ((window as GoogleWin).google?.accounts?.oauth2) return Promise.resolve();
  gisLoading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GIS_URL;
    s.async = true;
    s.onload = () => ((window as GoogleWin).google?.accounts?.oauth2 ? resolve() : reject(new Error("Google sign-in loaded but isn't available.")));
    s.onerror = () => {
      gisLoading = null;
      reject(new Error("Couldn't load Google sign-in (offline, or blocked by a content blocker?)."));
    };
    document.head.appendChild(s);
  });
  return gisLoading;
}

let cached: { value: string; expires: number; clientId: string } | null = null;
export const forgetGoogleToken = () => {
  cached = null;
};

export const friendlyAuthError = (code: string): string =>
  code === "popup_closed" || code === "access_denied"
    ? "Google sign-in was closed or declined. If you did sign in, your Google account may not be on this app's tester list: ask whoever set the app up to add your email."
    : code === "popup_failed_to_open"
      ? "The browser blocked the Google sign-in window. Allow pop-ups for this site and try again."
      : code === "invalid_client" || code === "idpiframe_initialization_failed"
        ? "Google doesn't accept this client ID for this website. Check the client ID and that this site's address is listed under Authorized JavaScript origins."
        : `Google sign-in failed (${code}).`;

export async function getGoogleToken(clientId: string, now = Date.now()): Promise<string> {
  if (cached && cached.clientId === clientId && cached.expires > now + 60_000) return cached.value;
  await loadGis();
  return new Promise<string>((resolve, reject) => {
    const client = (window as GoogleWin).google!.accounts!.oauth2!.initTokenClient({
      client_id: clientId,
      scope: CAL_SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(friendlyAuthError(r.error ?? "no_token")));
        cached = { clientId, value: r.access_token, expires: now + (Number(r.expires_in) || 3600) * 1000 };
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(friendlyAuthError(e?.type ?? "unknown"))),
    });
    client.requestAccessToken({ prompt: "" });
  });
}

/* ---------- Calendar API ---------- */

export async function fetchGoogleItems(token: string, win: { from: string; to: string }, fetchImpl: typeof fetch = fetch): Promise<unknown[]> {
  const { timeMin, timeMax } = timeBounds(win);
  const items: unknown[] = [];
  let pageToken = "";
  for (let page = 0; page < MAX_PAGES; page++) {
    const q = new URLSearchParams({ timeMin, timeMax, singleEvents: "true", orderBy: "startTime", maxResults: "250", ...(pageToken ? { pageToken } : {}) });
    const res = await fetchImpl(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      forgetGoogleToken();
      throw new Error("Google sign-in expired. Press Connect again.");
    }
    if (!res.ok) {
      let detail = "";
      try {
        detail = (await res.json())?.error?.message ?? "";
      } catch {
        /* ignore */
      }
      throw new Error(res.status === 403 ? `Google refused (403). Is the Google Calendar API enabled for your project, and the calendar permission approved? ${detail}` : `Google Calendar error ${res.status}. ${detail}`);
    }
    const j = await res.json();
    items.push(...(Array.isArray(j?.items) ? j.items : []));
    pageToken = typeof j?.nextPageToken === "string" ? j.nextPageToken : "";
    if (!pageToken) break;
  }
  return items;
}

/** Signs in (a Google pop-up the first time), reads the next 90 days of the primary calendar, and replaces the previously synced events. */
export async function syncGoogleCalendar(clientId: string, today?: string, fetchImpl?: typeof fetch): Promise<{ meta: CalendarMeta; seen: number }> {
  if (!clientId.trim()) throw new Error("Add your Google client ID in Settings first.");
  const win = importWindow(today);
  const token = await getGoogleToken(clientId.trim());
  const items = await fetchGoogleItems(token, win, fetchImpl);
  const events = mapGoogleEvents(items, win);
  const meta = await replaceSource("google", events, "Google Calendar (primary)", today);
  return { meta, seen: items.length };
}
