import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import type { Outfit, Settings, WardrobeItem } from "../types";
import { addItem, addableItems, refreshNotes, removeItem, swapCandidates, swapItem } from "../lib/stylist";
import { deleteWear, localDate, logOutfitWorn, undoWornToday } from "../lib/wear";
import { exportBoard } from "../lib/boardimage";
import { applyAdd, applyAll, applyRemove, elevateLook, imageSearchUrl, previewPlan, shopSearchUrl } from "../lib/elevate";
import { preferenceText } from "../lib/profile";
import { accessoryCard, altAesthetics, shortReasons, tipEmoji } from "../lib/accessories";
import { BookmarkIcon, HeartIcon } from "./icons";
import { ItemEditor } from "./ItemEditor";
import { LookBoard } from "./LookBoard";
import { Btn, Modal, Thumb } from "./ui";

const ROLE_ORDER = ["outerwear", "top", "dress", "bottom", "shoes", "bag", "jewellery", "belt", "scarf", "accessory", "other"];
const rank = (role: string) => {
  const i = ROLE_ORDER.indexOf(role);
  return i < 0 ? ROLE_ORDER.length : i; // unknown accessory roles (e.g. "necklace") go last
};
const BIG = new Set(["outerwear", "top", "dress", "bottom", "shoes"]);
const REMOVABLE = new Set(["outerwear"]);

function Picker({
  title,
  options,
  onPick,
  onClose,
}: {
  title: string;
  options: WardrobeItem[];
  onPick: (it: WardrobeItem) => void;
  onClose: () => void;
}) {
  return (
    <Modal onClose={onClose}>
      <h3 className="mb-3 font-display text-xl">{title}</h3>
      {options.length === 0 ? (
        <p className="text-sm text-stone-500">Nothing else in your wardrobe fits here.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {options.map((o) => (
            <button
              key={o.id}
              onClick={() => onPick(o)}
              className="rounded-lg border border-stone-200 p-1 text-left hover:border-stone-500"
            >
              <Thumb blob={o.thumb} alt={o.name} className="aspect-square w-full rounded" />
              <p className="mt-1 truncate text-xs">{o.name}</p>
            </button>
          ))}
        </div>
      )}
      <div className="mt-4">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
      </div>
    </Modal>
  );
}

/** A collapsed section: the title row is always visible, the content opens on tap. */
function MoreIdeas({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-5 rounded-3xl bg-white/60 ring-1 ring-lavender/50" data-testid="more-ideas">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span aria-hidden className="text-xl">✨</span>
        <span className="min-w-0 grow">
          <span className="block font-display text-lg leading-tight">More ways to style this</span>
          <span className="block text-xs text-stone-500">Another look, a new vibe, or an upgrade</span>
        </span>
        <span aria-hidden className={`text-stone-400 transition ${open ? "rotate-90" : ""}`}>›</span>
      </button>
      {open && <div className="px-3 pb-3">{children}</div>}
    </div>
  );
}

