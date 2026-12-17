import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { detectionImage } from "../lib/image";
import { addUnmatchedPiece, logWornPieces, matchOutfitPhoto, preselected, type PhotoResult } from "../lib/photolog";
import { localDate } from "../lib/wear";
import type { Settings } from "../types";
import { Btn, Field, Thumb, inputCls } from "./ui";

export function PhotoLog({ settings }: { settings: Settings }) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const input = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<PhotoResult | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [date, setDate] = useState(localDate());
  const [asLook, setAsLook] = useState(true);
  const [done, setDone] = useState("");
  const photo = useRef<{ file: File; width: number; height: number } | null>(null);
  const [adding, setAdding] = useState<number | null>(null);
  const [added, setAdded] = useState<Record<number, string>>({});
  const [addErr, setAddErr] = useState<Record<number, string>>({});
  if (!items) return null;
  const byId = new Map(items.map((i) => [i.id, i]));

  async function analyse(file: File) {
    setErr("");
    setDone("");
    setResult(null);
    setAdded({});
    setAddErr({});
    photo.current = null;
    setBusy(true);
    setPreviewUrl((u) => {
      if (u) URL.revokeObjectURL(u);
      return URL.createObjectURL(file);
    });
    try {
      const img = await detectionImage(file);
      const r = await matchOutfitPhoto({ apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs }, items!, img.b64);
      photo.current = { file, width: img.width, height: img.height };
      setResult(r);
      setPicked(preselected(r.matches));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addPiece(i: number) {
    const u = result?.unmatched[i];
    const ph = photo.current;
    if (!u || !ph) return;
    setAddErr((e) => ({ ...e, [i]: "" }));
    setAdding(i);
    try {
      const it = await addUnmatchedPiece(ph.file, ph, u, { removeBg: true, bgModel: settings.bgModel, keepOriginal: settings.keepOriginals });
      setAdded((a) => ({ ...a, [i]: it.id }));
      setPicked((p) => [...p, it.id]); // it was worn in this photo
    } catch (e) {
      setAddErr((x) => ({ ...x, [i]: (e as Error).message }));
    } finally {
      setAdding(null);
    }
  }

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const shown = result ? [...new Set([...result.matches.map((m) => m.itemId), ...picked])] : [];
  const addable = items.filter((i) => !shown.includes(i.id));

  async function log() {
    const r = await logWornPieces(picked, byId, { date, asLook });
    if (!r) {
      setDone(picked.length ? "That exact outfit is already logged for that day." : "Pick at least one piece.");
      return;
    }
    setDone(`Logged ${picked.length} piece${picked.length === 1 ? "" : "s"} as worn on ${date}${r.outfit ? " and saved it as a look" : ""}.`);
    setResult(null);
    setPicked([]);
  }

  return (
    <section className="space-y-3" data-testid="photo-log">
      <p className="text-sm text-stone-600">
        Upload a photo of an outfit you wore. The stylist matches it to your wardrobe and you confirm before anything is logged. One Gemini call per photo; the photo itself is not stored.
      </p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void analyse(f);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={() => input.current?.click()} disabled={busy || !settings.apiKey} title={settings.apiKey ? "" : "Add your Gemini key in Settings"}>
          {busy ? "Matching…" : "Choose an outfit photo"}
        </Btn>
        {!settings.apiKey && <span className="text-xs text-amber-700">Needs a Gemini key (Settings).</span>}
      </div>
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{err}</p>}
      {done && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900" data-testid="photo-done">{done}</p>}
      {result && (
        <div className="flex flex-wrap gap-4 card p-4" data-testid="photo-result">
          {previewUrl && <img src={previewUrl} alt="Outfit photo" className="h-56 w-40 rounded-lg object-cover" />}
          <div className="min-w-0 grow space-y-3">
            <p className="text-sm font-medium">Pieces found ({picked.length} ticked)</p>
            {shown.length === 0 && <p className="text-sm text-stone-500">Nothing in your wardrobe was recognised. You can add pieces below by hand.</p>}
            <ul className="space-y-1">
              {shown.map((id) => {
                const it = byId.get(id);
                if (!it) return null;
                const m = result.matches.find((x) => x.itemId === id);
                return (
                  <li key={id}>
                    <label className="flex items-center gap-2 rounded-lg border border-stone-200 p-1.5 text-sm" data-testid="photo-match">
                      <input type="checkbox" checked={picked.includes(id)} onChange={() => toggle(id)} aria-label={`Wore: ${it.name}`} />
                      <Thumb blob={it.thumb} alt={it.name} className="h-10 w-10 rounded" />
                      <span>{it.name}</span>
                      <span className="ml-auto text-xs text-stone-500">{m ? `${m.confidence} confidence${m.seen ? ` · saw "${m.seen}"` : ""}` : "added by you"}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            {addable.length > 0 && (
              <select className={inputCls} value="" aria-label="Add a piece the match missed" onChange={(e) => e.target.value && setPicked((p) => [...p, e.target.value])}>
                <option value="">+ Add a piece it missed…</option>
                {addable.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.category})
                  </option>
                ))}
              </select>
            )}
            {result.unmatched.length > 0 && (
              <div className="rounded-lg border border-dashed border-stone-300 p-2 text-sm" data-testid="photo-unmatched">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Not in your wardrobe</p>
                <ul className="list-disc pl-5">
                  {result.unmatched.map((u, i) => (
                    <li key={i} data-testid="photo-unmatched-item">
                      {u.description} <span className="text-xs text-stone-400">({u.category})</span>{" "}
                      {added[i] ? (
                        <span className="text-xs text-emerald-800" data-testid="photo-added">✓ added to your wardrobe (marked for review)</span>
                      ) : u.box ? (
                        <button type="button" className="text-xs underline disabled:opacity-50" disabled={adding !== null} onClick={() => addPiece(i)}>
                          {adding === i ? "Adding…" : "Add to wardrobe"}
                        </button>
                      ) : (
                        <span className="text-xs text-stone-400">couldn't locate it in the photo</span>
                      )}
                      {addErr[i] && <span className="block text-xs text-red-700">{addErr[i]}</span>}
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-stone-500">"Add to wardrobe" cuts the piece out of this photo (background removed, name and type from the description, colours from the pixels). Check it afterwards in My Wardrobe. For a cleaner result, photograph it on its own in Add clothes.</p>
              </div>
            )}
            {result.dropped.length > 0 && <p className="text-xs text-stone-500">{result.dropped.join("; ")}.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Date worn">
                <input id="photo-date" type="date" className={inputCls} value={date} max={localDate()} onChange={(e) => setDate(e.target.value || localDate())} />
              </Field>
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input id="photo-aslook" type="checkbox" checked={asLook} onChange={(e) => setAsLook(e.target.checked)} />
                Also save it as a look
              </label>
            </div>
            <Btn onClick={log} disabled={picked.length === 0}>
              Log as worn
            </Btn>
          </div>
        </div>
      )}
    </section>
  );
}
