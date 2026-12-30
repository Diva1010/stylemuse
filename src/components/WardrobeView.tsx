import { useEffect, useMemo, useState } from "react";
import type React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { NO_FILTERS, activeFilterCount, addedRecently, facets, matchesFilters, type Filters } from "../lib/filters";
import { isNeglected, localDate, wearLabel, wearStats } from "../lib/wear";
import { CATEGORIES, type Settings, type WardrobeItem } from "../types";
import { AddItems } from "./AddItems";
import { ClosetRoom } from "./closet/ClosetRoom";
import { closetSet } from "../lib/closet";
import { normaliseProfile } from "../lib/profile";
import { ItemEditor } from "./ItemEditor";
import { PhotoSettings } from "./PhotoSettings";
import { Btn, Chip, Thumb, inputCls } from "./ui";
import { BagIcon, CoatIcon, DressIcon, GridIcon, HeartIcon, PlusIcon, SearchIcon, ShoeIcon, TopIcon, BottomIcon, SparkleIcon } from "./icons";

const CAT_UI: Record<string, { label: string; icon: (p: { className?: string }) => React.JSX.Element }> = {
  top: { label: "Tops", icon: TopIcon },
  bottom: { label: "Bottoms", icon: BottomIcon },
  dress: { label: "Dresses", icon: DressIcon },
  outerwear: { label: "Outerwear", icon: CoatIcon },
  shoes: { label: "Shoes", icon: ShoeIcon },
  accessory: { label: "Accessories", icon: BagIcon },
  other: { label: "Other", icon: SparkleIcon },
};

const VIEW_KEY = "stylemuse.wardrobeView";
type View = "walkin" | "grid";
const savedView = (): View => {
  try {
    return localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "walkin";
  } catch {
    return "walkin";
  }
};

