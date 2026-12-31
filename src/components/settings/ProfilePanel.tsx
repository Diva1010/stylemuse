import { useState } from "react";
import { COMFORT_RULES, normaliseProfile, preferenceText, toggleComfort } from "../../lib/profile";
import { EMPTY_PROFILE, LENSES, STYLE_PRESETS, type Settings } from "../../types";
import { Box, FIELD, Pill, PRIMARY } from "./ui";

const LOVE = [["cream", "#f3ead3"], ["navy", "#1f2d50"], ["olive", "#6b6b2f"], ["blush", "#f0c9c9"]] as const;
const AVOID = [["orange", "#ff7a1a"], ["neon", "#e4f222"]] as const;

/** "cream, navy" + olive -> "cream, navy, olive"; picking one that is there takes it out. */
export function toggleWord(list: string, word: string): string {
  const words = list.split(",").map((w) => w.trim()).filter(Boolean);
  const kept = words.filter((w) => w.toLowerCase() !== word.toLowerCase());
  return (kept.length === words.length ? [...words, word] : kept).join(", ");
}

function ColourField({ id, label, value, placeholder, dots, onChange }: { id: string; label: string; value: string; placeholder: string; dots: readonly (readonly [string, string])[]; onChange: (v: string) => void }) {
  const has = (w: string) => value.toLowerCase().split(",").some((x) => x.trim() === w);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-stone-500">
        {label}
      </label>
      <div className="flex items-center gap-1.5 rounded-lg border-[1px] border-stone-300 pr-2 focus-within:border-brand" style={{ background: "#fff" }}>
        <input id={id} className="min-w-0 grow bg-transparent px-3 py-2 text-sm outline-none" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
        {dots.map(([word, hex]) => (
          <button
            key={word}
            type="button"
            aria-label={`${label}: ${has(word) ? "remove" : "add"} ${word}`}
            aria-pressed={has(word)}
            title={word}
            onClick={() => onChange(toggleWord(value, word))}
            className={`h-3.5 w-3.5 shrink-0 rounded-full ring-1 ${has(word) ? "ring-2 ring-[#5c2347] ring-offset-1" : "ring-black/15"}`}
            style={{ background: hex }}
          />
        ))}
      </div>
    </div>
  );
}

/** My Style Profile: the fashion preferences that are sent with every styling request. Every change is saved as it is made. */
export function ProfilePanel({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const [note, setNote] = useState("");
  const profile = normaliseProfile(settings.profile);
  const setProfile = (patch: Partial<typeof profile>) => {
    setNote("");
    onChange({ ...settings, profile: { ...profile, ...patch } });
  };
  const lens = profile.lens ?? "all";

  return (
    <div className="space-y-2.5">
      <Box title="Trends for" sub="Which fashion trends to display on Home" testid="profile-lens">
        <div className="flex flex-wrap gap-1.5">
          {LENSES.map((l) => (
            <Pill key={l.id} active={lens === l.id} onClick={() => setProfile({ lens: l.id })}>
              {l.label}
            </Pill>
          ))}
        </div>
        <p className="text-xs text-stone-500" data-testid="lens-hint">
          {LENSES.find((l) => l.id === lens)?.hint}
        </p>
      </Box>

      <div className="space-y-2.5" data-testid="profile">
        <Box title="Favourite Aesthetics">
          <div className="flex flex-wrap gap-1.5">
            {STYLE_PRESETS.map((a) => (
              <Pill key={a} active={profile.aesthetics.includes(a)} onClick={() => setProfile({ aesthetics: profile.aesthetics.includes(a) ? profile.aesthetics.filter((x) => x !== a) : [...profile.aesthetics, a] })}>
                {a}
              </Pill>
            ))}
          </div>
        </Box>

        <Box title="Colours">
          <div className="grid gap-3 sm:grid-cols-2">
            <ColourField id="pf-like" label="Colours you love" value={profile.likeColours} placeholder="e.g. cream, navy, olive" dots={LOVE} onChange={(likeColours) => setProfile({ likeColours })} />
            <ColourField id="pf-avoid" label="Colours to avoid" value={profile.avoidColours} placeholder="e.g. orange, neon" dots={AVOID} onChange={(avoidColours) => setProfile({ avoidColours })} />
          </div>
        </Box>

        <Box title="Comfort & Fit" sub="Comfort and fit preferences">
          <div className="flex flex-wrap gap-1.5">
            {COMFORT_RULES.map((r) => (
              <Pill key={r.key} active={profile.comfort.includes(r.key)} onClick={() => setProfile({ comfort: toggleComfort(profile.comfort, r.key) })}>
                {r.label}
              </Pill>
            ))}
          </div>
        </Box>

        <Box title="Shopping Budget" sub="Used for gap recommendations">
          <input id="pf-budget" aria-label="Shopping budget" className={FIELD} value={profile.budget} onChange={(e) => setProfile({ budget: e.target.value })} placeholder="e.g. under $80 per piece" />
        </Box>

        <Box title="Anything else" sub="In your own words">
          <textarea
            aria-label="Anything else"
            className={FIELD}
            rows={2}
            value={settings.preferences}
            onChange={(e) => {
              setNote("");
              onChange({ ...settings, preferences: e.target.value });
            }}
            placeholder="e.g. prefer trousers over skirts, I run cold"
          />
          <p className="text-xs text-stone-500" data-testid="profile-preview">
            What the stylist sees: {preferenceText(settings) || "nothing yet"}
          </p>
        </Box>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button type="button" className={PRIMARY} onClick={() => setNote("Saved. Changes are also kept as you make them.")}>
          Save Preferences
        </button>
        <button
          type="button"
          className="rounded-lg border-[1px] border-stone-200 px-4 py-2 text-sm text-stone-700"
          style={{ background: "#fff" }}
          onClick={() => {
            if (!confirm("Clear your style profile? Your wardrobe, looks and keys are not touched.")) return;
            onChange({ ...settings, profile: { ...EMPTY_PROFILE }, preferences: "" });
            setNote("Style profile reset.");
          }}
        >
          Reset to default
        </button>
      </div>
      <p role="status" className="text-xs text-stone-600" data-testid="profile-note">
        {note}
      </p>
    </div>
  );
}
