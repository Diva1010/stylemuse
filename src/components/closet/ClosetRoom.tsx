import { Suspense, lazy, useRef, useState } from "react";
import { db } from "../../db";
import { useObjectUrl } from "../../hooks";
import { planCloset, type ClosetSection, type ClosetSet, type SectionId } from "../../lib/closet";
import type { WardrobeItem } from "../../types";
import { ClosetFallback } from "./ClosetBackdrop";
import { ClosetRail } from "./ClosetRail";
import { HANGS, PILL, itemCount, useMedia } from "./shared";
import { SPOTS, overviewSrc, type Rect, type Shape } from "./pictures";

// Development only. The import is inside the DEV branch so a production build leaves the editor out altogether.
const HotspotEditor = import.meta.env.DEV ? lazy(() => import("./HotspotEditor")) : null;
const editing = () => new URLSearchParams(window.location.search).get("debug") === "hotspots";

/* shelf pieces sit on the bottom of their box; hanging ones start under the hanger */
function Piece({ item, hangs }: { item: WardrobeItem; hangs: boolean }) {
  const url = useObjectUrl(item.thumb);
  return (
    <span className="relative block w-full">
      {hangs && (
        <svg viewBox="0 0 40 14" className="mx-auto -mb-1 block w-4/5" fill="none" stroke="#8a6a34" strokeWidth="1.6" strokeLinecap="round">
          <path d="M20 6V4a2 2 0 1 1 2 2M20 6 5 13h30Z" />
        </svg>
      )}
      {url && <img src={url} alt="" loading="lazy" draggable={false} className={`block aspect-square w-full object-contain drop-shadow-md ${hangs ? "object-top" : "object-bottom"}`} />}
    </span>
  );
}

function Bay({ section, rect, shape, onOpen, onAdd }: { section: ClosetSection<WardrobeItem>; rect: Rect; shape: Shape; onOpen: () => void; onAdd: () => void }) {
  const hangs = HANGS.has(section.id);
  const shown = section.items.slice(0, shape === "wide" ? 5 : 3);
  const style = { left: `${rect.x}%`, top: `${rect.y}%`, width: `${rect.w}%`, height: `${rect.h}%` };
  // a bay at the very edge of a phone picture keeps its label on screen
  const side = rect.x < 8 ? "self-start" : rect.x + rect.w > 92 ? "self-end" : "self-center";
  const label = (
    <span className={`${side} z-10 block w-max max-w-[5.2rem] rounded-md px-1.5 py-0.5 text-center leading-tight text-stone-800 shadow md:max-w-none md:px-2.5 md:py-1`} style={PILL}>
      <span className="block text-[10px] font-semibold md:text-[13px]">{section.label}</span>
      {section.items.length > 0 && <span className="block text-[9px] text-stone-500 md:text-[11px]">{itemCount(section.items.length)}</span>}
    </span>
  );

  if (section.items.length === 0)
    return (
      <div className="absolute flex flex-col items-center gap-1" style={style} data-testid={`bay-${section.id}`}>
        {label}
        <button type="button" onClick={onAdd} aria-label={`Add to ${section.label}`} className={`${side} rounded-full bg-brand px-2.5 py-1 text-[10px] font-medium text-white shadow md:px-3 md:text-xs`}>
          + Add
        </button>
      </div>
    );

  // pieces overlap along the little rail; fewer than a full set stay centred
  const width = 46;
  const step = shown.length > 1 ? Math.min((100 - width) / (shown.length - 1), width * 0.8) : 0;
  const start = (100 - width - step * (shown.length - 1)) / 2;
  return (
    <button type="button" onClick={onOpen} data-testid={`bay-${section.id}`} data-section={section.id} aria-label={`${section.label}, ${itemCount(section.items.length)}. Open rail`} className="group absolute flex flex-col items-stretch rounded-lg outline-2 outline-offset-2 outline-transparent transition hover:outline-dashed hover:outline-gold hover:shadow-[0_0_28px_rgba(217,164,65,0.55)] focus-visible:outline-dashed focus-visible:outline-gold focus-visible:shadow-[0_0_28px_rgba(217,164,65,0.55)]" style={style}>
      {label}
      <span aria-hidden className={`relative block min-h-0 w-full grow ${hangs ? "mt-1" : ""}`}>
        {hangs && shown.length > 0 && <span className="absolute inset-x-[4%] top-[3px] h-[2px] rounded-full" style={{ background: "#b8923f" }} />}
        {shown.map((it, i) => (
          <span key={it.id} data-testid="bay-piece" className={`absolute ${hangs ? "top-0" : "bottom-0"}`} style={{ left: `${start + step * i}%`, width: `${width}%` }}>
            <Piece item={it} hangs={hangs} />
          </span>
        ))}
      </span>
    </button>
  );
}

