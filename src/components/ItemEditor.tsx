import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { costPerWear, money, parsePrice } from "../lib/cost";
import { localDate, logItemWorn, removeItemFromWear, undoItemWornToday, wearLabel, wearStats } from "../lib/wear";
import { rebuildImage } from "../lib/pipeline";
import { detectFit } from "../lib/classify";
import { blobToBase64 } from "../lib/image";
import { CATEGORIES, type Category, type WardrobeItem } from "../types";
import { TagPicker } from "./TagPicker";
import { OCCASION_TAGS, SEASON_TAGS, STYLE_TAGS, SUBCATEGORIES, usedTags, vocabulary } from "../lib/tagvocab";
import { Btn, Field, Modal, Thumb, inputCls } from "./ui";

const csv = (s: string) => [...new Set(s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean))];

export function ItemEditor({
  item,
  bgModel,
  ai,
  onClose,
  onStyle,
  onMix,
}: {
  item: WardrobeItem;
  bgModel: string;
  ai?: { apiKey: string; model: string; requestIntervalMs: number };
  onClose: () => void;
  onStyle?: (id: string) => void;
  onMix?: (id: string) => void;
}) {
  const [f, setF] = useState({
    name: item.name,
    category: item.category,
    subcategory: item.subcategory,
    colours: item.colours.join(", "),
    pattern: item.pattern,
    material: item.material,
    fit: item.fit,
    silhouette: item.silhouette,
    styleTags: item.styleTags.join(", "),
    seasonTags: item.seasonTags.join(", "),
    occasionTags: item.occasionTags.join(", "),
    brand: item.brand,
    notes: item.notes,
    tags: (item.tags ?? []).join(", "),
    price: item.price === undefined ? "" : String(item.price),
    purchaseDate: item.purchaseDate ?? "",
  });
  const origUrl = useMemo(() => (item.original ? URL.createObjectURL(item.original) : undefined), [item.original]);
  useEffect(() => () => (origUrl ? URL.revokeObjectURL(origUrl) : undefined), [origUrl]);
  const [showOriginal, setShowOriginal] = useState(false);
  const [photoBusy, setPhotoBusy] = useState("");
  const [photoMsg, setPhotoMsg] = useState("");
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const everything = useLiveQuery(() => db.items.toArray(), []) ?? [];
  const today = localDate();
  const stat = wears ? wearStats(wears).get(item.id) : undefined;
  const wornToday = stat?.last === today;
  const history = (wears ?? [])
    .filter((w) => w.itemIds.includes(item.id))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  const [fitBusy, setFitBusy] = useState(false);
  const [fitMsg, setFitMsg] = useState("");

  async function detect() {
    if (!ai?.apiKey) return;
    setFitBusy(true);
    setFitMsg("");
    try {
      const r = await detectFit(ai, await blobToBase64(item.thumb), item.thumb.type || "image/png");
      if (!r) setFitMsg("Couldn't tell from the photo.");
      else {
        setF((p) => ({ ...p, fit: r.fit, silhouette: r.silhouette || p.silhouette }));
        setFitMsg(`Detected: ${r.fit}${r.silhouette ? `, ${r.silhouette}` : ""}. Press Save to keep it.`);
      }
    } catch (e) {
      setFitMsg((e as Error).message);
    } finally {
      setFitBusy(false);
    }
  }

  async function save() {
    await db.items.update(item.id, {
      name: f.name.trim() || "Untitled item",
      category: f.category as Category,
      subcategory: f.subcategory.trim().toLowerCase(),
      colours: csv(f.colours),
      pattern: f.pattern.trim().toLowerCase(),
      material: f.material.trim().toLowerCase(),
      fit: f.fit.trim().toLowerCase(),
      silhouette: f.silhouette.trim().toLowerCase(),
      styleTags: csv(f.styleTags),
      seasonTags: csv(f.seasonTags),
      occasionTags: csv(f.occasionTags),
      brand: f.brand.trim(),
      notes: f.notes.trim(),
      tags: csv(f.tags),
      price: parsePrice(f.price),
      purchaseDate: f.purchaseDate || undefined,
      needsReview: false,
      updatedAt: Date.now(),
    });
    onClose();
  }

  async function rebuild(mode: "cutout" | "full") {
    setPhotoMsg("");
    setPhotoBusy(mode === "cutout" ? "Cutting out the background…" : "Restoring the full photo…");
    try {
      await rebuildImage(item, mode, bgModel, setPhotoBusy);
      setShowOriginal(false);
      setPhotoMsg(mode === "cutout" ? "Background removed again." : "Using the full photo, background included.");
    } catch (e) {
      setPhotoMsg(`Couldn't do that: ${(e as Error).message}`);
    } finally {
      setPhotoBusy("");
    }
  }

  async function remove() {
    if (!confirm(`Delete "${item.name}"? Saved looks that use it will show it as missing.`)) return;
    await db.items.delete(item.id);
    onClose();
  }

  return (
    <Modal onClose={onClose}>
      <div className="mb-4 flex gap-4">
        <div className="shrink-0">
          <Thumb blob={showOriginal && item.original ? item.original : item.image} alt={item.name} className="h-32 w-32 rounded-lg" />
          {item.original && (
            <button type="button" className="mt-1 w-32 text-center text-xs text-stone-500 underline" data-testid="toggle-original" onClick={() => setShowOriginal(!showOriginal)}>
              {showOriginal ? "Show cutout" : "Show original photo"}
            </button>
          )}
        </div>
        <div className="grow">
          <h2 className="font-display text-2xl">Edit item</h2>
          <p className="text-sm text-stone-600">AI-filled details can be wrong. Fix anything, then save.</p>
          <p className="mt-1 text-xs text-stone-500" data-testid="item-wear">{wears ? wearLabel(stat, today) : ""}</p>
          {(() => {
            const price = parsePrice(f.price);
            if (price === undefined || !wears) return null;
            const cpw = costPerWear(price, stat?.count ?? 0);
            return (
              <p className="text-xs text-stone-500" data-testid="item-cpw">
                {cpw === null ? `${money(price)} · not worn yet, so no cost per wear` : `${money(price)} · ${money(cpw)} per wear so far`}
              </p>
            );
          })()}
          {item.sourceUrl && /^https?:\/\//i.test(item.sourceUrl) && (
            <p className="text-xs" data-testid="item-source">
              <a className="underline" href={item.sourceUrl} target="_blank" rel="noreferrer noopener">
                View product page
              </a>
            </p>
          )}
          {!!history.length && (
            <ul className="mt-1 flex flex-wrap gap-1.5 text-xs text-stone-500" data-testid="item-wear-history">
              {history.map((w) => (
                <li key={w.id} className="flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5">
                  {w.date}
                  <button aria-label={`Remove worn entry ${w.date}`} title="Remove this entry" className="text-stone-400 hover:text-red-700" onClick={() => removeItemFromWear(w.id, item.id)}>
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          {item.original && (
            <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="photo-tools">
              <Btn variant="ghost" disabled={!!photoBusy} onClick={() => rebuild("cutout")}>
                Re-cut background
              </Btn>
              <Btn variant="ghost" disabled={!!photoBusy} onClick={() => rebuild("full")}>
                Use full photo
              </Btn>
              <a className="text-xs underline" data-testid="download-original" href={origUrl} download={`${item.name || "item"}-original.jpg`}>
                Download original
              </a>
            </div>
          )}
          {(photoBusy || photoMsg) && <p className="text-xs text-stone-600" data-testid="photo-msg">{photoBusy || photoMsg}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn variant="ghost" onClick={() => (wornToday ? undoItemWornToday(item.id) : logItemWorn(item.id))}>
              {wornToday ? "Worn today ✓" : "Wore it today"}
            </Btn>
            <Btn variant="ghost" onClick={() => db.items.update(item.id, { favourite: !item.favourite })}>
              {item.favourite ? "★ Favourite" : "☆ Favourite"}
            </Btn>
            {onStyle && (
              <Btn variant="ghost" onClick={() => onStyle(item.id)}>
                Style this item
              </Btn>
            )}
            {onMix && (
              <Btn variant="ghost" onClick={() => onMix(item.id)}>
                Mix &amp; match this item
              </Btn>
            )}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Name">
          <input className={inputCls} value={f.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Category">
          <select className={inputCls} value={f.category} onChange={(e) => set("category", e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field group label="Subcategory">
          <TagPicker id="subcategory" single value={f.subcategory} onChange={(v) => set("subcategory", v)} suggestions={vocabulary(SUBCATEGORIES[f.category] ?? [], usedTags(everything.filter((i) => i.category === f.category), (i) => [i.subcategory]))} />
        </Field>
        <Field label="Colours (comma separated, main first)">
          <input className={inputCls} value={f.colours} onChange={(e) => set("colours", e.target.value)} />
        </Field>
        <Field label="Pattern">
          <input className={inputCls} value={f.pattern} onChange={(e) => set("pattern", e.target.value)} />
        </Field>
        <Field label="Material">
          <input className={inputCls} value={f.material} onChange={(e) => set("material", e.target.value)} />
        </Field>
        <Field group label="Fit">
          <div className="mb-1.5 flex flex-wrap gap-1.5" data-testid="fit-chips">
            {["fitted", "regular", "relaxed", "loose", "oversized"].map((x) => (
              <button key={x} type="button" aria-pressed={f.fit.trim().toLowerCase() === x} onClick={() => set("fit", x)} className={`rounded-full px-3 py-1 text-xs capitalize ${f.fit.trim().toLowerCase() === x ? "bg-brand text-white" : "bg-white text-stone-600 shadow-sm"}`}>
                {x}
              </button>
            ))}
            {ai?.apiKey && (
              <button type="button" onClick={detect} disabled={fitBusy} className="rounded-full px-3 py-1 text-xs text-brand-dark underline disabled:opacity-50">
                {fitBusy ? "Checking…" : "Detect from photo"}
              </button>
            )}
          </div>
          <input className={inputCls} value={f.fit} onChange={(e) => set("fit", e.target.value)} />
          {fitMsg && <p className="mt-1 text-xs text-stone-600">{fitMsg}</p>}
        </Field>
        <Field label="Silhouette">
          <input className={inputCls} value={f.silhouette} onChange={(e) => set("silhouette", e.target.value)} />
        </Field>
        <Field group label="Style tags">
          <TagPicker id="style" value={f.styleTags} onChange={(v) => set("styleTags", v)} suggestions={vocabulary(STYLE_TAGS, usedTags(everything, (i) => i.styleTags))} />
        </Field>
        <Field group label="Season tags">
          <TagPicker id="season" value={f.seasonTags} onChange={(v) => set("seasonTags", v)} suggestions={vocabulary(SEASON_TAGS, usedTags(everything, (i) => i.seasonTags))} />
        </Field>
        <Field group label="Occasion tags">
          <TagPicker id="occasion" value={f.occasionTags} onChange={(v) => set("occasionTags", v)} suggestions={vocabulary(OCCASION_TAGS, usedTags(everything, (i) => i.occasionTags))} />
        </Field>
        <Field group label="Brand (optional)">
          <TagPicker id="brand" single value={f.brand} onChange={(v) => set("brand", v)} suggestions={vocabulary([], usedTags(everything, (i) => [i.brand], true))} />
        </Field>
        <Field group label="Your own tags (e.g. wedding guest, office)">
          <TagPicker id="own" value={f.tags} onChange={(v) => set("tags", v)} suggestions={vocabulary([], usedTags(everything, (i) => i.tags ?? []))} />
        </Field>
        <Field label="Price paid, $ (optional)">
          <input id="item-price" className={inputCls} inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} placeholder="e.g. 59.90" />
        </Field>
        <Field label="Purchase date (optional)">
          <input id="item-date" type="date" className={inputCls} value={f.purchaseDate} onChange={(e) => set("purchaseDate", e.target.value)} />
        </Field>
      </div>
      <div className="mt-3">
        <Field label="Notes (e.g. runs small, dry clean only)">
          <textarea className={inputCls} rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
      </div>
      <div className="mt-5 flex justify-between">
        <Btn variant="danger" onClick={remove}>
          Delete
        </Btn>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn onClick={save}>Save</Btn>
        </div>
      </div>
    </Modal>
  );
}
