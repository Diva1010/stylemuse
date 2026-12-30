import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useObjectUrl } from "../../hooks";
import type { ClosetSection, ClosetSet } from "../../lib/closet";
import { clampOffset, drawnRange, flingTarget, maxOffset, offsetToShow, pieceLeft, snapOffset, type RailSize } from "../../lib/rail";
import type { WardrobeItem } from "../../types";
import { BackIcon, ChevronRight, HeartIcon } from "../icons";
import { HANGS, PILL, itemCount, useMedia } from "./shared";
import { RAILS, railSrc, type Shape } from "./pictures";

const HANGER = 30; // from the top of the hook to where the clothes start, in pixels

function Hanger() {
  return (
    <svg aria-hidden viewBox="0 0 100 34" className="absolute left-[8%] top-0 w-[84%]" style={{ height: HANGER + 6 }} preserveAspectRatio="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M50 17v-5c6-2 6-10 0-10-4 0-6 3-5 6" stroke="#8d7a55" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <path d="M50 17 6 31h88z" stroke="#9a6b3f" strokeWidth="4" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Picture({ item, hangs }: { item: WardrobeItem; hangs: boolean }) {
  const url = useObjectUrl(item.thumb); // revoked when the piece leaves the rail
  if (!url) return null;
  return <img src={url} alt="" loading="lazy" draggable={false} className={`absolute inset-x-0 bottom-0 w-full object-contain drop-shadow-lg ${hangs ? "object-top" : "object-bottom"}`} style={{ top: hangs ? HANGER - 6 : 0, height: `calc(100% - ${hangs ? HANGER - 6 : 0}px)` }} />;
}

/** A plain wall, rail and shelf, for when the picture is missing. */
function RailFallback({ set }: { set: ClosetSet }) {
  const r = RAILS[set];
  return (
    <div aria-hidden className="absolute inset-0" data-testid="rail-fallback" style={{ background: "linear-gradient(180deg, #f4ebe2 0%, #eaddd0 88%, #a97b52 88%, #8f6540 100%)" }}>
      <div className="absolute inset-x-0 h-[6px] rounded-full" style={{ top: `calc(${r.y}% - 3px)`, background: "linear-gradient(180deg, #e8cf8c, #a9832f)" }} />
      <div className="absolute inset-x-[2%] h-[14px]" style={{ top: `${r.shelf}%`, background: "#c79f74" }} />
    </div>
  );
}

export function ClosetRail({
  set,
  shape,
  section,
  onBack,
  onOpen,
  onPin,
  onFavourite,
}: {
  set: ClosetSet;
  shape: Shape;
  section: ClosetSection<WardrobeItem>;
  onBack: () => void;
  onOpen: (id: string) => void;
  onPin: (id: string) => void;
  onFavourite: (item: WardrobeItem) => void;
}) {
  const hangs = HANGS.has(section.id);
  const items = section.items;
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const touch = useMedia("(pointer: coarse)");
  const stage = useRef<HTMLDivElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [offset, setOffset] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [broken, setBroken] = useState("");

  const at = useRef(0); // the offset as of now, for handlers that run between renders
  const frame = useRef(0);
  const settle = useRef(0);
  const drag = useRef<{ id: number; x: number; from: number; moved: boolean; last: number; time: number; v: number } | null>(null);
  const press = useRef({ type: "mouse", wasActive: false, dragged: false });

  const rail = RAILS[set];
  const railY = (rail.y / 100) * size.h;
  const shelfY = (rail.shelf / 100) * size.h;
  const boxH = hangs ? Math.max(0, shelfY - railY - 8) : size.h * 0.24;
  const piece = hangs ? Math.min(size.h * 0.3, boxH * 0.8) : size.h * 0.22;
  const geo: RailSize = { count: items.length, piece, step: piece * (hangs ? 0.55 : 1.05), view: size.w, pad: Math.max(24, size.w * (rail.left / 100) + 12) };
  const geoRef = useRef(geo);
  geoRef.current = geo;

  const put = (value: number) => {
    at.current = value;
    setOffset(value);
  };
  const stop = () => cancelAnimationFrame(frame.current);
  const glide = (to: number) => {
    stop();
    if (reduced) return put(to);
    const from = at.current;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 380);
      put(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    const el = stage.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    backButton.current?.focus({ preventScroll: true });
    return () => {
      watch.disconnect();
      stop();
      clearTimeout(settle.current);
    };
  }, []);

  // a new size or a piece removed must not leave the rail beyond its end
  useEffect(() => put(clampOffset(at.current, geoRef.current)), [size.w, size.h, items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // the wheel needs a listener that may stop the page scrolling, which React's own cannot
  useEffect(() => {
    const el = stage.current!;
    const wheel = (e: WheelEvent) => {
      const g = geoRef.current;
      const delta = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 24 : 1);
      const next = clampOffset(at.current + delta, g);
      if (next === at.current) return; // at an end: let the page scroll
      e.preventDefault();
      stop();
      put(next);
      setActive(null);
      clearTimeout(settle.current);
      settle.current = window.setTimeout(() => glide(snapOffset(at.current, geoRef.current)), 160);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("[data-nodrag]")) return;
    stop();
    press.current = { type: e.pointerType, wasActive: false, dragged: false };
    drag.current = { id: e.pointerId, x: e.clientX, from: at.current, moved: false, last: e.clientX, time: e.timeStamp, v: 0 };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved) {
      if (Math.abs(e.clientX - d.x) < 6) return;
      d.moved = press.current.dragged = true;
      stage.current!.setPointerCapture(e.pointerId); // only now, so that a plain click still reaches the piece
      setActive(null);
    }
    const dt = Math.max(1, e.timeStamp - d.time);
    d.v = (d.last - e.clientX) / dt;
    d.last = e.clientX;
    d.time = e.timeStamp;
    const want = d.from + d.x - e.clientX;
    const held = clampOffset(want, geo);
    put(held + (want - held) * 0.3); // a little give past the ends
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) return;
    const velocity = reduced || e.timeStamp - d.time > 80 ? 0 : d.v;
    glide(flingTarget(at.current, velocity, geo));
  };

  const show = (i: number) => {
    setActive(i);
    glide(offsetToShow(i, at.current, geo));
  };
  const focusPiece = (i: number) => {
    show(i);
    requestAnimationFrame(() => requestAnimationFrame(() => stage.current?.querySelector<HTMLElement>(`[data-index="${i}"]`)?.focus({ preventScroll: true })));
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") return onBack();
    const last = items.length - 1;
    const from = active ?? -1;
    const to = e.key === "ArrowRight" ? Math.min(last, from + 1) : e.key === "ArrowLeft" ? Math.max(0, from - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (to === null || last < 0) return;
    e.preventDefault();
    focusPiece(to);
  };
  const page = (dir: 1 | -1) => {
    setActive(null);
    glide(snapOffset(at.current + dir * Math.max(geo.step, size.w * 0.6), geo));
  };

  const tap = (i: number) => {
    const p = press.current;
    if (p.dragged) return void (p.dragged = false); // the end of a drag is not a click
    if (p.type === "touch" && !p.wasActive) return show(i);
    onOpen(items[i].id);
  };

  const [first, last] = size.w ? drawnRange(offset, geo) : [0, -1];
  const drawn: number[] = [];
  for (let i = first; i <= last; i++) drawn.push(i);
  if (active !== null && active < items.length && !drawn.includes(active)) drawn.push(active);
  drawn.sort((a, b) => a - b);

  const src = railSrc(set);
  const scrolls = size.w > 0 && maxOffset(geo) > 0;
  const turn = reduced ? "" : "transition-transform duration-300 ease-out";

  const card = (i: number) => {
    const it = items[i];
    const width = Math.min(250, size.w - 16);
    const left = Math.min(size.w - width - 8, Math.max(8, pieceLeft(i, offset, geo) + piece / 2 - width / 2));
    return (
      <div data-nodrag data-testid="piece-card" className="absolute z-30 rounded-xl p-3 text-left shadow-xl" style={{ ...PILL, left, width, top: shelfY + 14 }}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 grow">
            <p className="truncate text-sm font-semibold text-stone-900">{it.name}</p>
            {it.brand && <p className="truncate text-xs text-stone-500">{it.brand}</p>}
          </div>
          <button type="button" aria-pressed={it.favourite} aria-label={it.favourite ? `Remove ${it.name} from favourites` : `Favourite ${it.name}`} onClick={() => onFavourite(it)} className={`shrink-0 p-1 ${it.favourite ? "text-rose" : "text-stone-400"}`}>
            <HeartIcon className="h-5 w-5" filled={it.favourite} />
          </button>
        </div>
        <button type="button" onClick={() => onOpen(it.id)} className="mt-1 block text-xs text-stone-600">
          {touch ? "Tap again" : "Click"} to open details page →
        </button>
        <button type="button" onClick={() => onPin(it.id)} className="mt-2 rounded-full bg-brand-dark px-3 py-1.5 text-xs font-medium text-white">
          + Add to outfit
        </button>
      </div>
    );
  };

  const arrow = (dir: 1 | -1) => (
    <button type="button" data-nodrag aria-label={dir < 0 ? "Scroll the rail left" : "Scroll the rail right"} disabled={dir < 0 ? offset <= 0.5 : offset >= maxOffset(geo) - 0.5} onClick={() => page(dir)} className={`absolute top-[46%] z-20 flex h-10 w-10 items-center justify-center rounded-full text-stone-700 shadow-md disabled:opacity-35 ${dir < 0 ? "left-2" : "right-2"}`} style={PILL}>
      {dir < 0 ? <BackIcon /> : <ChevronRight className="h-5 w-5" />}
    </button>
  );

  return (
    <div
      ref={stage}
      role="region"
      aria-label={`${section.label} rail, ${itemCount(items.length)}`}
      data-testid="closet-rail"
      data-offset={Math.round(offset)}
      onKeyDown={keys}
      onPointerDownCapture={down} // capture: this must run before the piece notes whether it was already turned
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={(e) => e.pointerType === "mouse" && !drag.current && setActive(null)}
      className={`relative -mx-4 touch-pan-y select-none overflow-clip md:mx-0 md:rounded-2xl md:shadow-xl ${shape === "wide" ? "aspect-video" : "h-[560px]"}`}
    >
      {broken === src ? <RailFallback set={set} /> : <img src={src} alt="" draggable={false} onError={() => setBroken(src)} className="absolute inset-0 h-full w-full object-cover" data-testid="rail-picture" />}

      <button ref={backButton} type="button" data-nodrag onClick={onBack} aria-label="Back to the room" className="absolute left-2 top-2 z-20 flex items-center gap-1 rounded-full py-1.5 pl-2 pr-3 text-sm text-stone-800 shadow-md" style={PILL}>
        <BackIcon /> Room
      </button>
      <h3 className="absolute right-2 top-2 z-20 rounded-lg px-3 py-1 text-right font-display text-base leading-tight text-stone-900 shadow" style={PILL}>
        {section.label}
        <span className="block font-sans text-xs text-stone-500">{itemCount(items.length)}</span>
      </h3>

      {items.length === 0 && (
        <p className="absolute left-1/2 top-1/2 -translate-x-1/2 rounded-lg px-4 py-2 text-sm" style={PILL}>
          Nothing hanging here yet.
        </p>
      )}

      {drawn.map((i) => {
        const it = items[i];
        const on = active === i;
        const aside = hangs && active !== null && !on ? Math.sign(i - active) * piece * 0.36 : 0;
        const pose = hangs ? `translateX(${aside}px) rotateY(${on ? 0 : 60}deg) scale(${on ? 1.12 : 1})` : `translateY(${on ? -14 : 0}px) scale(${on ? 1.08 : 1})`;
        const top = hangs ? railY - 5 : shelfY - boxH;
        const height = hangs ? boxH + 5 : boxH;
        return (
          <Fragment key={it.id}>
            {/* the button stays put while the picture inside it turns, so the pointer never loses the piece it is on */}
            <button
              type="button"
              data-testid="rail-piece"
              data-index={i}
              data-turned={on}
              aria-label={[it.name, it.brand].filter(Boolean).join(", ") + `. ${i + 1} of ${items.length}. Open details`}
              onPointerEnter={(e) => e.pointerType === "mouse" && !drag.current?.moved && setActive(i)}
              onPointerDown={() => (press.current.wasActive = on)}
              onFocus={(e) => e.currentTarget.matches(":focus-visible") && show(i)}
              onClick={(e) => (e.detail === 0 ? onOpen(it.id) : tap(i))}
              className="absolute cursor-pointer outline-none focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-dashed focus-visible:outline-gold"
              style={{ left: pieceLeft(i, offset, geo) + (piece - geo.step) / 2, width: geo.step, top, height: hangs ? shelfY - top : height, zIndex: on ? 10 : 1 }}
            >
              <span aria-hidden className="pointer-events-none absolute top-0 block" style={{ left: (geo.step - piece) / 2, width: piece, height, perspective: 900 }}>
                <span className={`absolute inset-0 block ${turn}`} style={{ transform: pose, transformOrigin: hangs ? "50% 0" : "50% 100%", animation: reduced && on ? "closet-fade 160ms ease-out" : undefined }}>
                  {hangs && <Hanger />}
                  <Picture item={it} hangs={hangs} />
                </span>
              </span>
            </button>
            {on && card(i)}
          </Fragment>
        );
      })}

      {scrolls && (
        <>
          {arrow(-1)}
          {arrow(1)}
          {touch && (
            <p className="pointer-events-none absolute bottom-2 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 text-xs text-stone-600 shadow" style={PILL}>
              Swipe to browse ↔
            </p>
          )}
        </>
      )}
    </div>
  );
}
