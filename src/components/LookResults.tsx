import type { Outfit, Settings, WardrobeItem } from "../types";
import { LookBoard } from "./LookBoard";
import { OutfitCard } from "./OutfitCard";

/** A swipe row of collage boards, with the selected look opened in full underneath. */
export function LookResults({
  looks,
  byId,
  settings,
  sel,
  onSelect,
  onAlternative,
  busyId,
  captions,
  testId = "look-results",
}: {
  looks: Outfit[];
  byId: Map<string, WardrobeItem>;
  settings: Settings;
  sel: number;
  onSelect: (i: number) => void;
  onAlternative?: (o: Outfit, aesthetic: string) => void;
  busyId?: string | null;
  captions?: Record<string, string>;
  testId?: string;
}) {
  if (!looks.length) return null;
  const current = looks[Math.min(sel, looks.length - 1)];
  return (
    <div className="space-y-3">
      <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2" data-testid={testId}>
        {looks.map((o, i) => (
          <button key={o.id} type="button" aria-label={`Open ${o.name}`} aria-pressed={current.id === o.id} onClick={() => onSelect(i)} className={`w-40 shrink-0 snap-start rounded-3xl p-1 text-left ring-2 ${current.id === o.id ? "ring-brand" : "ring-transparent"}`}>
            <LookBoard outfit={o} byId={byId} />
            <p className="mt-1 line-clamp-1 text-center text-xs text-stone-700">{o.name}</p>
            {captions?.[o.id] && <p className="line-clamp-1 text-center text-[11px] text-stone-500">{captions[o.id]}</p>}
          </button>
        ))}
      </div>
      <OutfitCard key={current.id} outfit={current} settings={settings} onAlternative={onAlternative} variationBusy={busyId === current.id} />
    </div>
  );
}
