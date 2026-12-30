import { useObjectUrl } from "../../hooks";
import { flatLay, type Slot } from "../../lib/deck";
import type { WardrobeItem } from "../../types";

// the URL is made when the piece appears and revoked when it goes (useObjectUrl)
function Piece({ item, slot }: { item: WardrobeItem; slot: Slot }) {
  const url = useObjectUrl(item.thumb ?? item.image);
  return (
    <div className="absolute" style={{ left: `${slot.x}%`, top: `${slot.y}%`, width: `${slot.w}%`, height: `${slot.h}%` }} data-testid="deck-piece">
      {url && <img src={url} alt={item.name} draggable={false} className="h-full w-full object-contain drop-shadow-[0_5px_8px_rgba(60,40,80,0.22)]" />}
    </div>
  );
}

/** The look's own pieces laid flat: outer layer, top, bottom, shoes, then bag and accessories. */
export function FlatLay({ pieces }: { pieces: WardrobeItem[] }) {
  const byId = new Map(pieces.map((i) => [i.id, i]));
  return (
    <div className="relative min-h-0 w-full grow">
      {flatLay(pieces).map((s) => (
        <Piece key={s.id} item={byId.get(s.id)!} slot={s} />
      ))}
    </div>
  );
}
