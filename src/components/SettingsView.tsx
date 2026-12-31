import { THEMES, themeOf } from "../themes";
import { useEffect, useRef, useState } from "react";
import { clearAllData } from "../db";
import { DEFAULT_SETTINGS, type Settings } from "../types";
import { clearCalendarMeta } from "../lib/calendar";
import { exportBackup, importBackup, parseBackup } from "../lib/backup";
import { ChevronRight, SparkleIcon, UserIcon } from "./icons";
import { PhotoSettings } from "./PhotoSettings";
import { ProfilePanel } from "./settings/ProfilePanel";
import { Box, FIELD, PLUM, PRIMARY } from "./settings/ui";
import { TagManager } from "./TagManager";
import { Btn, Field } from "./ui";
import { searchPhoto } from "../lib/pexels";
import { searchProduct } from "../lib/products";

const icon = (d: string) =>
  function Icon({ className = "" }: { className?: string }) {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={d} />
      </svg>
    );
  };
const PaletteIcon = icon("M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.5-1.3.2-2.3 1.700-2.3H18a3 3 0 0 0 3-3C21 7.5 17 3 12 3zM7.500 11h.01M10 7.500h.01M14.500 7.500h.01");
const CameraIcon = icon("M4 8h3l1.500-2.500h7L17 8h3v11H4zM12 10.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6z");
const TagIcon = icon("M3.500 11V4h7l10 10-7 7zM7.500 8h.01");
const ShieldIcon = icon("M12 3l8 3v6c0 4.500-3.500 7.500-8 9-4.500-1.500-8-4.500-8-9V6zM8.500 12l2.500 2.500 4.500-5");

