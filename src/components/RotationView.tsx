import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import type { Outfit, Settings } from "../types";
import { feedbackSummary, generateOutfits, reinterpretLook, type StyleContext } from "../lib/stylist";
import { preferenceText } from "../lib/profile";
import { buildWearContext } from "../lib/wearctx";
import { ROTATION_MAX, neglectedPieces, rotationRequest } from "../lib/rotation";
import { repeatsSeen, seenWithItem } from "../lib/studio";
import { LookResults } from "./LookResults";
import { Thumb } from "./ui";
import { SparkleIcon } from "./icons";

export function RotationView({ settings }: { settings: Settings }) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [resultIds, setResultIds] = useState<string[]>([]);
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [sel, setSel] = useState(0);
  const [varBusy, setVarBusy] = useState<string | null>(null);
  const results = useLiveQuery(async () => (await db.outfits.bulkGet(resultIds)).filter((o): o is Outfit => !!o), [resultIds]);
  const byId = new Map((items ?? []).map((i) => [i.id, i]));
  const list = items && wears ? neglectedPieces(items, wears) : [];
  const cfg = { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs };

  // default selection: the three that have waited longest, set once the data is in
  const initialised = useRef(false);
  useEffect(() => {
    if (initialised.current || !items || !wears) return;
    initialised.current = true;
    setPicked(neglectedPieces(items, wears).slice(0, ROTATION_MAX).map((n) => n.item.id));
  }, [items, wears]);

  const chosen = picked ?? [];
  const toggle = (id: string) =>
    setPicked((cur) => {
      const c = cur ?? [];
      if (c.includes(id)) return c.filter((x) => x !== id);
      return c.length >= ROTATION_MAX ? c : [...c, id];
    });

  async function go() {
    if (!items) return;
    setError("");
    setNotes([]);
    setBusy(true);
    const made: Outfit[] = [];
    const caps: Record<string, string> = {};
    const msgs: string[] = [];
    try {
      const all = await db.outfits.toArray();
      const feedback = feedbackSummary(all, byId);
      const wear = await buildWearContext(settings, items, { even: true });
      for (let k = 0; k < chosen.length; k++) {
        const n = list.find((x) => x.item.id === chosen[k]);
        if (!n) continue;
        setProgress(`Building look ${k + 1} of ${chosen.length} around ${n.item.name}…`);
        const seen = seenWithItem([...all, ...made], n.item.id, byId);
        const ctx: StyleContext = {
          request: rotationRequest(n),
          presets: [],
          occasion: "",
          weather: "",
          preferences: preferenceText(settings),
          count: 1,
          pinnedItemId: n.item.id,
          feedback,
          avoid: seen,
          wear: wear ? { ...wear, hard: undefined } : undefined,
        };
        try {
          const out = await generateOutfits(cfg, items, ctx);
          const fresh = out.filter((o) => !repeatsSeen(o, byId, seen));
          const pick = fresh[0] ?? out[0];
          if (!pick) continue;
          if (!fresh.length) msgs.push(`The look for ${n.item.name} repeats one you've already seen.`);
          made.push(pick);
          caps[pick.id] = n.neverWorn ? `${n.item.name}: never worn` : `${n.item.name}: ${n.days} days`;
        } catch (e) {
          msgs.push(`${n.item.name}: ${(e as Error).message}`);
        }
      }
      if (made.length) await db.outfits.bulkAdd(made);
      setResultIds(made.map((o) => o.id));
      setCaptions(caps);
      setNotes(msgs);
      setSel(0);
      if (!made.length && !msgs.length) setError("No looks came back. Try again.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  async function alternative(o: Outfit, aesthetic: string) {
    setVarBusy(o.id);
    try {
      const fresh = await reinterpretLook(cfg, o, byId, aesthetic);
      await db.outfits.add(fresh);
      setResultIds((cur) => {
        const at = Math.max(0, cur.indexOf(o.id)) + 1;
        const next = [...cur];
        next.splice(at, 0, fresh.id);
        setSel(at);
        return next;
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setVarBusy(null);
    }
  }

  return (
    <section className="space-y-4" data-testid="rotation">
      <p className="text-sm text-stone-600">Pieces you haven't worn in 30 days or more. Pick up to {ROTATION_MAX} and get one complete look around each.</p>

      <div className="card space-y-3 p-4">
        {!items || !wears ? (
          <p className="text-sm text-stone-500">Loading…</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-stone-600" data-testid="rotation-empty">Nothing is being neglected right now: every top, bottom, dress, jacket and pair of shoes has been worn or added within the last 30 days.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {list.map((n) => {
              const on = chosen.includes(n.item.id);
              return (
                <button key={n.item.id} type="button" aria-pressed={on} aria-label={`Neglected ${n.item.name}`} onClick={() => toggle(n.item.id)} className={`relative rounded-2xl bg-white p-1.5 text-left shadow-sm ring-2 ${on ? "ring-brand" : "ring-transparent"}`}>
                  {on && <span aria-hidden className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[11px] text-white">✓</span>}
                  <Thumb blob={n.item.thumb} alt="" className="aspect-[3/4] w-full rounded-xl" />
                  <p className="mt-1 line-clamp-1 text-center text-[11px] leading-tight text-stone-700">{n.item.name}</p>
                  <p className="text-center text-[10px] text-stone-500">{n.neverWorn ? "never worn" : `${n.days} days`}</p>
                </button>
              );
            })}
          </div>
        )}
        {list.length > 0 && (
          <>
            <button type="button" onClick={go} disabled={busy || !settings.apiKey || chosen.length === 0} className="flex w-full items-center justify-center gap-2 rounded-full bg-brand px-6 py-3 text-white shadow-lg shadow-brand/30 disabled:opacity-50">
              <SparkleIcon className="h-5 w-5" aria-hidden /> {busy ? "Building…" : `Build ${chosen.length || ""} ${chosen.length === 1 ? "look" : "looks"}`.replace("  ", " ")}
            </button>
            {progress && <p className="text-xs text-stone-600">{progress}</p>}
            {!settings.apiKey && <p className="text-xs text-amber-800">Add your Gemini API key in Settings first.</p>}
          </>
        )}
        {notes.map((n) => (
          <p key={n} className="text-xs text-stone-600">{n}</p>
        ))}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      </div>

      <LookResults looks={results ?? []} byId={byId} settings={settings} sel={sel} onSelect={setSel} onAlternative={alternative} busyId={varBusy} captions={captions} testId="rotation-boards" />
    </section>
  );
}
