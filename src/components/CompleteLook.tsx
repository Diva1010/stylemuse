import { useMemo, useState } from "react";
import type { WardrobeItem } from "../types";
import { completeYourLook, goesWith, type LookIdea } from "../lib/completelook";
import { climateNow } from "../lib/curatedtrends";
import { shopSearchUrl } from "../lib/elevate";
import type { Prefill } from "./HomeView";
import { GARMENT_EMOJI } from "../data/trends";
import { PhotoTile, ProductTile } from "./PhotoTile";
import { lensWord, pieceQuery } from "../lib/products";
import { normaliseProfile } from "../lib/profile";
import type { Settings } from "../types";
import { Modal, Thumb } from "./ui";

const GiftIcon = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3.5" y="9" width="17" height="11" rx="2" />
    <path d="M2.5 9h19v-3h-19zM12 6v14M12 6c-1-3-5-3.5-5-1.2C7 6 9 6 12 6zm0 0c1-3 5-3.5 5-1.2C17 6 15 6 12 6z" />
  </svg>
);

/** A real product photo with a shopping key, else a Pexels photo with a Pexels key, else a sticker. */
function Art({ idea, className, settings }: { idea: LookIdea; className: string; settings: Settings }) {
  return settings.shopKey?.trim() ? (
    <ProductTile query={pieceQuery(idea.s.search, undefined, lensWord(normaliseProfile(settings.profile).lens ?? "all"))} garment={idea.s.garment} settings={settings} emoji={GARMENT_EMOJI[idea.s.garment]} className={`${className} rounded-2xl`} />
  ) : (
    <PhotoTile query={idea.s.search} apiKey={settings.pexelsKey} emoji={GARMENT_EMOJI[idea.s.garment]} small className={`${className} rounded-2xl`} />
  );
}

/** A few finishing pieces your wardrobe does not have yet. */
export function CompleteLook({ items, weather, settings, onAsk }: { items: WardrobeItem[]; weather: string; settings: Settings; onAsk: (p: Prefill) => void }) {
  const pexelsKey = settings.pexelsKey;
  const band = useMemo(() => climateNow(weather).band, [weather]);
  const ideas = useMemo(() => completeYourLook(items, band, 5, normaliseProfile(settings.profile).lens ?? "all"), [items, band, settings.profile]);
  const [open, setOpen] = useState<LookIdea | null>(null);
  if (ideas.length === 0) return null;
  const w = open ? goesWith(items, open.s) : [];

  return (
    <div className="card p-4" data-testid="complete-look">
      <div className="flex items-center gap-2.5">
        <GiftIcon className="h-7 w-7 text-brand" />
        <div>
          <h3 className="font-display text-2xl leading-tight">Complete your look</h3>
          <p className="text-xs text-stone-500">A few additions to finish the vibe</p>
        </div>
      </div>
      <ul className="-mx-1 mt-3 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1">
        {ideas.map((idea) => (
          <li key={idea.s.id} className="w-[4.9rem] shrink-0 snap-start text-center">
            <button type="button" aria-label={`${idea.s.label}: explore`} data-testid="cl-explore" onClick={() => setOpen(idea)} className="block w-full">
              <span className="flex h-[4.9rem] w-[4.9rem] items-center justify-center overflow-hidden">
                <Art idea={idea} settings={settings} className="h-full w-full" />
              </span>
              <span className="mt-1.5 block text-xs font-medium text-stone-800">{idea.s.label}</span>
              <span className="block text-[10px] text-brand-dark">Explore</span>
            </button>
          </li>
        ))}
      </ul>

      {pexelsKey?.trim() && (
        <p className="mt-1 text-[10px] text-stone-400" data-testid="photo-credit">
          Photos from{" "}
          <a className="underline" href="https://www.pexels.com" target="_blank" rel="noreferrer">
            Pexels
          </a>
        </p>
      )}

      {open && (
        <Modal onClose={() => setOpen(null)}>
          <div data-testid="cl-sheet" className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden">
                <Art idea={open} settings={settings} className="h-full w-full" />
              </span>
              <div className="min-w-0 grow">
                <h3 className="font-display text-2xl leading-tight">{open.s.label}</h3>
                <p className="text-sm text-stone-600">{open.why}</p>
              </div>
              <button type="button" onClick={() => setOpen(null)} aria-label="Close" className="self-start rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-600">
                Close
              </button>
            </div>

            {w.length > 0 && (
              <div>
                <p className="mb-1.5 text-sm font-medium text-stone-700">Would go with your</p>
                <ul className="grid grid-cols-4 gap-2">
                  {w.map((i) => (
                    <li key={i.id}>
                      <Thumb blob={i.thumb} alt={i.name} className="aspect-[3/4] w-full rounded-xl" />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {(
                <>
                  <a href={shopSearchUrl(open.s.search)} target="_blank" rel="noreferrer" aria-label={`Explore ${open.s.label}`} className="grow rounded-full bg-brand px-4 py-2.5 text-center text-sm font-medium text-white shadow-md shadow-brand/30">
                    Explore options
                  </a>
                  <button
                    type="button"
                    data-testid="cl-ask"
                    onClick={() => onAsk({ request: `Style a look that a ${open.s.label.toLowerCase()} would finish, using my own pieces, and show where it would go.`, occasion: "", presets: [] })}
                    className="grow rounded-full border border-lavender px-4 py-2.5 text-sm text-brand-dark"
                  >
                    Ask the stylist
                  </button>
                </>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
