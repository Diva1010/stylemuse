import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { CATEGORIES, type Outfit, type Settings } from "../types";
import { feedbackSummary, generateOutfits, reinterpretLook, type StyleContext } from "../lib/stylist";
import { preferenceText } from "../lib/profile";
import { repeatsSeen, seenWithItem, studioRequest } from "../lib/studio";
import { LookResults } from "./LookResults";
import { Thumb, inputCls } from "./ui";
import { SparkleIcon } from "./icons";

const COUNT = 4;

export function StudioView({ settings, itemId, onPick }: { settings: Settings; itemId: string | null; onPick: (id: string | null) => void }) {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const [mood, setMood] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [forItem, setForItem] = useState<string | null>(null);
  const [resultIds, setResultIds] = useState<string[]>([]);
  const [sel, setSel] = useState(0);
  const [varBusy, setVarBusy] = useState<string | null>(null);
  const results = useLiveQuery(async () => (await db.outfits.bulkGet(resultIds)).filter((o): o is Outfit => !!o), [resultIds]);
  const byId = new Map((items ?? []).map((i) => [i.id, i]));
  const item = itemId ? byId.get(itemId) : undefined;
  const cfg = { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs };

  async function go() {
    if (!item || !items) return;
    setError("");
    setNote("");
    setBusy(true);
    try {
      const all = await db.outfits.toArray();
      const seen = seenWithItem(all, item.id, byId);
      const ctx: StyleContext = {
        request: studioRequest(item, mood, COUNT),
        presets: [],
        occasion: "",
        weather: "",
        preferences: preferenceText(settings),
        count: COUNT,
        pinnedItemId: item.id,
        feedback: feedbackSummary(all, byId),
        avoid: seen,
      };
      const made = await generateOutfits(cfg, items, ctx);
      const fresh = made.filter((o) => !repeatsSeen(o, byId, seen));
      const keep = fresh.length ? fresh : made;
      if (fresh.length < made.length) setNote(fresh.length ? "Skipped looks you've already worn or seen with this piece." : "These repeat looks you've already seen with this piece. Try adding a mood, or press the button again.");
      await db.outfits.bulkAdd(keep);
      setResultIds(keep.map((o) => o.id));
      setForItem(item.id);
      setSel(0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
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

  const shown = results && forItem === item?.id ? results : [];
  const pickable = (items ?? []).filter((i) => (cat === "all" || i.category === cat) && (!q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase())));

  return (
    <section className="space-y-4" data-testid="studio">
      <p className="text-sm text-stone-600">Pick one piece and see new ways to wear it with the rest of your wardrobe.</p>

      {!item && (
        <div className="card space-y-3 p-4">
          <input className={inputCls} aria-label="Search your wardrobe" placeholder="Search your wardrobe" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {["all", ...CATEGORIES].map((c) => (
              <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={`rounded-full px-3 py-1 text-xs capitalize ${cat === c ? "bg-brand text-white" : "bg-white text-stone-600 shadow-sm"}`}>
                {c}
              </button>
            ))}
          </div>
          {!items && <p className="text-sm text-stone-500">Loading…</p>}
          {items && pickable.length === 0 && <p className="text-sm text-stone-500">{items.length ? "Nothing matches." : "Add some clothes to your wardrobe first."}</p>}
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {pickable.map((i) => (
              <button key={i.id} type="button" aria-label={`Mix and match ${i.name}`} onClick={() => onPick(i.id)} className="rounded-2xl bg-white p-1.5 text-left shadow-sm">
                <Thumb blob={i.image} alt="" className="aspect-[3/4] w-full rounded-xl" />
                <p className="mt-1 line-clamp-2 text-center text-[11px] leading-tight text-stone-700">{i.name}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {item && (
        <div className="card space-y-3 p-4">
          <div className="flex items-center gap-3">
            <Thumb blob={item.image} alt="" className="h-20 w-16 shrink-0 rounded-xl" />
            <div className="min-w-0 grow">
              <p className="truncate font-medium" data-testid="studio-item">{item.name}</p>
              <p className="text-xs text-stone-500">Pinned piece</p>
              <button type="button" className="text-sm text-brand-dark underline" onClick={() => { onPick(null); setResultIds([]); setForItem(null); }}>
                Choose a different piece
              </button>
            </div>
          </div>
          <input className={inputCls} aria-label="Mood or occasion (optional)" placeholder="Mood or occasion (optional), e.g. dinner, relaxed weekend" value={mood} onChange={(e) => setMood(e.target.value)} />
          <button type="button" onClick={go} disabled={busy || !settings.apiKey} className="flex w-full items-center justify-center gap-2 rounded-full bg-brand px-6 py-3 text-white shadow-lg shadow-brand/30 disabled:opacity-50">
            <SparkleIcon className="h-5 w-5" aria-hidden /> {busy ? "Mixing…" : shown.length ? "Show me more ways" : "Show me new ways to wear this"}
          </button>
          {!settings.apiKey && <p className="text-xs text-amber-800">Add your Gemini API key in Settings first.</p>}
          {note && <p className="text-xs text-stone-600">{note}</p>}
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        </div>
      )}

      <LookResults looks={shown} byId={byId} settings={settings} sel={sel} onSelect={setSel} onAlternative={alternative} busyId={varBusy} testId="studio-boards" />
    </section>
  );
}
