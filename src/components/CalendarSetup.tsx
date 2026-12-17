import { BUILT_IN_CLIENT_ID } from "../lib/google";
import type { Settings } from "../types";
import { Field, inputCls } from "./ui";

/** Google Calendar client ID and the one-time setup steps. Lives in Plan, next to the calendar connection. */
export function CalendarSetup({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  return (
      <div className="space-y-2 card p-3" data-testid="google-setup">
      <p className="text-sm font-medium text-stone-700">Google Calendar (optional)</p>
      {BUILT_IN_CLIENT_ID ? (
        <details className="text-xs text-stone-600" data-testid="own-client-details">
          <summary className="cursor-pointer">Connect works out of the box. Advanced: use your own Google client ID instead</summary>
          <div className="mt-2 space-y-2">
                    <Field label="Your Google OAuth client ID">
        <input id="google-client-id" className={inputCls} value={settings.googleClientId} onChange={(e) => set("googleClientId", e.target.value.trim())} placeholder="1234567890-abc….apps.googleusercontent.com" autoComplete="off" />
      </Field>
      <details className="text-xs text-stone-600">
        <summary className="cursor-pointer">How to get a client ID (one time, about 10 minutes, free)</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Open the Google Cloud console (console.cloud.google.com), sign in with the Google account that owns the calendar, and create a project (any name).</li>
          <li>In APIs &amp; Services → Library, search for "Google Calendar API" and press Enable.</li>
          <li>Set up the OAuth consent screen (Google may now call it "Google Auth Platform"): user type External, fill in the app name and your email, and add your own Google account as a Test user. Leave the app in Testing; you never need to publish it.</li>
          <li>Add the permission (scope) "View events on all your calendars", also shown as <code>calendar.events.readonly</code>.</li>
          <li>In Credentials → Create credentials → OAuth client ID, choose "Web application". Under Authorized JavaScript origins add this site's address: <b data-testid="google-origin">{window.location.origin}</b> (add http://localhost:4173 too if you also run it locally).</li>
          <li>Copy the Client ID it shows (it ends in .apps.googleusercontent.com) and paste it above. It is not a secret and there is no client secret to enter.</li>
        </ol>
        <p className="mt-2">
          The first time you press Connect, Google warns that the app isn't verified, because it's your own test app. Press Advanced → continue, then allow read-only calendar access. Google's menu names change now and then, so the steps may look slightly different.
        </p>
      </details>
    
          </div>
        </details>
      ) : (
        <>
                  <Field label="Your Google OAuth client ID">
        <input id="google-client-id" className={inputCls} value={settings.googleClientId} onChange={(e) => set("googleClientId", e.target.value.trim())} placeholder="1234567890-abc….apps.googleusercontent.com" autoComplete="off" />
      </Field>
      <details className="text-xs text-stone-600">
        <summary className="cursor-pointer">How to get a client ID (one time, about 10 minutes, free)</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Open the Google Cloud console (console.cloud.google.com), sign in with the Google account that owns the calendar, and create a project (any name).</li>
          <li>In APIs &amp; Services → Library, search for "Google Calendar API" and press Enable.</li>
          <li>Set up the OAuth consent screen (Google may now call it "Google Auth Platform"): user type External, fill in the app name and your email, and add your own Google account as a Test user. Leave the app in Testing; you never need to publish it.</li>
          <li>Add the permission (scope) "View events on all your calendars", also shown as <code>calendar.events.readonly</code>.</li>
          <li>In Credentials → Create credentials → OAuth client ID, choose "Web application". Under Authorized JavaScript origins add this site's address: <b data-testid="google-origin">{window.location.origin}</b> (add http://localhost:4173 too if you also run it locally).</li>
          <li>Copy the Client ID it shows (it ends in .apps.googleusercontent.com) and paste it above. It is not a secret and there is no client secret to enter.</li>
        </ol>
        <p className="mt-2">
          The first time you press Connect, Google warns that the app isn't verified, because it's your own test app. Press Advanced → continue, then allow read-only calendar access. Google's menu names change now and then, so the steps may look slightly different.
        </p>
      </details>
    
        </>
      )}
    </div>
  );
}
