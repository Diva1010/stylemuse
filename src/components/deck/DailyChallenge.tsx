import { useEffect, useState, useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../db";
import { bannerText, canSubmit, challengeBlocker, checklist, chooseChallenge, isBroken, rules, streak, type ChallengeContext } from "../../lib/challenge";
import { deckVersion, isBag, isRunning, runFor, subscribeDeck } from "../../lib/deck";
import { categoryOfCard, occasionCardList } from "../../lib/occasions";
import { preferenceText } from "../../lib/profile";
import { addItem, generateOutfits, removeItem, swapItem } from "../../lib/stylist";
import { uid } from "../../lib/util";
import { daysBetween, localDate } from "../../lib/wear";
import type { DayForecast } from "../../lib/weather";
import type { Challenge, Outfit, Settings, WardrobeItem, WearLog } from "../../types";
import { Thumb } from "../ui";
import { ItemPicker } from "./ItemPicker";

export interface DailyChallengeProps {
  settings: Settings;
  items: WardrobeItem[];
  wears: WearLog[];
  forecast: DayForecast | null;
  weatherReady: boolean;
  onAddClothes: () => void;
  onOpenLook: (id: string) => void;
}

type Slot = "top" | "bottom" | "dress" | "shoes" | "outerwear" | "accessory";
const SLOTS: { id: Slot; label: string }[] = [
  { id: "top", label: "Top" },
  { id: "bottom", label: "Bottom" },
  { id: "shoes", label: "Shoes" },
  { id: "dress", label: "Dress" },
  { id: "outerwear", label: "Layer" },
  { id: "accessory", label: "Bag or accessory" },
];
/** Slots a hero piece already fills, or rules out. */
const TAKEN: Partial<Record<string, Slot[]>> = { top: ["top", "dress"], bottom: ["bottom", "dress"], dress: ["dress", "top", "bottom"], shoes: ["shoes"], outerwear: ["outerwear"] };

const solid = { background: "#fff" };
const CHIP = "rounded-full border-[1px] border-brand/30 px-3 py-1.5 text-[12.5px] text-stone-800 shadow-sm";

const Flame = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 text-orange-500" fill="currentColor" aria-hidden>
    <path d="M12 2c1 4-2 5.5-3.5 8C7 12.5 7 14 7 15a5 5 0 0 0 10 0c0-2-1-3.5-2-4.5 0 1.500-.700 2.300-1.500 2.500.500-2.500.500-7-1.500-11Z" />
  </svg>
);

const emptyLook = (ids: string[], byId: Map<string, WardrobeItem>): Outfit => ({
  id: "",
  name: "",
  aesthetic: "",
  occasion: "",
  items: ids.map((id) => ({ itemId: id, role: byId.get(id)!.category === "accessory" ? byId.get(id)!.subcategory || "accessory" : byId.get(id)!.category })),
  whyItWorks: "",
  stylingInstructions: [],
  accessoryNote: "",
  optionalAdditions: [],
  warnings: [],
  saved: true,
  feedback: null,
  notes: "",
  request: "",
  createdAt: 0,
});

/** Puts a piece on the look: it takes the place of whatever filled that slot. */
function place(look: Outfit, piece: WardrobeItem, byId: Map<string, WardrobeItem>): Outfit {
  let next = look;
  const clashes = piece.category === "dress" ? ["top", "bottom"] : piece.category === "top" || piece.category === "bottom" ? ["dress"] : [];
  for (const r of look.items) if (clashes.includes(byId.get(r.itemId)!.category)) next = removeItem(next, r.itemId);
  if (next.items.some((r) => r.itemId === piece.id)) return next;
  const same = next.items.find((r) => {
    const i = byId.get(r.itemId)!;
    return piece.category === "accessory" ? isBag(piece) && isBag(i) : i.category === piece.category;
  });
  return same ? swapItem(next, same.itemId, piece) : addItem(next, piece);
}

/** Saves the look and marks the day, once. */
async function finish(ch: Challenge, look: Outfit, name: string, request: string) {
  await db.transaction("rw", [db.challenges, db.outfits], async () => {
    const row = await db.challenges.get(ch.date);
    if (!row || row.outfitId) return;
    const id = uid();
    await db.outfits.add({ ...look, id, name, request, occasion: ch.occasion ?? "", stale: false, createdAt: Date.now() });
    await db.challenges.update(ch.date, { outfitId: id, itemIds: look.items.map((r) => r.itemId) });
  });
}

