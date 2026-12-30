import { FlatLay } from "./FlatLay";
import { HeartIcon } from "../icons";
import type { Outfit, WardrobeItem } from "../../types";

export const TINTS = ["#fbf5ec", "#fbeaef", "#fbf6e2"];

export interface DeckCardProps {
  look: Outfit;
  number: number;
  total: number;
  pieces: WardrobeItem[];
  chips: string[];
  tint: string;
  saved: boolean;
  flipped: boolean;
  onFlip: () => void;
  onSave: () => void;
  onAddLayer: () => void;
  /** The list shown over the card while adding a layer. */
  adding: { choices: WardrobeItem[]; pick: (i: WardrobeItem) => void; close: () => void } | null;
}

// "border-[1px]" and inline fills: the glass theme repaints ".bg-white" and buttons with the "border" class
const SMALL = "rounded-full border-[1px] border-brand/20 px-2 py-1 text-[11px] whitespace-nowrap text-stone-800 shadow-sm";
const solid = { background: "#fff" };

function CardTitle({ look, number, total }: { look: Outfit; number: number; total: number }) {
  return (
    <h4 className="line-clamp-2 font-display text-[1rem] leading-tight text-stone-900">
      Look {number} of {total}: {look.name}
    </h4>
  );
}

export function DeckCard({ look, number, total, pieces, chips, tint, saved, flipped, onFlip, onSave, onAddLayer, adding }: DeckCardProps) {
  return (
    <div className="flex h-full flex-col rounded-2xl p-3 shadow-[0_14px_30px_-14px_rgba(60,40,100,0.45)] ring-1 ring-black/5" style={{ background: tint }} data-testid="deck-card" data-flipped={flipped || undefined}>
      <CardTitle look={look} number={number} total={total} />
      {flipped ? (
        <div className="mt-2 min-h-0 grow space-y-2 overflow-y-auto text-[12px] leading-snug text-stone-700" data-testid="deck-back">
          {look.stale && <p className="text-stone-500">You added a piece, so these notes don't mention it.</p>}
          {look.whyItWorks && (
            <section>
              <h5 className="font-semibold text-stone-900">Why it works</h5>
              <p>{look.whyItWorks}</p>
            </section>
          )}
          {look.stylingInstructions.length > 0 && (
            <section>
              <h5 className="font-semibold text-stone-900">How to wear it</h5>
              <ul className="list-disc pl-4">
                {look.stylingInstructions.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}
          {look.accessoryNote && (
            <section>
              <h5 className="font-semibold text-stone-900">Accessories</h5>
              <p>{look.accessoryNote}</p>
            </section>
          )}
          {look.warnings.length > 0 && (
            <section className="text-amber-800">
              <h5 className="font-semibold">Note</h5>
              {look.warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
            </section>
          )}
        </div>
      ) : (
        <>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {chips.map((c) => (
              <span key={c} className="max-w-full truncate rounded-full bg-[#f1e2cf] px-2 py-0.5 text-[10.5px] text-stone-800" data-testid="deck-chip">
                {c}
              </span>
            ))}
          </div>
          <FlatLay pieces={pieces} />
        </>
      )}
      <div className="mt-2 flex items-center justify-between gap-1" data-nodrag>
        <button type="button" className={SMALL} style={solid} onClick={onFlip} aria-pressed={flipped} aria-label={flipped ? "Show the clothes" : "Flip for details"}>
          {flipped ? "Flip back" : "Tap to Flip"}
        </button>
        <button type="button" className={SMALL} style={solid} onClick={onAddLayer} aria-label="Add a layer">
          + Add Layer
        </button>
        <button type="button" className={`${SMALL} flex items-center gap-1`} style={solid} onClick={onSave} aria-pressed={saved} aria-label={saved ? `Unsave ${look.name}` : `Save ${look.name}`} data-testid="deck-heart">
          <HeartIcon className={`h-3.5 w-3.5 ${saved ? "text-brand" : "text-stone-400"}`} filled={saved} />
          {saved && "Saved"}
        </button>
      </div>
      {adding && (
        <div className="absolute inset-x-2 bottom-12 max-h-[70%] overflow-y-auto rounded-xl p-2 shadow-xl ring-1 ring-brand/20" style={solid} data-nodrag data-testid="add-layer" role="dialog" aria-label="Add a layer">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-stone-900">Add a layer</p>
            <button type="button" aria-label="Close add a layer" className="px-1 text-stone-500" onClick={adding.close}>
              ✕
            </button>
          </div>
          {adding.choices.length === 0 ? (
            <p className="py-1 text-[12px] text-stone-600">You don't have another coat or accessory to add to this look yet.</p>
          ) : (
            <ul>
              {adding.choices.slice(0, 8).map((i) => (
                <li key={i.id}>
                  <button type="button" autoFocus={i === adding.choices[0]} className="w-full truncate rounded-lg px-2 py-1.5 text-left text-[12px] text-stone-800 hover:bg-brand-soft" onClick={() => adding.pick(i)}>
                    + {i.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