export function ClosetRoom({ items, set, onAdd, onOpen, onPin }: { items: WardrobeItem[]; set: ClosetSet; onAdd: () => void; onOpen: (id: string) => void; onPin: (id: string) => void }) {
  const shape: Shape = useMedia("(min-width: 768px)") ? "wide" : "tall";
  const src = overviewSrc(set, shape);
  const [failed, setFailed] = useState("");
  const [opened, setOpened] = useState<SectionId | null>(null);
  const room = useRef<HTMLDivElement>(null);
  const spots = SPOTS[set][shape];
  const plan = planCloset(items, set);
  const empty = items.length === 0;
  const section = [...plan.inPicture, ...plan.extras].find((s) => s.id === opened);
  const back = () => {
    const from = opened;
    setOpened(null);
    // return the keyboard to where it was
    requestAnimationFrame(() => room.current?.querySelector<HTMLElement>(`[data-section="${from}"]`)?.focus({ preventScroll: true }));
  };

  if (section)
    return (
      <div data-testid="closet-room" data-set={set} data-shape={shape}>
        <ClosetRail set={set} shape={shape} section={section} onBack={back} onOpen={onOpen} onPin={onPin} onFavourite={(it) => void db.items.update(it.id, { favourite: !it.favourite, updatedAt: Date.now() })} />
      </div>
    );

  return (
    <div ref={room} data-testid="closet-room" data-set={set} data-shape={shape}>
      <div className={`relative -mx-4 overflow-hidden md:mx-0 md:rounded-2xl md:shadow-xl ${shape === "wide" ? "aspect-video" : "aspect-[9/16]"}`}>
        {failed === src ? (
          <ClosetFallback spots={Object.values(spots)} />
        ) : (
          <img src={src} alt="" draggable={false} onError={() => setFailed(src)} className="absolute inset-0 h-full w-full object-cover" data-testid="closet-picture" />
        )}
        <p className="absolute left-1/2 top-[3%] w-max max-w-[92%] -translate-x-1/2 rounded-lg px-3 py-1 text-center text-[11px] text-stone-700 shadow md:text-[13px]" style={PILL}>
          <span aria-hidden className="text-gold">✦</span> Tap any section to open its horizontal hanging rail
        </p>
        {plan.inPicture.map((s) => (
          <Bay key={s.id} section={s} rect={spots[s.id]!} shape={shape} onOpen={() => setOpened(s.id)} onAdd={onAdd} />
        ))}
        {empty && (
          <div className="absolute inset-x-0 bottom-[6%] z-20 flex justify-center">
            <button type="button" onClick={onAdd} className="rounded-full bg-brand px-5 py-3 font-medium text-white shadow-lg">
              Add your first clothes
            </button>
          </div>
        )}
        {HotspotEditor && editing() && (
          <Suspense fallback={null}>
            <HotspotEditor key={`${set}-${shape}`} name={`${set}-overview-${shape}`} spots={spots} />
          </Suspense>
        )}
      </div>
      {plan.extras.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" data-testid="closet-extras">
          <span className="rounded-md px-2 py-1 text-stone-700" style={PILL}>
            Also in your closet:
          </span>
          {plan.extras.map((s) => (
            <button key={s.id} type="button" data-section={s.id} onClick={() => setOpened(s.id)} aria-label={`${s.label}, ${itemCount(s.items.length)}. Open rail`} className="rounded-full bg-white px-3 py-1.5 shadow-sm">
              {s.label} · {s.items.length}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