export function DailyChallenge({ settings, items, wears, forecast, weatherReady, onAddClothes, onOpenLook }: DailyChallengeProps) {
  const today = localDate();
  const rows = useLiveQuery(() => db.challenges.toArray(), []);
  const row = rows?.find((r) => r.date === today);
  const saved = useLiveQuery(async () => (row?.outfitId ? ((await db.outfits.get(row.outfitId)) ?? null) : null), [row?.outfitId]);
  const [picking, setPicking] = useState<Slot | null>(null);
  const [error, setError] = useState("");
  useSyncExternalStore(subscribeDeck, deckVersion);

  const byId = new Map(items.map((i) => [i.id, i]));
  const blocker = challengeBlocker(items);
  const done = !!row?.outfitId;
  const stale = !!row && !done && isBroken(row, items);
  const needed = !!rows && weatherReady && !blocker && (!row || stale);

  // today's challenge is chosen once and kept, so it does not shift when the weather or wear history does
  useEffect(() => {
    if (!needed) return;
    const yesterday = rows!.find((r) => daysBetween(r.date, today) === 1)?.type;
    const context: ChallengeContext = { items, wears, forecast, occasions: occasionCardList(settings).map((c) => categoryOfCard(c).noun) };
    const next = chooseChallenge(today, context, yesterday);
    if (!next) return;
    void (stale ? db.challenges.put(next) : db.challenges.add(next).catch(() => undefined));
  }, [needed]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rows) return null;
  const count = streak(rows.filter((r) => r.outfitId).map((r) => r.date), today);
  const badge = (
    <p className="flex items-center justify-end gap-1 text-xs font-semibold text-stone-800" data-testid="streak">
      <Flame />
      {count ? `${count}-day streak` : "Start a streak"}
    </p>
  );

  if (!done && blocker)
    return (
      <div className="space-y-3 py-3" data-testid="challenge">
        {badge}
        <div className="flex flex-col items-center gap-3 py-6 text-center text-sm text-stone-600">
          <p>{blocker}</p>
          <button type="button" className="rounded-full bg-brand px-4 py-2 text-sm text-white" onClick={onAddClothes}>
            Add clothes
          </button>
        </div>
      </div>
    );
  if (!row || stale)
    return (
      <p role="status" className="py-10 text-center text-sm text-stone-600">
        Setting today's challenge…
      </p>
    );

  const ch = row;
  const pieces = ch.itemIds.map((id) => byId.get(id)).filter((i): i is WardrobeItem => !!i);
  const banner = bannerText(ch, byId, forecast);
  const hero = byId.get(ch.heroId ?? "");

  if (done)
    return (
      <div className="space-y-3 py-3" data-testid="challenge" data-type={ch.type}>
        {badge}
        <div className="rounded-2xl bg-emerald-50 px-4 py-4 text-center ring-1 ring-emerald-200" data-testid="challenge-done">
          <p className="font-display text-xl text-emerald-900">Done today ✓</p>
          <p className="mt-1 text-xs text-stone-600">A new challenge arrives tomorrow.</p>
          <ul className="mt-3 flex flex-wrap justify-center gap-2" aria-label="Pieces in today's look">
            {pieces.map((i) => (
              <li key={i.id}>
                <Thumb blob={i.thumb ?? i.image} alt={i.name} className="h-16 w-16" />
              </li>
            ))}
          </ul>
          {saved ? (
            <button type="button" className={`${CHIP} mt-3`} style={solid} onClick={() => onOpenLook(saved.id)}>
              Open saved look
            </button>
          ) : (
            saved === null && <p className="mt-3 text-xs text-stone-500">The saved look has since been deleted. The day still counts.</p>
          )}
        </div>
      </div>
    );

  const look = emptyLook(pieces.map((p) => p.id), byId);
  const taken = (hero && TAKEN[hero.category]) || [];
  const lines = checklist(pieces);
  const own = rules(ch, pieces, byId);
  const ready = canSubmit(ch, pieces, byId);
  const busyKey = `challenge|${today}`;
  const busy = isRunning(busyKey);
  const keep = (next: Outfit) => db.challenges.update(today, { itemIds: next.items.map((r) => r.itemId) });

  function build() {
    if (!hero) return;
    setError("");
    void runFor(busyKey, async () => {
      try {
        const [made] = await generateOutfits(
          { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs },
          items.filter((i) => i.id !== ch.bannedId),
          { request: banner, presets: [], occasion: ch.occasion ?? "", weather: forecast?.text ?? "", preferences: preferenceText(settings), count: 1, pinnedItemId: hero.id },
        );
        const ids = [...new Set([hero.id, ...made.items.map((r) => r.itemId)])];
        await db.challenges.where("date").equals(today).modify((r) => {
          if (!r.outfitId && r.heroId === hero.id) r.itemIds = ids;
        });
      } catch (e) {
        setError((e as Error).message);
      }
    });
  }

  return (
    <div className="space-y-3 py-3" data-testid="challenge" data-type={ch.type}>
      {badge}
      <div className="rounded-2xl bg-gradient-to-br from-[#fbe3ec] to-[#e9def7] px-4 py-3">
        <p className="font-display text-lg leading-snug text-stone-900" data-testid="challenge-banner">
          {banner}
        </p>
      </div>

      {hero && (
        <div className="flex items-center gap-3 rounded-2xl p-2 ring-1 ring-brand/25" style={{ background: "#fbf5ec" }} data-testid="hero-piece">
          <Thumb blob={hero.thumb ?? hero.image} alt={hero.name} className="h-24 w-24 shrink-0" />
          <div className="min-w-0 grow">
            <p className="text-[11px] uppercase tracking-wide text-stone-500">Hero piece</p>
            <p className="truncate font-medium text-stone-900">{hero.name}</p>
            <p className="text-[11px] text-stone-500">
              <span aria-hidden>🔒</span> Locked in
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Add pieces">
        {SLOTS.filter((s) => !taken.includes(s.id)).map((s) => {
          const main = s.id === "top" || s.id === "bottom" || s.id === "shoes";
          return (
            <button key={s.id} type="button" className={CHIP} style={solid} onClick={() => setPicking(s.id)}>
              + {hero && main ? `Pair with ${s.label}` : s.label}
            </button>
          );
        })}
      </div>

      {pieces.some((p) => p.id !== hero?.id) && (
        <ul className="flex flex-wrap gap-2" aria-label="Your picks">
          {pieces
            .filter((p) => p.id !== hero?.id)
            .map((p) => (
              <li key={p.id} className="relative w-16 text-center">
                <Thumb blob={p.thumb ?? p.image} alt={p.name} className="h-16 w-16" />
                <button type="button" aria-label={`Remove ${p.name}`} className="absolute -right-1 -top-1 h-5 w-5 rounded-full text-[11px] text-stone-600 shadow ring-1 ring-stone-200" style={solid} onClick={() => void keep(removeItem(look, p.id))}>
                  ✕
                </button>
                <span className="block truncate text-[10.5px] text-stone-600">{p.name}</span>
              </li>
            ))}
        </ul>
      )}

      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[13px]" aria-label="Checklist" data-testid="checklist">
        {lines.map((l) => (
          <li key={l.id} data-ok={l.ok} className="flex items-center gap-1.5">
            <span aria-hidden className={l.ok ? "font-bold text-emerald-700" : "text-stone-400"}>
              {l.ok ? "✓" : "○"}
            </span>
            <span className="sr-only">{l.ok ? "Done: " : "Missing: "}</span>
            {l.label}
            {l.optional && <span className="text-[11px] text-stone-400">optional</span>}
          </li>
        ))}
      </ul>
      {own.length > 0 && (
        <ul className="space-y-1 text-[13px]" aria-label="Challenge rule" aria-live="polite" data-testid="challenge-rules">
          {own.map((l) => (
            <li key={l.id} data-ok={l.ok} className={`flex items-center gap-1.5 ${l.ok ? "text-stone-700" : "font-medium text-amber-800"}`}>
              <span aria-hidden>{l.ok ? "✓" : "!"}</span>
              <span className="sr-only">{l.ok ? "Rule met: " : "Rule not met: "}</span>
              {l.label}
            </li>
          ))}
        </ul>
      )}

      {hero && !!settings.apiKey && (
        <button type="button" className={`${CHIP} w-full py-2 font-medium disabled:opacity-50`} style={solid} disabled={busy} onClick={build}>
          {busy ? "Building…" : "Build it for me"}
        </button>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800" data-testid="challenge-error">
          {error}
        </p>
      )}
      <button type="button" className="w-full rounded-full bg-brand-dark px-4 py-2.5 text-sm font-medium text-white shadow-md shadow-brand/30 disabled:opacity-40" disabled={!ready} onClick={() => void finish(ch, look, `Daily Challenge · ${new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`, banner)}>
        Submit &amp; Save Look
      </button>

      {picking && (
        <ItemPicker
          title={`Choose ${picking === "accessory" ? "a bag or accessory" : picking === "shoes" ? "shoes" : picking === "outerwear" ? "a layer" : `a ${picking}`}`}
          items={items.filter((i) => i.category === picking)}
          offLimits={ch.bannedId}
          onClose={() => setPicking(null)}
          onPick={(i) => {
            void keep(place(look, i, byId));
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}
