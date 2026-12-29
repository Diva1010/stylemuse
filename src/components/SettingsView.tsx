import { THEMES, themeOf } from "../themes";
import { useRef, useState } from "react";
import { db } from "../db";
import { DEFAULT_SETTINGS, type Settings } from "../types";
import { clearCalendarMeta } from "../lib/calendar";
import { exportBackup, importBackup, parseBackup } from "../lib/backup";
import { ChevronRight } from "./icons";
import { TagManager } from "./TagManager";
import { Btn, Field, inputCls } from "./ui";
import { searchPhoto } from "../lib/pexels";
import { searchProduct } from "../lib/products";

function Row({ title, sub, onClick, label }: { title: string; sub: string; onClick: () => void; label: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="card flex w-full items-center gap-3 p-4 text-left transition hover:-translate-y-0.5">
      <span className="min-w-0 grow">
        <span className="block font-display text-lg leading-tight">{title}</span>
        <span className="block text-xs text-stone-500">{sub}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-stone-400" />
    </button>
  );
}

export function SettingsView({ settings, onChange, onOpen }: { settings: Settings; onChange: (s: Settings) => void; onOpen?: (x: "style" | "photos") => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const [tagsOpen, setTagsOpen] = useState(false);
  const [withOriginals, setWithOriginals] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });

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
    <section className="max-w-xl space-y-5">
      <div className="hidden md:block">
        <h2 className="font-display text-[1.7rem] leading-tight">Settings</h2>
        <p className="text-sm text-stone-500">Manage how StyleMuse works.</p>
      </div>
      <p className="text-sm text-stone-500 md:hidden">Manage how StyleMuse works.</p>

      <div className="space-y-2.5" data-testid="settings-links">
        <Row title="My Style Profile" sub="Aesthetics, colours, comfort and budget" label="My Style Profile" onClick={() => onOpen?.("style")} />
        <Row title="Wardrobe photo settings" sub="Original photos, background removal and refresh" label="Open photo settings" onClick={() => onOpen?.("photos")} />
        <Row title="Manage tags" sub="Rename, merge or delete styles, seasons, occasions, brands and your own tags" label="Manage tags" onClick={() => setTagsOpen(true)} />
      </div>

      <div className="space-y-2 card p-4" data-testid="theme-picker">
        <div>
          <p className="font-display text-xl">Theme</p>
          <p className="text-xs text-stone-500">Decorates the whole site. More themes are coming.</p>
        </div>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button key={t.id} type="button" role="radio" aria-checked={themeOf(settings) === t.id} onClick={() => set("theme", t.id)} className={`rounded-2xl px-4 py-2 text-left text-sm ring-1 transition ${themeOf(settings) === t.id ? "bg-brand text-white ring-brand" : "bg-white text-stone-700 ring-stone-200 hover:bg-stone-50"}`}>
              <span className="block font-medium">{t.label}</span>
              <span className={`block text-xs ${themeOf(settings) === t.id ? "text-white/80" : "text-stone-500"}`}>{t.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 card p-4" data-testid="ai-config">
        <div>
          <p className="font-display text-xl">AI configuration</p>
          <p className="text-xs text-stone-500">Gemini key, model and request limits. Advanced.</p>
        </div>
        <Field label="Gemini API key (stored only in this browser)">
          <input className={inputCls} type="password" autoComplete="off" value={settings.apiKey} onChange={(e) => set("apiKey", e.target.value.trim())} placeholder="AIza…" />
        </Field>
        <Field label="Gemini model (check the exact name in Google AI Studio; free quotas differ per model)">
          <input className={inputCls} value={settings.model} onChange={(e) => set("model", e.target.value.trim())} />
        </Field>
        <Field label="Search model (optional; only for live trends and product options, which use Google Search. Blank = the model above. Google Search needs a key with billing enabled.)">
          <input className={inputCls} value={settings.searchModel ?? ""} placeholder="Same as the model above" onChange={(e) => set("searchModel", e.target.value.trim())} aria-label="Search model" />
        </Field>
        <ShopField keyValue={settings.shopKey ?? ""} urlValue={settings.shopUrl ?? ""} onKey={(v) => set("shopKey", v)} onUrl={(v) => set("shopUrl", v)} />
        <PexelsField value={settings.pexelsKey ?? ""} onChange={(v) => set("pexelsKey", v)} />
        <Field label="Min. milliseconds between Gemini calls (4500 ≈ 13/min, safe for a 15 RPM free tier)">
          <input className={inputCls} type="number" min={0} value={settings.requestIntervalMs} onChange={(e) => set("requestIntervalMs", Math.max(0, Number(e.target.value) || 0))} />
        </Field>
      </div>

      <div className="space-y-3 card p-4" data-testid="data-management">
        <div>
          <p className="font-display text-xl">Data management</p>
          <p className="text-xs text-stone-500">Backup, restore, reset and delete.</p>
        </div>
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
                await db.items.clear();
                await db.outfits.clear();
                await db.wears.clear();
                await db.collections.clear();
                await db.plans.clear();
                await db.trips.clear();
                await db.events.clear();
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
      <p className="text-xs text-stone-500">StyleMuse · App settings. Weather data by Open-Meteo.com (CC BY 4.0, non-commercial use).</p>
      {tagsOpen && <TagManager onClose={() => setTagsOpen(false)} />}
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
      <input className={inputCls} type="password" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder="Paste your Pexels key" aria-label="Pexels API key" />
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
      <input className={inputCls} type="password" autoComplete="off" value={keyValue} onChange={(e) => onKey(e.target.value.trim())} placeholder="Paste your Serper key" aria-label="Shopping search key" />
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
        <input className={`${inputCls} mt-1`} value={urlValue} onChange={(e) => onUrl(e.target.value.trim())} placeholder="https://your-relay.workers.dev" aria-label="Shopping relay address" />
      </details>
    </Field>
  );
}