export function WardrobeView({
  settings,
  onStyle,
  onMix,
  onSettings,
  photosOpen,
  onPhotosClosed,
}: {
  settings: Settings;
  onStyle: (id: string) => void;
  onMix?: (id: string) => void;
  onSettings?: (s: Settings) => void;
  photosOpen?: boolean;
  onPhotosClosed?: () => void;
}) {
  const items = useLiveQuery(() => db.items.orderBy("createdAt").reverse().toArray(), []);
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const [idle, setIdle] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState<View>(savedView);
  const [finding, setFinding] = useState(false); // search and filters, opened from Walk-in
  const chooseView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* not remembered */
    }
  };
  const [photos, setPhotos] = useState(!!photosOpen);
  useEffect(() => {
    if (photosOpen) {
      setPhotos(true);
      onPhotosClosed?.();
    }
  }, [photosOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const [editId, setEditId] = useState<string | null>(null);

  const stats = useMemo(() => wearStats(wears ?? []), [wears]);
  const today = localDate();

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = (items ?? []).filter((i) => {
      if (cat !== "all" && i.category !== cat) return false;
      if (favOnly && !i.favourite) return false;
      if (idle && !isNeglected(i, stats.get(i.id), today)) return false;
      if (fresh && !addedRecently(i)) return false;
      if (!matchesFilters(i, filters)) return false;
      if (!needle) return true;
      return [i.name, i.subcategory, i.colours.join(" "), i.styleTags.join(" "), i.occasionTags.join(" "), (i.tags ?? []).join(" "), i.brand]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
    // "not worn lately" view: longest-idle first
    if (idle) {
      const ref = (i: (typeof list)[number]) => stats.get(i.id)?.last ?? localDate(new Date(i.createdAt));
      list.sort((a, b) => ref(a).localeCompare(ref(b)));
    }
    return list;
  }, [items, cat, q, favOnly, idle, fresh, filters, stats, today]);

  const fac = useMemo(() => facets(items ?? []), [items]);
  const nFilters = activeFilterCount(filters);
  const editing: WardrobeItem | undefined = items?.find((i) => i.id === editId);
  const review = (items ?? []).filter((i) => i.needsReview).length;

  const walkIn = view === "walkin";
  const narrowed = !!q.trim() || favOnly || idle || fresh || nFilters > 0 || cat !== "all";
  const controls = !walkIn || finding;
  // in Walk-in, a search or filter swaps the room for the matching pieces
  const grid = !walkIn || (finding && narrowed);
  const closeFinding = () => {
    setFinding(false);
    setQ("");
    setFavOnly(false);
    setIdle(false);
    setFresh(false);
    setFilters(NO_FILTERS);
    setShowFilters(false);
    setCat("all");
  };

  return (
    <section>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className={`font-display leading-tight md:text-[1.7rem] ${walkIn ? "text-[1.35rem]" : "text-[1.7rem]"}`}>{walkIn ? "My Walk-In Closet" : "My Wardrobe"}</h2>
          <p className="text-sm text-stone-500">{walkIn ? `${items?.length ?? 0} ${items?.length === 1 ? "item" : "items"} total • Click any section to open its rail` : "Your digital closet"}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
        {onSettings && (
          <button onClick={() => setPhotos(true)} aria-label="Photo settings" title="Photo settings" className="flex h-11 items-center justify-center rounded-full bg-white/80 px-2.5 text-xs md:px-3.5 md:text-sm text-stone-700 shadow-sm">
            Photo settings
          </button>
        )}
        <button onClick={() => setAdding(true)} aria-label="+ Add clothes" title="Add clothes" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-brand/30 transition hover:bg-brand-dark">
          <PlusIcon className="h-6 w-6" />
        </button>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex rounded-full bg-white/70 p-1 shadow-sm" role="group" aria-label="Wardrobe view">
          {(
            [
              ["walkin", "Walk-in"],
              ["grid", "Grid"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => chooseView(id)} className={`rounded-full px-4 py-1.5 text-sm ${view === id ? "bg-brand text-white" : "text-stone-600"}`}>
              {label}
            </button>
          ))}
        </div>
        {walkIn && (
          <button type="button" aria-expanded={finding} onClick={() => (finding ? closeFinding() : setFinding(true))} className="flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-2 text-sm text-stone-700 shadow-sm">
            <SearchIcon className="h-4 w-4" />
            {finding ? "Back to the closet" : "Search & filter"}
          </button>
        )}
      </div>
      {controls && (
      <>
      <div className="relative mb-3">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
        <input className={`${inputCls} rounded-full py-2.5 pl-11`} placeholder="Search name, colour, style…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <Chip active={favOnly} onClick={() => setFavOnly(!favOnly)}>
          ★ Favourites
        </Chip>
        <Chip active={idle} onClick={() => setIdle(!idle)}>
          Not worn lately
        </Chip>
        <Chip active={fresh} onClick={() => setFresh(!fresh)}>
          Recently added
        </Chip>
        <Chip active={showFilters || nFilters > 0} onClick={() => setShowFilters(!showFilters)}>
          Filters{nFilters ? ` (${nFilters})` : ""}
        </Chip>
      </div>
      {showFilters && (
        <div className="mb-4 flex flex-wrap items-center gap-2 card p-3" data-testid="filters">
          {(["colour", "season", "occasion", "style", "tag"] as const).map((k) => (
            <label key={k} className="flex items-center gap-1.5 text-sm text-stone-600">
              {k}
              <select
                id={`filter-${k}`}
                className={`${inputCls} w-auto py-1`}
                value={filters[k]}
                onChange={(e) => setFilters({ ...filters, [k]: e.target.value })}
              >
                <option value="">any</option>
                {fac[k].map(([v, n]) => (
                  <option key={v} value={v}>
                    {v} ({n})
                  </option>
                ))}
              </select>
            </label>
          ))}
          {nFilters > 0 && (
            <Btn variant="ghost" onClick={() => setFilters(NO_FILTERS)}>
              Clear filters
            </Btn>
          )}
        </div>
      )}
      </>
      )}
      {grid && filtered.length === 0 && (items?.length ?? 0) > 0 && (
        <p className="mb-3 text-sm text-stone-500" data-testid="no-match">
          Nothing matches these filters.
        </p>
      )}
      {controls && (
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1" data-testid="categories">
        {[{ id: "all", label: `All (${items?.length ?? 0})`, icon: GridIcon }, ...CATEGORIES.filter((c) => (items ?? []).some((i) => i.category === c) || cat === c).map((c) => ({ id: c as string, label: CAT_UI[c]?.label ?? c, count: (items ?? []).filter((i) => i.category === c).length, icon: CAT_UI[c]?.icon ?? GridIcon }))].map((c) => {
          const Icon = c.icon;
          const on = cat === c.id;
          return (
            <button key={c.id} onClick={() => setCat(c.id)} className={`flex min-w-[4.4rem] shrink-0 flex-col items-center gap-1 rounded-2xl border px-3 py-2 text-xs transition ${on ? "border-brand bg-brand text-white shadow-md shadow-brand/25" : "border-stone-200 bg-white text-stone-600 hover:border-lavender"}`}>
              <Icon className="h-6 w-6" />
              <span>{c.label}{"count" in c ? ` (${c.count})` : ""}</span>
            </button>
          );
        })}
      </div>
      )}
      {review > 0 && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {review} item{review > 1 ? "s are" : " is"} marked <b>review</b>: AI-filled details can be wrong. Tap an item to check it.
        </p>
      )}
      {grid && items && items.length === 0 && (
        <div className="card p-10 text-center text-stone-600">
          <p className="font-display text-xl text-stone-800">Your closet is empty</p>
          <p className="mt-1 text-sm">Add photos of your clothes to get started. You need at least a top and a bottom (or a dress) and shoes.</p>
        </div>
      )}
      {walkIn && !grid && items && <ClosetRoom items={items} set={closetSet(normaliseProfile(settings.profile).lens)} onAdd={() => setAdding(true)} onOpen={setEditId} onPin={onStyle} />}
      {grid && (
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {filtered.map((it) => (
          <button
            key={it.id}
            onClick={() => setEditId(it.id)}
            className="group relative overflow-hidden card text-left transition hover:-translate-y-0.5"
          >
            <Thumb blob={it.thumb} alt={it.name} className="aspect-square w-full" />
            <span
              role="button"
              aria-label={it.favourite ? `Remove ${it.name} from favourites` : `Favourite ${it.name}`}
              onClick={(e) => {
                e.stopPropagation();
                void db.items.update(it.id, { favourite: !it.favourite, updatedAt: Date.now() });
              }}
              className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow-sm ${it.favourite ? "text-rose" : "text-stone-400"}`}
            >
              <HeartIcon className="h-4.5 w-4.5" filled={it.favourite} />
            </span>
            {it.needsReview && (
              <span className="absolute left-2 top-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-900">review</span>
            )}
            <div className="p-2">
              <p className="truncate text-sm font-medium">{it.name}</p>
              <p className="truncate text-xs text-stone-500">
                {it.category}
                {it.colours[0] ? ` · ${it.colours[0]}` : ""}
              </p>
              <p className="truncate text-[11px] text-stone-400" data-testid="tile-wear">
                {wears ? wearLabel(stats.get(it.id), today) : ""}
              </p>
            </div>
          </button>
        ))}
      </div>
      )}
      {adding && <AddItems settings={settings} onClose={() => setAdding(false)} />}
      {photos && onSettings && <PhotoSettings settings={settings} onChange={onSettings} onClose={() => setPhotos(false)} />}
      {editing && (
        <ItemEditor
          key={editing.id}
          item={editing}
          bgModel={settings.bgModel}
          ai={{ apiKey: settings.apiKey, model: settings.model, requestIntervalMs: settings.requestIntervalMs }}
          onClose={() => setEditId(null)}
          onStyle={(id) => {
            setEditId(null);
            onStyle(id);
          }}
          onMix={onMix && ((id) => {
            setEditId(null);
            onMix(id);
          })}
        />
      )}
    </section>
  );
}