const SECTIONS = [
  { id: "profile", label: "My Style Profile", short: "My Style Profile", icon: UserIcon, sub: "Help your AI stylist understand your personal taste. It is sent with every styling request." },
  { id: "theme", label: "Theme & Appearance", short: "Theme", icon: PaletteIcon, sub: "Decorates the whole site. More themes are coming." },
  { id: "photos", label: "Wardrobe Photos", short: "Photos", icon: CameraIcon, sub: "Original photos, background removal and refresh." },
  { id: "tags", label: "Manage Tags", short: "Tags", icon: TagIcon, sub: "Your styles, seasons, occasions, brands and own tags." },
  { id: "ai", label: "AI Configuration", short: "AI Config", icon: SparkleIcon, sub: "Gemini key, model and request limits. Advanced." },
  { id: "data", label: "Data & Privacy", short: "Data", icon: ShieldIcon, sub: "Backup, restore, reset and delete." },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

export function SettingsView({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState<SectionId>("profile");
  const [msg, setMsg] = useState("");
  const [tagsOpen, setTagsOpen] = useState(false);
  const [photosOpen, setPhotosOpen] = useState(false);
  const [withOriginals, setWithOriginals] = useState(false);
  const tabs = useRef<HTMLDivElement>(null);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  const current = SECTIONS.find((s) => s.id === section)!;
  const theme = THEMES.find((t) => t.id === themeOf(settings))!;

  // on phones the sections are a sideways row: keep the chosen one in sight, without moving the page
  useEffect(() => {
    const row = tabs.current;
    const on = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [section]);

  async function doExport() {
    const blob = await exportBackup({ includeOriginals: withOriginals });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `stylemuse-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setMsg("Backup downloaded.");
  }

  async function doImport(f: File) {
    try {
      const r = await importBackup(parseBackup(await f.text()));
      setMsg(`Restored ${r.items} items and ${r.outfits} looks.`);
    } catch (e) {
      setMsg(`Import failed: ${(e as Error).message}`);
    }
  }

  return (
    <section className="space-y-4 lg:mx-auto lg:max-w-4xl" data-testid="settings">
      <div>
        <h2 className="font-display text-3xl leading-tight">
          Settings{" "}
          <span aria-hidden className="text-[#5c2347] md:hidden">
            ✦
          </span>
        </h2>
        <p className="text-sm text-stone-600">Manage your StyleMuse experience &amp; personal styling preferences.</p>
      </div>

      {/* phones: the sections as a row of pills */}
      <div ref={tabs} className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:hidden" aria-label="Settings sections (phone)" role="navigation">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            data-section={s.id}
            aria-current={section === s.id ? "page" : undefined}
            onClick={() => setSection(s.id)}
            className={`shrink-0 whitespace-nowrap rounded-full border-[1px] px-4 py-1.5 text-sm shadow-sm ${section === s.id ? "border-transparent text-white" : "border-stone-200 text-stone-700"}`}
            style={{ background: section === s.id ? PLUM : "#fff" }}
          >
            {s.short}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="card hidden self-stretch p-3 md:flex md:flex-col" aria-label="Settings sections">
          <h3 className="px-1 font-display text-lg leading-tight">Navigation</h3>
          <p className="mb-3 px-1 text-xs text-stone-500">Settings menu</p>
          <ul className="space-y-1">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  data-section={s.id}
                  aria-current={section === s.id ? "page" : undefined}
                  onClick={() => setSection(s.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition ${section === s.id ? "bg-[#5c2347] text-white shadow-sm" : "text-stone-700 hover:bg-white/70"}`}
                >
                  <s.icon className="h-4 w-4 shrink-0" />
                  <span className="grow">{s.label}</span>
                  {section === s.id && <ChevronRight className="h-4 w-4" />}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setSection("theme")} className="mt-auto flex items-center gap-2 rounded-lg border-[1px] border-stone-200 px-2.5 py-2 text-left text-xs shadow-sm" style={{ background: "#fff" }} data-testid="theme-now">
            <PaletteIcon className="h-4 w-4 shrink-0" />
            <span>
              Theme: <strong>{theme.label}</strong> {theme.id === "winter" && <span aria-hidden>❄️</span>}
            </span>
          </button>
        </nav>

        <div className="card min-w-0 space-y-3 p-4" data-testid="settings-panel">
          <div>
            <h3 className="font-display text-xl leading-tight">{current.label}</h3>
            <p className="text-xs text-stone-500">{current.sub}</p>
          </div>

          {section === "profile" && <ProfilePanel settings={settings} onChange={onChange} />}

          {section === "theme" && (
            <Box title="Theme" testid="theme-picker">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button key={t.id} type="button" role="radio" aria-checked={themeOf(settings) === t.id} onClick={() => set("theme", t.id)} className={`rounded-2xl px-4 py-2 text-left text-sm ring-1 transition ${themeOf(settings) === t.id ? "bg-brand text-white ring-brand" : "text-stone-700 ring-stone-200 hover:ring-lavender"}`}>
              <span className="block font-medium">{t.label}</span>
              <span className={`block text-xs ${themeOf(settings) === t.id ? "text-white/80" : "text-stone-500"}`}>{t.hint}</span>
            </button>
          ))}
        </div>
            </Box>
          )}

          {section === "photos" && (
            <Box title="Wardrobe photo settings" sub="What happens to the pictures of your clothes.">
              <button type="button" className={PRIMARY} onClick={() => setPhotosOpen(true)}>
                Open photo settings
              </button>
            </Box>
          )}

          {section === "tags" && (
            <Box title="Manage tags" sub="Rename, merge or delete them across your wardrobe.">
              <button type="button" className={PRIMARY} onClick={() => setTagsOpen(true)}>
                Manage tags
              </button>
            </Box>
          )}

          {section === "ai" && (
            <div className="space-y-3" data-testid="ai-config">
        <Field label="Gemini API key (stored only in this browser)">
          <input className={FIELD} type="password" autoComplete="off" value={settings.apiKey} onChange={(e) => set("apiKey", e.target.value.trim())} placeholder="AIza…" />
        </Field>
        <Field label="Gemini model (check the exact name in Google AI Studio; free quotas differ per model)">
          <input className={FIELD} value={settings.model} onChange={(e) => set("model", e.target.value.trim())} />
        </Field>
        <Field label="Search model (optional; only for live trends and product options, which use Google Search. Blank = the model above. Google Search needs a key with billing enabled.)">
          <input className={FIELD} value={settings.searchModel ?? ""} placeholder="Same as the model above" onChange={(e) => set("searchModel", e.target.value.trim())} aria-label="Search model" />
        </Field>
        <ShopField keyValue={settings.shopKey ?? ""} urlValue={settings.shopUrl ?? ""} onKey={(v) => set("shopKey", v)} onUrl={(v) => set("shopUrl", v)} />
        <PexelsField value={settings.pexelsKey ?? ""} onChange={(v) => set("pexelsKey", v)} />
        <Field label="Min. milliseconds between Gemini calls (4500 ≈ 13/min, safe for a 15 RPM free tier)">
          <input className={FIELD} type="number" min={0} value={settings.requestIntervalMs} onChange={(e) => set("requestIntervalMs", Math.max(0, Number(e.target.value) || 0))} />
        </Field>
            </div>
          )}

          {section === "data" && (
            <div className="space-y-3" data-testid="data-management">
        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Your wardrobe lives only in this browser on this device. Export a backup regularly. Photos you classify are sent to Google
          Gemini; on the <b>free</b> tier Google may use that content to improve its products, so use a paid-tier key if that matters to you.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Btn variant="ghost" onClick={doExport}>
            Export backup
          </Btn>
          <label className="flex items-center gap-1.5 text-xs text-stone-600">
            <input id="backup-originals" type="checkbox" checked={withOriginals} onChange={(e) => setWithOriginals(e.target.checked)} />
            include original photos (much bigger file)
          </label>
          <Btn variant="ghost" onClick={() => file.current?.click()}>
            Import backup
          </Btn>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-3">
          <Btn variant="ghost" onClick={() => onChange({ ...DEFAULT_SETTINGS, apiKey: settings.apiKey, pexelsKey: settings.pexelsKey, shopKey: settings.shopKey, shopUrl: settings.shopUrl })}>
            Reset preferences
          </Btn>
          <Btn
            variant="danger"
            onClick={async () => {
              if (confirm("Delete ALL items and looks from this browser? Export a backup first.")) {
                await clearAllData();
                clearCalendarMeta();
                for (const k of ["stylemuse.trends", "stylemuse.gaps"]) {
                  try {
                    localStorage.removeItem(k);
                  } catch {
                    /* ignore */
                  }
                }
                setMsg("Everything deleted.");
              }
            }}
          >
            Delete all data
          </Btn>
        </div>
        <p className="text-xs text-stone-500">Reset preferences restores the default settings but keeps your API key. It does not touch your wardrobe or looks.</p>
        <input
          ref={file}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void doImport(f);
          }}
        />
        {msg && <p className="text-sm text-stone-700">{msg}</p>}
            </div>
          )}
        </div>
      </div>
      <p className="text-center text-xs text-stone-500">StyleMuse · Weather data by Open-Meteo.com (CC BY 4.0, non-commercial use).</p>
      {tagsOpen && <TagManager onClose={() => setTagsOpen(false)} />}
      {photosOpen && <PhotoSettings settings={settings} onChange={onChange} onClose={() => setPhotosOpen(false)} />}
    </section>
  );
}

