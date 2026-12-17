import type { Outfit, WardrobeItem } from "../types";
import { boardItems, magazineLayout, roleOf } from "../lib/boardimage";
import { useObjectUrl } from "../hooks";

function Piece({ item, style, hero, onClick }: { item: WardrobeItem; style: React.CSSProperties; hero: boolean; onClick?: () => void }) {
  const url = useObjectUrl(item.image);
  const frame = `absolute flex items-center justify-center overflow-hidden ${hero ? "p-2" : "p-1.5"}`;
  const img = url ? <img src={url} alt="" className="h-full w-full object-contain drop-shadow-[0_6px_10px_rgba(60,40,80,0.22)]" draggable={false} /> : null;
  return onClick ? (
    <button type="button" aria-label={`Details of ${item.name}`} onClick={onClick} className={frame} style={style} data-testid="board-piece" data-hero={hero || undefined}>
      {img}
    </button>
  ) : (
    <div className={frame} style={style} data-testid="board-piece" data-hero={hero || undefined}>{img}</div>
  );
}

/**
 * One look as a single picture laid out like a magazine spread: a large hero garment, smaller supporting pieces beside
 * it, with no frame or backdrop behind the pieces. Pass `label` to show the aesthetic as a small tag.
 */
export function LookBoard({
  outfit,
  byId,
  onPiece,
  label,
  className = "",
}: {
  outfit: Pick<Outfit, "items">;
  byId: Map<string, WardrobeItem>;
  onPiece?: (itemId: string) => void;
  label?: string;
  className?: string;
}) {
  const items = boardItems(outfit, byId);
  const { rects, hero } = magazineLayout(items.map((i) => roleOf(outfit, i.id)));
  return (
    <div className={`relative aspect-[4/5] w-full overflow-hidden rounded-3xl ${className}`} data-testid="look-board">
      {items.map((it, i) => {
        const r = rects[i];
        return (
          <Piece
            key={it.id}
            item={it}
            hero={i === hero}
            onClick={onPiece ? () => onPiece(it.id) : undefined}
            style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }}
          />
        );
      })}
      {label && items.length > 0 && (
        <span className="pointer-events-none absolute left-[7%] top-[6%] max-w-[50%] truncate rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-brand-dark shadow-sm" data-testid="board-label">
          {label}
        </span>
      )}
    </div>
  );
}
