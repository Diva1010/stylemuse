import { useRef, useState } from "react";
import { useDetailScroll } from "../lib/useDetailScroll";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { createCollection, deleteCollection, filterByCollection, inCollection, renameCollection, toggleCollection } from "../lib/collections";
import type { Outfit, Settings, WardrobeItem } from "../types";
import { LookBoard } from "./LookBoard";
import { OutfitCard } from "./OutfitCard";
import { BackIcon, HeartIcon } from "./icons";
import { Btn, Chip, Thumb, inputCls } from "./ui";

/** A saved look as a compact card: the pieces as a flat-lay, the name and a few basics. */
function SavedCard({ o, items, worn, collectionNames, onOpen }: { o: Outfit; items: Map<string, WardrobeItem>; worn: number; collectionNames: string[]; onOpen: () => void }) {
  const pieces = o.items.map((r) => items.get(r.itemId)).filter((i): i is WardrobeItem => !!i);
  return (
    <button type="button" aria-label={`Open ${o.name}`} onClick={onOpen} data-testid="saved-card" className="card relative block w-full p-2.5 text-left transition hover:-translate-y-0.5">
      <LookBoard outfit={o} byId={items} label={o.aesthetic || undefined} />
      {o.favourite && <span aria-label="Favourite" className="absolute right-3.5 top-3.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-brand shadow-sm"><HeartIcon className="h-3.5 w-3.5" filled /></span>}
      <h3 className="mt-2 line-clamp-2 font-display text-[1.05rem] leading-tight">{o.name}</h3>
      <p className="truncate text-xs text-stone-500">{[o.aesthetic, o.occasion].filter(Boolean).join(" • ")}</p>
      <p className="mt-1 truncate text-[11px] text-stone-400">
        {[worn ? `Worn ${worn}×` : "", ...collectionNames].filter(Boolean).join(" · ") || `${pieces.length} pieces`}
      </p>
    </button>
  );
}

