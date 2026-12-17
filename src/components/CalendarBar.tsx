import { useRef, useState } from "react";
import { clearSource, importCalendar, loadCalendarMeta, type CalendarMeta } from "../lib/calendar";
import { BUILT_IN_CLIENT_ID, effectiveClientId, syncGoogleCalendar } from "../lib/google";
import type { Settings } from "../types";
import { CalendarSetup } from "./CalendarSetup";
import { Btn } from "./ui";

const when = (m: CalendarMeta) => new Date(m.importedAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Where calendar events come from: Google (live, read-only) or an .ics file. Typed notes live on each day. */
export function CalendarBar({ settings, today, onSettings }: { settings: Settings; today: string; onSettings?: (s: Settings) => void; onOpenSettings?: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [google, setGoogle] = useState<CalendarMeta | null>(() => loadCalendarMeta("google"));
  const [ics, setIcs] = useState<CalendarMeta | null>(() => loadCalendarMeta("ics"));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const clientId = effectiveClientId(settings);
  const hasClient = clientId.length > 0;

  async function connect() {
    setMsg("");
    setBusy(true);
    try {
      const r = await syncGoogleCalendar(clientId, today);
      setGoogle(r.meta);
      setMsg(`Google Calendar synced: ${r.meta.count} event${r.meta.count === 1 ? "" : "s"} in the next 90 days.`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function loadIcs(f: File) {
    setMsg("");
    try {
      const r = await importCalendar(await f.text(), f.name, today);
      setIcs(r.meta);
      setMsg(`Imported ${r.events.length} event${r.events.length === 1 ? "" : "s"} (from ${r.seen} in the file, next 90 days).${r.notes.length ? " " + r.notes.join(" ") : ""}`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <div className="space-y-2 card p-3 text-sm" data-testid="calendar-bar">
      <div className="flex flex-wrap items-center gap-2">
        <Btn variant="ghost" onClick={connect} disabled={busy || !hasClient} title={hasClient ? "" : "Add your Google client ID in the calendar setup below first"}>
          {busy ? "Connecting…" : google ? "Refresh from Google Calendar" : "Connect Google Calendar"}
        </Btn>
        {google && (
          <>
            <span className="text-xs text-stone-600" data-testid="google-status">
              {google.count} events from Google, synced {when(google)}
            </span>
            <Btn
              variant="ghost"
              onClick={async () => {
                await clearSource("google");
                setGoogle(null);
                setMsg("Google events removed.");
              }}
            >
              Remove Google events
            </Btn>
          </>
        )}
      </div>
      {BUILT_IN_CLIENT_ID && (
        <p className="text-xs text-stone-500" data-testid="google-signin-help">
          Press Connect, choose your Google account and allow "view events" (read-only). If Google says it hasn't verified this app, press Advanced, then "Go to … (unsafe)". That's normal for a private app. If it says you don't have access, ask the app owner to add your email.
        </p>
      )}
      {!hasClient && (
        <p className="text-xs text-stone-500" data-testid="google-needs-id">
          To use Google Calendar, add your own Google client ID in the calendar setup below (the steps are there). Or just type what's on under each day.
        </p>
      )}
      {onSettings && <CalendarSetup settings={settings} onChange={onSettings} />}
      <p className="text-xs text-stone-500">
        Read-only, primary calendar, next 90 days. Nothing is stored on Google's side. Press refresh to pick up changes. When you press "Style this day", that day's event titles and places are sent to Gemini.
      </p>
      <details className="text-xs text-stone-600" data-testid="ics-advanced">
        <summary className="cursor-pointer">Advanced: import a calendar file (.ics) instead</summary>
        <div className="mt-2 space-y-1">
          <p>Only useful if you can export an .ics file from your calendar app on this device (Google Calendar on a computer: Settings → Import &amp; export → Export). It's a one-time copy; import again to refresh.</p>
          <input
            ref={file}
            type="file"
            accept=".ics,text/calendar"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void loadIcs(f);
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Btn variant="ghost" onClick={() => file.current?.click()}>
              {ics ? "Refresh .ics file" : "Choose .ics file"}
            </Btn>
            {ics && (
              <>
                <span data-testid="calendar-status">
                  {ics.count} events from {ics.label}, imported {when(ics)}
                </span>
                <Btn
                  variant="ghost"
                  onClick={async () => {
                    await clearSource("ics");
                    setIcs(null);
                    setMsg("Calendar file events removed.");
                  }}
                >
                  Remove file events
                </Btn>
              </>
            )}
          </div>
        </div>
      </details>
      {msg && (
        <p className="text-xs text-stone-700" data-testid="calendar-msg">
          {msg}
        </p>
      )}
    </div>
  );
}
