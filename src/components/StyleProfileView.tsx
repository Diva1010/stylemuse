import { COMFORT_RULES, normaliseProfile, preferenceText } from "../lib/profile";
import { toggleComfort } from "../lib/profile";
import { LENSES, STYLE_PRESETS, type Settings } from "../types";
import { Chip, Field, inputCls } from "./ui";

/** My Style Profile: the fashion preferences that are sent with every styling request. */
export function StyleProfileView({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const profile = normaliseProfile(settings.profile);
  const setProfile = (patch: Partial<typeof profile>) => onChange({ ...settings, profile: { ...profile, ...patch } });
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  return (
    <section className="max-w-xl space-y-4">
      <div className="hidden md:block">
        <h2 className="font-display text-[1.7rem] leading-tight">My Style Profile</h2>
      </div>
      <p className="text-sm text-stone-500">Help your AI stylist understand your personal taste. It is sent with every styling request.</p>
      <div className="space-y-2 card p-3" data-testid="profile-lens">
        <p className="font-display text-xl">Trends for</p>
        <p className="text-xs text-stone-500">Which fashion the Trending now cards on Home come from. Trends never depend on what you own, only on this and the weather. Optional, and used for nothing else.</p>
        <div className="flex flex-wrap gap-1.5">
          {LENSES.map((l) => (
            <Chip key={l.id} active={(profile.lens ?? "all") === l.id} onClick={() => setProfile({ lens: l.id })}>
              {l.label}
            </Chip>
          ))}
        </div>
        <p className="text-xs text-stone-500" data-testid="lens-hint">{LENSES.find((l) => l.id === (profile.lens ?? "all"))?.hint}</p>
      </div>
      <div className="space-y-3 card p-3" data-testid="profile">
        <p className="font-display text-xl">Your aesthetics, colours and fit</p>
        <div>
          <p className="mb-1 text-sm text-stone-600">Favourite aesthetics</p>
          <div className="flex flex-wrap gap-1.5">
            {STYLE_PRESETS.map((a) => (
              <Chip
                key={a}
                active={profile.aesthetics.includes(a)}
                onClick={() => setProfile({ aesthetics: profile.aesthetics.includes(a) ? profile.aesthetics.filter((x) => x !== a) : [...profile.aesthetics, a] })}
              >
                {a}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Colours you love">
            <input id="pf-like" className={inputCls} value={profile.likeColours} onChange={(e) => setProfile({ likeColours: e.target.value })} placeholder="e.g. cream, navy, olive" />
          </Field>
          <Field label="Colours to avoid">
            <input id="pf-avoid" className={inputCls} value={profile.avoidColours} onChange={(e) => setProfile({ avoidColours: e.target.value })} placeholder="e.g. orange, neon" />
          </Field>
        </div>
        <div>
          <p className="mb-1 text-sm text-stone-600">Comfort and fit</p>
          <div className="flex flex-wrap gap-1.5">
            {COMFORT_RULES.map((r) => (
              <Chip key={r.key} active={profile.comfort.includes(r.key)} onClick={() => setProfile({ comfort: toggleComfort(profile.comfort, r.key) })}>
                {r.label}
              </Chip>
            ))}
          </div>
        </div>
        <Field label="Shopping budget (used by Gaps)">
          <input id="pf-budget" className={inputCls} value={profile.budget} onChange={(e) => setProfile({ budget: e.target.value })} placeholder="e.g. under $80 per piece" />
        </Field>
        <p className="text-xs text-stone-500" data-testid="profile-preview">
          What the stylist sees: {preferenceText(settings) || "nothing yet"}
        </p>
      </div>
      <Field label="Anything else (free text)">
        <textarea
          className={inputCls}
          rows={3}
          value={settings.preferences}
          onChange={(e) => set("preferences", e.target.value)}
          placeholder="e.g. no heels, prefer trousers over skirts, avoid orange, I run cold"
        />
      </Field>
    </section>
  );
}