export function SavedView({ settings, startId, onExit }: { settings: Settings; startId?: string | null; onExit?: () => void }) {
  const saved = useLiveQuery(async () => (await db.outfits.orderBy("createdAt").reverse().toArray()).filter((o) => o.saved), []);
  const collections = useLiveQuery(() => db.collections.orderBy("createdAt").toArray(), []);
  const all = useLiveQuery(() => db.items.toArray(), []);
  const wears = useLiveQuery(() => db.wears.toArray(), []);
  const [openId, setOpenId] = useState<string | null>(startId ?? null);
  const fromHome = useRef(!!startId); // opened straight from a Home card: Back returns there
  const openOutfit = useLiveQuery(() => (openId ? db.outfits.get(openId) : undefined), [openId]);
  useDetailScroll("saved-list", !!openId);
  const [orgOpen, setOrgOpen] = useState(false);
  const [sel, setSel] = useState("all");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  if (!saved || !collections || !all || !wears) return null;
  const byId = new Map(all.map((i) => [i.id, i]));
  const opened = openId ? (saved.find((o) => o.id === openId) ?? openOutfit) : undefined;
  if (!opened && saved.length === 0 && collections.length === 0)
    return <div className="rounded-2xl border border-dashed border-stone-300 p-10 text-center text-stone-500">No saved looks yet. Save one from the Stylist tab.</div>;

  const current = collections.find((c) => c.id === sel);
  const favs = saved.filter((o) => o.favourite);
  const shown = sel === "fav" ? favs : filterByCollection(saved, current ? sel : "all");

  async function add() {
    setMsg("");
    const c = await createCollection(name);
    if (!c) return setMsg(name.trim() ? "You already have a collection with that name." : "Give the collection a name.");
    setName("");
    setSel(c.id);
  }

  if (opened) {
    const o = opened;
    return (
      <section className="mx-auto max-w-2xl space-y-3">
        <button type="button" aria-label={fromHome.current && openId === startId ? "Back" : "Back to saved looks"} onClick={() => (fromHome.current && openId === startId && onExit ? onExit() : setOpenId(null))} className="flex items-center gap-1.5 text-sm text-stone-600">
          <BackIcon /> {fromHome.current && openId === startId ? "Back" : "Saved looks"}
        </button>
        <OutfitCard
          outfit={o}
          settings={settings}
          onDelete={async () => {
            if (confirm("Delete this saved look?")) {
              await db.outfits.delete(o.id);
              setOpenId(null);
            }
          }}
        />
        <div className="card p-3">
          <button type="button" aria-expanded={orgOpen} onClick={() => setOrgOpen((v) => !v)} className="flex w-full items-center justify-between text-left">
            <span className="font-display text-xl">Collections &amp; notes</span>
            <span className="text-sm text-brand-dark">{orgOpen ? "Hide ↑" : o.notes || (o.collectionIds?.length ?? 0) > 0 ? "Show ↓" : "Add ↓"}</span>
          </button>
          {orgOpen && (
            <div className="mt-2 space-y-2">
              {collections.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="look-collections">
                  <span className="text-xs text-stone-500">Collections:</span>
                  {collections.map((c) => (
                    <Chip key={c.id} active={inCollection(o, c.id)} onClick={() => db.outfits.update(o.id, { collectionIds: toggleCollection(o, c.id) })}>
                      {c.name}
                    </Chip>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-stone-500">Create a collection on the Saved looks screen to organise looks.</p>
              )}
              <textarea
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                rows={2}
                placeholder="Notes (e.g. wore this to Sam's dinner)"
                defaultValue={o.notes}
                onBlur={(e) => db.outfits.update(o.id, { notes: e.target.value })}
              />
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="mb-3 md:hidden">
        <h2 className="font-display text-3xl">Saved Looks</h2>
        <p className="text-sm text-stone-500">Your favourite outfits</p>
      </div>
      <div className="mb-4 space-y-2" data-testid="collections">
        <div className="flex flex-wrap items-center gap-2">
          <Chip active={!current && sel !== "fav"} onClick={() => setSel("all")}>
            All looks ({saved.length})
          </Chip>
          {favs.length > 0 && (
            <Chip active={sel === "fav"} onClick={() => setSel("fav")}>
              ♥ Favourites ({favs.length})
            </Chip>
          )}
          {collections.map((c) => (
            <Chip key={c.id} active={sel === c.id} onClick={() => setSel(c.id)}>
              {c.name} ({saved.filter((o) => inCollection(o, c.id)).length})
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            id="new-collection"
            className={`${inputCls} max-w-[14rem]`}
            placeholder="New collection, e.g. Date night"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
          <Btn variant="ghost" onClick={add}>
            Create
          </Btn>
          {current && (
            <>
              <Btn
                variant="ghost"
                onClick={async () => {
                  const n = prompt("Rename collection", current.name);
                  if (n !== null && !(await renameCollection(current.id, n))) setMsg("That name is empty or already used.");
                }}
              >
                Rename
              </Btn>
              <Btn
                variant="danger"
                onClick={async () => {
                  if (confirm(`Delete the collection "${current.name}"? The looks stay saved.`)) {
                    await deleteCollection(current.id);
                    setSel("all");
                  }
                }}
              >
                Delete collection
              </Btn>
            </>
          )}
        </div>
        {msg && <p className="text-xs text-red-700">{msg}</p>}
      </div>

      {shown.length === 0 && (
        <p className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500" data-testid="empty-collection">
          {current ? `Nothing in "${current.name}" yet. Open any look under All looks and tick this collection.` : "No saved looks yet. Save one from the Stylist tab."}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4" data-testid="saved-grid">
        {shown.map((o) => (
          <SavedCard
            key={o.id}
            o={o}
            items={byId}
            worn={wears.filter((w) => w.outfitId === o.id).length}
            collectionNames={collections.filter((c) => inCollection(o, c.id)).map((c) => c.name)}
            onOpen={() => {
              setOrgOpen(false);
              setOpenId(o.id);
            }}
          />
        ))}
      </div>
    </section>
  );
}
