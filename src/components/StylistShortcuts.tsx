import { useLiveQuery } from "dexie-react-hooks";
import type { ReactNode } from "react";
import { db } from "../db";
import type { WardrobeItem } from "../types";
import { BookmarkIcon, HeartIcon, RefreshIcon, ShuffleIcon } from "./icons";
import { Thumb } from "./ui";

/** "today", "yesterday" or "4 days ago", counted in calendar days. */
function ago(then: number): string {
  const day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const n = Math.max(0, Math.round((day(Date.now()) - day(then)) / 86400000));
  return n === 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
}

// compact and centred on phones (three across); a wide card with a picture strip on desktop
const card = "card flex min-w-0 flex-col items-center gap-0.5 px-2 py-2.5 text-center transition hover:-translate-y-0.5 lg:flex-row lg:gap-3 lg:p-4 lg:text-left";

function Body({ icon, over, title, short, children }: { icon: ReactNode; over?: string; title: string; short?: ReactNode; children: ReactNode }) {
  return (
    <>
      <span aria-hidden className="flex shrink-0 items-center justify-center text-brand lg:h-10 lg:w-10 lg:rounded-lg lg:bg-brand-soft lg:text-brand-dark">{icon}</span>
      <span className="flex min-w-0 grow flex-col items-center lg:items-start">
        {over && <span className="hidden text-xs text-stone-500 lg:block">{over}</span>}
        <span className="font-display text-[0.95rem] leading-tight lg:font-sans lg:text-base lg:font-semibold">{title}</span>
        {short && <span className="text-[11px] text-stone-500 lg:hidden">{short}</span>}
        <span className="hidden flex-col text-xs text-stone-600 lg:flex">{children}</span>
      </span>
    </>
  );
}

export function StylistShortcuts({ items, onOpenSaved, onOpenStudio, onOpenRotation }: { items?: WardrobeItem[]; onOpenSaved?: () => void; onOpenStudio?: () => void; onOpenRotation?: () => void }) {
  const looks = useLiveQuery(() => db.outfits.orderBy("createdAt").reverse().toArray(), []);
  const saved = looks?.filter((o) => o.saved);
  const byId = new Map((items ?? []).map((i) => [i.id, i]));
  // a saved look has no photo of its own: show one of its pieces
  const stack = (saved ?? [])
    .map((o) => ({ id: o.id, fav: !!o.favourite, item: o.items.map((r) => byId.get(r.itemId)).find((i) => !!i) }))
    .filter((s) => !!s.item)
    .slice(0, 3);
  // two recent pieces, of different kinds where possible
  const newest = [...(items ?? [])].sort((a, b) => b.createdAt - a.createdAt);
  const first = newest[0];
  const second = newest.find((i) => i !== first && i.category !== first?.category) ?? newest[1];
  const pieces = [first, second].filter((i): i is WardrobeItem => !!i);
  const count = saved?.length;
  const noun = count === 1 ? "outfit" : "outfits";

  return (
    <div className="grid w-full grid-cols-3 gap-2 lg:gap-6" data-testid="stylist-shortcuts">
      {onOpenSaved && (
        <button type="button" onClick={onOpenSaved} data-testid="open-saved-tile" aria-label="Saved looks" className={card}>
          <Body icon={<BookmarkIcon className="h-5 w-5" />} title="Saved Looks" short={count === undefined ? "" : `${count} ${noun}`}>
            {count !== undefined && (
              <span>
                {count} Saved {count === 1 ? "Outfit" : "Outfits"} • <span className="whitespace-nowrap text-brand-dark">View all</span>
              </span>
            )}
            {looks && looks.length > 0 && <span className="text-[11px] text-stone-500">Last styled {ago(looks[0].createdAt)}</span>}
          </Body>
          {stack.length > 0 && (
            <span className="hidden shrink-0 items-center lg:flex" data-testid="saved-stack">
              {stack.map((s, i) => (
                <span key={s.id} className={`relative -ml-2 block h-12 w-9 overflow-hidden rounded-md border-2 border-white bg-stone-50 shadow-md first:ml-0 ${["-rotate-6", "z-10 -translate-y-0.5", "rotate-6"][i]}`}>
                  <Thumb blob={s.item!.thumb} alt="" className="h-full w-full" />
                  {s.fav && <HeartIcon filled className="absolute right-0 top-0 h-3 w-3 text-brand-dark" />}
                </span>
              ))}
            </span>
          )}
        </button>
      )}
      {onOpenStudio && (
        <button type="button" onClick={onOpenStudio} data-testid="open-studio" className={card}>
          <Body icon={<ShuffleIcon className="h-5 w-5" />} over="Interactive mode" title="Mix & Match" short="Pick a piece">
            Pick a piece &amp; style around it
          </Body>
          {pieces.length > 0 && (
            <span className="hidden shrink-0 gap-2 lg:flex" data-testid="mix-pieces">
              {pieces.map((p) => (
                <span key={p.id} className="block h-10 w-10 rounded-lg bg-white p-0.5 shadow-sm">
                  <Thumb blob={p.thumb} alt="" className="h-full w-full" />
                </span>
              ))}
            </span>
          )}
        </button>
      )}
      {onOpenRotation && (
        <button type="button" onClick={onOpenRotation} data-testid="open-rotation" className={card}>
          <Body icon={<RefreshIcon className="h-5 w-5" />} over="Interactive mode" title="Rotation Builder" short="Wear it all">
            Plan your weekly rotation • Wear it all
          </Body>
          <span aria-hidden className="hidden shrink-0 gap-0.5 lg:flex">
            {["M", "T", "W", "T", "F"].map((d, i) => (
              <span key={i} className="flex h-4 w-4 items-center justify-center rounded-full bg-brand-soft text-[9px] text-stone-600">{d}</span>
            ))}
          </span>
        </button>
      )}
    </div>
  );
}