export function OutfitCard({
  outfit,
  settings,
  onVariation,
  onAlternative,
  onDelete,
  variationBusy,
}: {
  outfit: Outfit;
  settings?: Settings;
  onVariation?: (o: Outfit) => void;
  onAlternative?: (o: Outfit, aesthetic: string) => void;
  onDelete?: () => void;
  variationBusy?: boolean;
}) {
  const all = useLiveQuery(() => db.items.toArray(), []);
  const wornLogs = useLiveQuery(() => db.wears.where("outfitId").equals(outfit.id).toArray(), [outfit.id]);
  const today = localDate();
  const wornToday = !!wornLogs?.some((w) => w.date === today);
  const [swapId, setSwapId] = useState<string | null>(null);
  const [openTip, setOpenTip] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [err, setErr] = useState("");
  const [elevating, setElevating] = useState(false);
  const [hairMakeup, setHairMakeup] = useState(false);
  const [elevErr, setElevErr] = useState("");
  const [imgBusy, setImgBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [elevOpen, setElevOpen] = useState(false);
  if (!all) return null;
  const items = new Map(all.map((i) => [i.id, i]));
  const update = (patch: Partial<Outfit>) => db.outfits.update(outfit.id, patch);
  const edit = (next: Outfit) => update({ items: next.items, stale: true });

  const refs = [...outfit.items].sort((a, b) => rank(a.role) - rank(b.role));

  async function refresh() {
    if (!settings) return;
    setErr("");
    setRefreshing(true);
    try {
      const notes = await refreshNotes(
        { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs },
        outfit,
        items,
      );
      await update({ ...notes, stale: false });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  }

  async function elevate() {
    if (!settings) return;
    setElevErr("");
    setElevating(true);
    try {
      const elevation = await elevateLook(
        { apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs },
        outfit,
        all!,
        { preferences: preferenceText(settings), hairMakeup },
      );
      await update({ elevation });
      setElevOpen(true);
    } catch (e) {
      setElevErr((e as Error).message);
    } finally {
      setElevating(false);
    }
  }
  const inLook = new Set(outfit.items.map((r) => r.itemId));
  const el = outfit.elevation;

  return (
    <article className="card p-4 sm:p-5">
      <header className="mb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {refs.length > 0 && refs.every((r) => items.has(r.itemId)) && (
              <span className="mb-1.5 inline-block rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-100">✓ from your wardrobe</span>
            )}
            <h3 className="font-display text-[1.7rem] leading-tight">{outfit.name}</h3>
            <p className="text-sm text-stone-500">{[outfit.occasion ? `Perfect for ${outfit.occasion}` : "", outfit.aesthetic].filter(Boolean).join(" • ")}</p>
          </div>
          <button
            type="button"
            aria-label="Favourite this look"
            aria-pressed={!!outfit.favourite}
            onClick={() => update({ favourite: !outfit.favourite })}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-sm ${outfit.favourite ? "bg-brand text-white" : "bg-white text-brand"}`}
          >
            <HeartIcon className="h-5 w-5" filled={!!outfit.favourite} />
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-xs text-stone-600" data-testid="look-facts">
          <span className="rounded-full border border-stone-200 bg-white/70 px-3 py-1">{outfit.items.length} {outfit.items.length === 1 ? "piece" : "pieces"}</span>
          <span className="rounded-full border border-stone-200 bg-white/70 px-3 py-1">{wornLogs?.length ? `Worn ${wornLogs.length} ${wornLogs.length === 1 ? "time" : "times"}` : "Not worn yet"}</span>
        </div>
      </header>
      <LookBoard outfit={outfit} byId={items} label={outfit.aesthetic || undefined} className="mt-3" />

      {outfit.stale && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">
          <span>You changed this look, so the notes below may be out of date.</span>
          {settings && (
            <Btn variant="ghost" onClick={refresh} disabled={refreshing}>
              {refreshing ? "Refreshing…" : "Refresh notes"}
            </Btn>
          )}
        </div>
      )}
      {err && <p className="mt-2 text-xs text-red-700">{err}</p>}
      {outfit.warnings.length > 0 && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">Heads up: {outfit.warnings.join("; ")}.</p>
      )}
      {outfit.stylingInstructions.length > 0 && (
        <div className="mt-5" data-testid="how-to-style">
          <p className="font-display text-xl">How to wear it</p>
          <ul className="mt-2 grid grid-cols-3 gap-2">
            {outfit.stylingInstructions.slice(0, 6).map((s, i) => {
              const open = openTip === i;
              return (
                <li key={i} className={open ? "col-span-3" : ""}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-label={`Style tip: ${s}`}
                    data-testid="style-tip"
                    onClick={() => setOpenTip(open ? null : i)}
                    className={`flex w-full gap-1.5 rounded-2xl p-1 text-center ${open ? "flex-row items-center bg-lavender/30 p-2.5 text-left" : "flex-col items-center"}`}
                  >
                    <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-lavender/40 text-2xl">{tipEmoji(s)}</span>
                    <span className={`text-[12px] leading-tight text-stone-700 ${open ? "text-[13px] leading-snug" : "line-clamp-3"}`}>{s}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-1 text-center text-[11px] text-stone-400">Tap a tip to read it in full</p>
        </div>
      )}
      <div className="mb-1.5 mt-5 flex items-center justify-between">
        <p className="font-display text-xl">Your pieces</p>
        <button type="button" aria-pressed={editing} onClick={() => setEditing((v) => !v)} className="rounded-full px-3 py-1 text-sm text-brand-dark hover:bg-brand-soft">
          {editing ? "Done" : "Edit outfit"}
        </button>
      </div>
      <div className="space-y-2.5 rounded-3xl bg-gradient-to-br from-blush/70 to-lavender/40 p-3" data-testid="board">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {refs.filter((r) => BIG.has(r.role)).map((r) => {
            const it = items.get(r.itemId);
            return (
              <div key={r.itemId} className="relative rounded-2xl bg-white p-1.5 shadow-sm" data-testid="tile">
                <button type="button" aria-label={`Details of ${it?.name ?? "item"}`} disabled={!it} onClick={() => setDetailId(r.itemId)} className="block w-full text-left">
                  {it ? <Thumb blob={it.image} alt={it.name} className="aspect-[3/4] w-full rounded-xl" /> : <div className="flex aspect-[3/4] items-center justify-center text-xs text-stone-400">deleted</div>}
                  <p className="mt-1 line-clamp-2 text-center text-[12px] leading-tight text-stone-700">{it?.name ?? "Missing item"}</p>
                </button>
                <span aria-hidden title="From your wardrobe" className="absolute left-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-white/90 text-[10px] text-emerald-600 shadow">✓</span>
                <div className="absolute right-2 top-2 flex gap-1">
                  <button title="Swap for another piece" aria-label={`Swap ${it?.name ?? "item"}`} onClick={() => setSwapId(r.itemId)} className="rounded-full bg-white/90 px-1.5 text-xs text-stone-500 shadow hover:bg-stone-100">
                    ↻
                  </button>
                  {editing && REMOVABLE.has(r.role) && (
                    <button title="Remove from this look" aria-label={`Remove ${it?.name ?? "item"}`} onClick={() => edit(removeItem(outfit, r.itemId))} className="rounded-full bg-white/90 px-1.5 text-xs shadow hover:bg-stone-100">
                      ✕
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {refs.some((r) => !BIG.has(r.role)) && (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {refs.filter((r) => !BIG.has(r.role)).map((r) => {
              const it = items.get(r.itemId);
              return (
                <div key={r.itemId} className="relative rounded-xl bg-white p-1 shadow-sm" data-testid="tile">
                  <button type="button" aria-label={`Details of ${it?.name ?? "item"}`} disabled={!it} onClick={() => setDetailId(r.itemId)} className="block w-full text-left">
                    {it ? <Thumb blob={it.image} alt={it.name} className="aspect-square w-full rounded-lg" /> : <div className="flex aspect-square items-center justify-center text-xs text-stone-400">deleted</div>}
                    <p className="mt-0.5 line-clamp-1 text-center text-[10px] text-stone-600">{it?.name ?? "Missing item"}</p>
                  </button>
                  <div className="absolute right-0.5 top-0.5 flex gap-0.5">
                    <button title="Swap for another piece" aria-label={`Swap ${it?.name ?? "item"}`} onClick={() => setSwapId(r.itemId)} className="rounded-full bg-white/90 px-1 text-[10px] text-stone-500 shadow hover:bg-stone-100">
                      ↻
                    </button>
                    {editing && (
                      <button title="Remove from this look" aria-label={`Remove ${it?.name ?? "item"}`} onClick={() => edit(removeItem(outfit, r.itemId))} className="rounded-full bg-white/90 px-1 text-[10px] shadow hover:bg-stone-100">
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {editing && (
          <button onClick={() => setAdding(true)} className="w-full rounded-xl border border-dashed border-brand/30 py-1.5 text-xs text-stone-600 hover:border-brand">
            + add piece
          </button>
        )}
      </div>

      {outfit.whyItWorks && (
        <div className="mt-4 rounded-2xl bg-lavender/25 p-3" data-testid="why">
          <div className="flex items-start justify-between gap-2">
            <p className="font-display text-xl">Why it works</p>
            {shortReasons(outfit.whyItWorks, 12).length > 1 && (
              <button type="button" aria-expanded={whyOpen} onClick={() => setWhyOpen((v) => !v)} className="text-sm text-brand-dark">
                {whyOpen ? "Show less ↑" : "Read more ↓"}
              </button>
            )}
          </div>
          <ul className="mt-1.5 space-y-1.5">
            {shortReasons(outfit.whyItWorks, whyOpen ? 12 : 1).map((s, i) => (
              <li key={i} className="flex gap-2 text-sm text-stone-700">
                <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lavender/60 text-[11px] text-brand-dark">✓</span>
                {s}
              </li>
            ))}
          </ul>
        </div>
      )}
      {outfit.accessoryNote && <p className="mt-3 text-sm italic text-stone-600">{outfit.accessoryNote}</p>}
      {outfit.optionalAdditions.length > 0 && (
        <div className="mt-4" data-testid="accessories">
          <p className="font-display text-xl">Complete the look</p>
          <p className="text-xs text-stone-500">Optional, not in your wardrobe unless it says you own one</p>
          <ul className="-mx-1 mt-2 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
            {outfit.optionalAdditions.map((s, i) => {
              const c = accessoryCard(s, outfit, all);
              const on = c.owned ? inLook.has(c.owned.id) : false;
              return (
                <li key={i} className="flex w-64 shrink-0 snap-start gap-3 rounded-2xl border border-lavender/60 bg-white/70 p-2.5" data-testid="accessory-card">
                  {c.owned ? <Thumb blob={c.owned.thumb} alt={c.owned.name} className="h-14 w-14 shrink-0 rounded-xl" /> : <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-blush/60 text-2xl">{c.emoji}</span>}
                  <div className="min-w-0 grow text-sm">
                    <p className="font-medium text-stone-800">{s}</p>
                    {c.owned ? (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-emerald-700">You own: {c.owned.name}</span>
                        <button className="rounded-full bg-brand px-3 py-0.5 text-xs text-white disabled:opacity-60" disabled={on} onClick={() => edit(addItem(outfit, c.owned!))}>
                          {on ? "Added ✓" : "Add to look"}
                        </button>
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-stone-500">
                        Not in your wardrobe ·{" "}
                        <a className="underline" href={imageSearchUrl(s)} target="_blank" rel="noreferrer">
                          photos
                        </a>
                        {" · "}
                        <a className="underline" href={shopSearchUrl(s)} target="_blank" rel="noreferrer">
                          shop
                        </a>
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {onVariation && (
        <button type="button" disabled={variationBusy} onClick={() => onVariation(outfit)} className="mt-4 w-full rounded-full border border-lavender bg-white/70 py-2 text-sm text-stone-800 hover:border-brand disabled:opacity-50">
          {variationBusy ? "Styling…" : "Another like this"}
        </button>
      )}
      <MoreIdeas>
      {onAlternative && settings && (
        <div className="mt-4" data-testid="alternatives">
          <p className="font-display text-xl">Try it differently</p>
          <p className="text-xs text-stone-500">The same pieces, styled another way</p>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {altAesthetics(outfit.aesthetic).map((a) => (
              <button key={a} type="button" disabled={variationBusy} onClick={() => onAlternative(outfit, a)} className="shrink-0 rounded-2xl border border-lavender/70 bg-white/70 px-4 py-2 text-sm text-stone-800 hover:border-brand disabled:opacity-50">
                {a}
              </button>
            ))}
          </div>
        </div>
      )}
      {settings && (
        <div className="mt-4 rounded-3xl border border-lavender/60 bg-gradient-to-br from-white/80 to-blush/50 p-3" data-testid="elevate">
          <div className="flex items-center gap-3">
            <div className="flex shrink-0 -space-x-2" data-testid="elevate-strip">
              {refs.slice(0, 3).map((r) => {
                const it = items.get(r.itemId);
                return it ? <Thumb key={r.itemId} blob={it.thumb} alt="" className="h-12 w-12 rounded-xl" /> : null;
              })}
            </div>
            <div className="min-w-0 grow">
              <p className="font-display text-lg leading-tight">Elevate this look</p>
              <p className="line-clamp-2 text-xs text-stone-600">{el?.verdict || "Get a stylist's upgrade: what to add, take off or change."}</p>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Btn variant="ghost" onClick={elevate} disabled={elevating}>
              {elevating ? "Elevating…" : el ? "Elevate again" : "✨ Elevate this look"}
            </Btn>
          {el && (
              <button type="button" aria-expanded={elevOpen} onClick={() => setElevOpen((v) => !v)} className="text-sm text-brand-dark">
                {elevOpen ? "Hide transformation ↑" : "See transformation →"}
              </button>
            )}
            <label className="flex items-center gap-1.5 text-xs text-stone-600">
              <input type="checkbox" checked={hairMakeup} onChange={(e) => setHairMakeup(e.target.checked)} />
              include hair &amp; makeup ideas
            </label>
          </div>
          {elevErr && <p className="mt-2 text-xs text-red-700">{elevErr}</p>}
          {el && elevOpen && (
            <div className="mt-3 space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm text-stone-700" data-testid="elevate-result">
              {el.verdict && <p>{el.verdict}</p>}
              {(() => {
                const plan = previewPlan(outfit, el, items);
                if (!plan.add.length && !plan.remove.length && !plan.missing.length) return null;
                const tile = (r: { itemId: string; role: string }, mode: "keep" | "add" | "remove") => {
                  const it = items.get(r.itemId);
                  if (!it) return null;
                  const ring = mode === "add" ? "ring-2 ring-emerald-500" : mode === "remove" ? "opacity-40 ring-2 ring-red-300" : "";
                  return (
                    <div key={`${mode}-${r.itemId}`} className={`relative rounded-lg bg-white p-1.5 ${ring}`} data-testid={`pv-${mode}`}>
                      <Thumb blob={it.image} alt={it.name} className={`${BIG.has(r.role) ? "aspect-[3/4]" : "aspect-square"} w-full rounded ${mode === "remove" ? "grayscale" : ""}`} />
                      <p className={`mt-1 truncate text-[11px] text-stone-600 ${mode === "remove" ? "line-through" : ""}`}>{it.name}</p>
                      {mode !== "keep" && (
                        <span className={`absolute left-1 top-1 rounded px-1.5 text-[10px] font-semibold text-white ${mode === "add" ? "bg-emerald-600" : "bg-red-500"}`}>
                          {mode === "add" ? "+ add" : "take off"}
                        </span>
                      )}
                    </div>
                  );
                };
                const sorted = (xs: { itemId: string; role: string }[]) => [...xs].sort((a, b) => rank(a.role) - rank(b.role));
                return (
                  <div data-testid="preview">
                    <div className="mb-3 rounded-2xl bg-white/70 p-2.5" data-testid="before">
                      <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Before</p>
                      <div className="mt-1.5 flex gap-1.5 overflow-x-auto">
                        {sorted(outfit.items).map((r) => {
                          const it = items.get(r.itemId);
                          return it ? <Thumb key={r.itemId} blob={it.thumb} alt="" className="h-12 w-12 shrink-0 rounded-lg" /> : null;
                        })}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">After: the elevated look</p>
                      <span className="grow" />
                      {(plan.add.length > 0 || plan.remove.length > 0) && (
                        <Btn variant="ghost" onClick={() => edit(applyAll(outfit, el, items))}>
                          Apply all
                        </Btn>
                      )}
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2 rounded-xl bg-stone-100 p-3 sm:grid-cols-4">
                      {sorted(plan.keep).map((r) => tile(r, "keep"))}
                      {sorted(plan.add).map((r) => tile(r, "add"))}
                      {sorted(plan.remove).map((r) => tile(r, "remove"))}
                      {plan.missing.map((m, i) => (
                        <a
                          key={i}
                          href={imageSearchUrl(m.query)}
                          target="_blank"
                          rel="noreferrer"
                          title={`See photos of "${m.query}"`}
                          className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-stone-300 bg-white p-2 text-center text-[11px] text-stone-600 hover:border-stone-500"
                          data-testid="pv-missing"
                        >
                          <span className="text-xl">🛍️</span>
                          <span className="mt-1 font-medium">{m.name}</span>
                          <span className="text-stone-400">not owned · see photos</span>
                        </a>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs" data-testid="changes">
                      <span className="text-stone-500">What changed:</span>
                      {plan.add.map((r) => (
                        <span key={`a${r.itemId}`} className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">+ {items.get(r.itemId)?.name}</span>
                      ))}
                      {plan.remove.map((r) => (
                        <span key={`r${r.itemId}`} className="rounded-full bg-red-50 px-2 py-0.5 text-red-800">− {items.get(r.itemId)?.name}</span>
                      ))}
                      {plan.missing.map((m, i) => (
                        <span key={`m${i}`} className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-700">+ {m.name} (not owned)</span>
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] text-stone-400">Green = from your wardrobe, red = suggested off, dashed = not owned (opens an image search, not a product).</p>
                  </div>
                );
              })()}
              {el.adds.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">From your wardrobe: add</p>
                  <ul className="mt-1 space-y-1.5">
                    {el.adds.map((a) => {
                      const it = items.get(a.itemId);
                      if (!it) return null;
                      const on = inLook.has(a.itemId);
                      return (
                        <li key={a.itemId} className="flex items-center gap-2" data-testid="elevate-add">
                          <Thumb blob={it.thumb} alt={it.name} className="h-10 w-10 rounded" />
                          <span className="grow">
                            <b>{it.name}</b>: {a.reason}
                          </span>
                          <Btn variant={on ? "primary" : "ghost"} disabled={on} onClick={() => edit(applyAdd(outfit, it))}>
                            {on ? "Added ✓" : "Add"}
                          </Btn>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {el.removes.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Consider taking off</p>
                  <ul className="mt-1 space-y-1.5">
                    {el.removes.map((a) => {
                      const it = items.get(a.itemId);
                      if (!it) return null;
                      const on = inLook.has(a.itemId);
                      return (
                        <li key={a.itemId} className="flex items-center gap-2" data-testid="elevate-remove">
                          <span className="grow">
                            <b>{it.name}</b>: {a.reason}
                          </span>
                          <Btn variant="ghost" disabled={!on} onClick={() => edit(applyRemove(outfit, a.itemId))}>
                            {on ? "Remove" : "Removed ✓"}
                          </Btn>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {el.adjustments.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Styling moves</p>
                  <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                    {el.adjustments.map((s, i) => (
                      <li key={i} className="flex gap-2 rounded-xl bg-white/80 px-2.5 py-1.5">
                        <span aria-hidden className="text-brand">✦</span>
                        {s}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {el.hairMakeup.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Hair &amp; makeup (optional)</p>
                  <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                    {el.hairMakeup.map((s, i) => (
                      <li key={i} className="flex gap-2 rounded-xl bg-white/80 px-2.5 py-1.5">
                        <span aria-hidden>💄</span>
                        {s}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {el.missing.length > 0 && (
                <div className="rounded-lg border border-dashed border-stone-300 p-2" data-testid="elevate-missing">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Not in your wardrobe (optional)</p>
                  <ul className="mt-1 space-y-1">
                    {el.missing.map((m, i) => (
                      <li key={i}>
                        <b>{m.name}</b>: {m.why}{" "}
                        <a className="text-stone-900 underline" href={shopSearchUrl(m.query)} target="_blank" rel="noreferrer">
                          shop
                        </a>
                        {" · "}
                        <a className="text-stone-900 underline" href={imageSearchUrl(m.query)} target="_blank" rel="noreferrer">
                          photos
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-[11px] text-stone-400">
                Suggestions come from the stylist model's general knowledge, not live trend research. Owned pieces are checked against your wardrobe; shopping links are plain searches, not products.
              </p>
            </div>
          )}
        </div>
      )}
      </MoreIdeas>
      {!!wornLogs?.length && (
        <div className="mt-3 text-xs text-stone-500" data-testid="worn-note">
          <p>Worn {wornLogs.length}×</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {[...wornLogs]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 6)
              .map((w) => (
                <li key={w.id} className="flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5">
                  {w.date}
                  <button aria-label={`Remove worn entry ${w.date}`} title="Remove this entry" className="text-stone-400 hover:text-red-700" onClick={() => deleteWear(w.id)}>
                    ✕
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}
      <footer className="sticky bottom-[4.75rem] z-10 mt-4 rounded-3xl bg-white/90 p-2 shadow-lg shadow-brand/10 ring-1 ring-lavender/50 backdrop-blur md:bottom-3" data-testid="actions">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => (wornToday ? undoWornToday(outfit.id) : logOutfitWorn(outfit))} className={`grow rounded-full whitespace-nowrap px-3 py-2.5 text-[13px] font-medium ${wornToday ? "bg-brand text-white" : "bg-brand-soft text-brand-dark"}`}>
            {wornToday ? "Worn today ✓" : "I wore this"}
          </button>
          <button type="button" onClick={() => update({ saved: !outfit.saved })} className={`flex items-center gap-1.5 rounded-full whitespace-nowrap px-3 py-2.5 text-[13px] ${outfit.saved ? "bg-brand text-white" : "border border-stone-200 bg-white text-stone-700"}`}>
            <BookmarkIcon className="h-4 w-4" filled={outfit.saved} />
            {outfit.saved ? "Saved ✓" : "Save look"}
          </button>
          <button
            type="button"
            disabled={imgBusy}
            aria-label="Save as image"
            title="Save or share as an image"
            className="rounded-full border border-stone-200 bg-white whitespace-nowrap px-3 py-2.5 text-[13px] text-stone-700 disabled:opacity-60"
            onClick={async () => {
              setImgBusy(true);
              setErr("");
              try {
                await exportBoard(outfit, items);
              } catch (e) {
                setErr(`Couldn't save the image: ${(e as Error).message}`);
              } finally {
                setImgBusy(false);
              }
            }}
          >
            {imgBusy ? "Saving…" : "Share"}
          </button>
          <div className="relative">
            <button type="button" aria-label="More" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)} className="flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 bg-white text-lg text-stone-700">
              ⋯
            </button>
            {moreOpen && (
              <div role="menu" className="absolute bottom-12 right-0 z-20 w-48 rounded-2xl bg-white p-1.5 text-sm shadow-xl ring-1 ring-stone-200">
                <button role="menuitem" className={`block w-full rounded-xl px-3 py-2 text-left hover:bg-stone-50 ${outfit.feedback === "like" ? "bg-brand-soft" : ""}`} onClick={() => { update({ feedback: outfit.feedback === "like" ? null : "like" }); setMoreOpen(false); }}>
                  👍 More like this
                </button>
                <button role="menuitem" className={`block w-full rounded-xl px-3 py-2 text-left hover:bg-stone-50 ${outfit.feedback === "dislike" ? "bg-brand-soft" : ""}`} onClick={() => { update({ feedback: outfit.feedback === "dislike" ? null : "dislike" }); setMoreOpen(false); }}>
                  👎 Not for me
                </button>
                {onDelete && (
                  <button role="menuitem" className="block w-full rounded-xl px-3 py-2 text-left text-red-700 hover:bg-red-50" onClick={() => { setMoreOpen(false); onDelete(); }}>
                    Delete look
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </footer>

      {detailId && items.get(detailId) && <ItemEditor key={detailId} item={items.get(detailId)!} bgModel={settings?.bgModel ?? "briaai/RMBG-1.4"} onClose={() => setDetailId(null)} />}
      {swapId && (
        <Picker
          title="Swap for…"
          options={swapCandidates(outfit, swapId, all)}
          onClose={() => setSwapId(null)}
          onPick={(it) => {
            edit(swapItem(outfit, swapId, it));
            setSwapId(null);
          }}
        />
      )}
      {adding && (
        <Picker
          title="Add a piece"
          options={addableItems(outfit, all)}
          onClose={() => setAdding(false)}
          onPick={(it) => {
            edit(addItem(outfit, it));
            setAdding(false);
          }}
        />
      )}
    </article>
  );
}