/** The free Pexels key for real photos on Home, with a button that tries it. */
function PexelsField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [state, setState] = useState<"" | "busy" | "ok" | string>("");
  async function test() {
    setState("busy");
    try {
      const p = await searchPhoto(value, "coat outfit");
      setState(p ? "ok" : "Key accepted, but no photo came back.");
    } catch (e) {
      setState((e as Error).message || "Could not reach Pexels.");
    }
  }
  return (
    <Field group label="Pexels API key (optional, free: photos for Complete your look and the vibe cards; stored only in this browser)">
      <input className={FIELD} type="password" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder="Paste your Pexels key" aria-label="Pexels API key" />
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-stone-500">
        <Btn variant="ghost" onClick={test} disabled={!value || state === "busy"}>
          {state === "busy" ? "Testing…" : "Test key"}
        </Btn>
        {state === "ok" && <span className="text-emerald-700" data-testid="pexels-ok">Works. Photos will appear on Home.</span>}
        {state && state !== "ok" && state !== "busy" && <span className="text-red-700" data-testid="pexels-error">{state}</span>}
        <span>
          Get one at{" "}
          <a className="underline" href="https://www.pexels.com/api/" target="_blank" rel="noreferrer">
            pexels.com/api
          </a>
          . Without a key Home shows stickers instead.
        </span>
      </div>
    </Field>
  );
}

function ShopField({ keyValue, urlValue, onKey, onUrl }: { keyValue: string; urlValue: string; onKey: (v: string) => void; onUrl: (v: string) => void }) {
  const [state, setState] = useState<"" | "busy" | "ok" | string>("");
  async function test() {
    setState("busy");
    try {
      const p = await searchProduct(keyValue, "leopard print coat", urlValue.trim() || undefined);
      setState(p ? "ok" : "Key accepted, but no product came back.");
    } catch (e) {
      setState((e as Error).message || "Could not reach the shopping search.");
    }
  }
  return (
    <Field group label="Shopping search key (optional, free: real product photos for the pieces in Trending now; stored only in this browser)">
      <input className={FIELD} type="password" autoComplete="off" value={keyValue} onChange={(e) => onKey(e.target.value.trim())} placeholder="Paste your Serper key" aria-label="Shopping search key" />
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-stone-500">
        <Btn variant="ghost" onClick={test} disabled={!keyValue || state === "busy"}>
          {state === "busy" ? "Testing…" : "Test key"}
        </Btn>
        {state === "ok" && <span className="text-emerald-700" data-testid="shop-ok">Works. Trend pieces will show real products.</span>}
        {state && state !== "ok" && state !== "busy" && <span className="text-red-700" data-testid="shop-error">{state}</span>}
        <span>
          Free key (2,500 searches, no card) at{" "}
          <a className="underline" href="https://serper.dev" target="_blank" rel="noreferrer">
            serper.dev
          </a>
          . Each piece is searched once and remembered. Without a key you see stickers.
        </span>
      </div>
      <details className="mt-1.5 text-xs text-stone-500">
        <summary className="cursor-pointer">Advanced: relay address</summary>
        <p className="mt-1">Only if Test key says the browser blocks the call. Paste the address of your own relay (a free Cloudflare Worker that forwards to Serper); leave blank otherwise.</p>
        <input className={`${FIELD} mt-1`} value={urlValue} onChange={(e) => onUrl(e.target.value.trim())} placeholder="https://your-relay.workers.dev" aria-label="Shopping relay address" />
      </details>
    </Field>
  );
}
