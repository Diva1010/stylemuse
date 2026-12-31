import { useCallback, useEffect, useRef, useState } from "react";
import { Character, CHANGE_SWAP_MS, type CharacterHandle } from "./Character";
import { PictureCharacter } from "./PictureCharacter";
import { characterFor } from "./art";
import { computeLayout, createEngine, type Engine, type Layout } from "./engine";
import { Fir, LampPost, Robin } from "./Scenery";
import { GarmentIcon } from "./Garments";
import { WEAR_EVENT, type Look, type WearDrag } from "../wear";
import type { Lens } from "../../types";

const HINT_KEY = "stylemuse.winterhint";
/** Presses on these always belong to the page, never to the snow. */
const CONTROLS = "button,a,input,select,textarea,label,summary,nav,[role=button],[role=dialog],[data-glass]";
const PAGE_CONTROLS = `${CONTROLS},.card,article`;

/** Where the page's content sits, left and right. It changes with the window and from page to page. */
function usePageColumn(): [number, number] | null {
  const [column, setColumn] = useState<[number, number] | null>(null);
  useEffect(() => {
    const measure = () => {
      const rects = [...document.querySelectorAll(".app-shell > *")]
        .filter((el) => getComputedStyle(el).position !== "fixed")
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0);
      if (!rects.length) return;
      const next: [number, number] = [Math.round(Math.min(...rects.map((r) => r.left))), Math.round(Math.max(...rects.map((r) => r.right)))];
      // Home's sections are narrower than the frame around them: use them where there are any
      const inner = [...document.querySelectorAll(".app-shell > section")].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
      if (inner.length) next.splice(0, 2, Math.round(inner[0].left), Math.round(inner[0].right));
      setColumn((was) => (was && was[0] === next[0] && was[1] === next[1] ? was : next));
    };
    measure();
    const timer = setInterval(measure, 400);
    return () => clearInterval(timer);
  }, []);
  return column;
}

/** Winter: deep snow, a tall lamp post, someone bundled up under the lamp, and snowballs to roll, stack and throw. */
export function WinterScene({ lens }: { lens: Lens }) {
  // "whose fashion" picks who stands under the lamp (everything / neutral: the woman)
  const person = characterFor(lens);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const eng = useRef<Engine | null>(null);
  const who = useRef<CharacterHandle>(null);
  const [L, setL] = useState<Layout>(() => computeLayout(window.innerWidth, window.innerHeight));
  const layout = useRef(L);
  layout.current = L;
  const [birdAway, setBirdAway] = useState(false);
  const birdBack = useCallback(() => setBirdAway(false), []);
  const column = usePageColumn();
  const [look, setLook] = useState<Look | null>(null);
  /** The drawn person only stands in if one of the woman's pictures will not load; the man never gives way to it. */
  const [drawn, setDrawn] = useState(false);
  const swap = useRef(0);
  const [drag, setDrag] = useState<WearDrag | null>(null);
  /** Stays in front of the page for a moment after a drop, so the change is seen. */
  const [showing, setShowing] = useState(0);
  const [still] = useState(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  const [hint, setHint] = useState(() => {
    try {
      return !localStorage.getItem(HINT_KEY);
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const e = createEngine(back.current!, front.current!, {
      reduceMotion: still,
      hitPerson(x, y, r) {
        // the flying ball, in the person's own drawing space
        const p = layout.current.person;
        const k = 200 / p.w;
        const lx = (x - p.left) * k;
        const ly = (y - p.top) * k;
        const pad = r * k * 0.6;
        if (!who.current?.test(lx, ly, pad)) return false;
        who.current.hit(Math.max(62, Math.min(138, lx)), Math.max(40, Math.min(300, ly)));
        return true;
      },
      onThrow: () => setBirdAway(true),
      onSnowman: () => who.current?.cheer(),
    });
    eng.current = e;
    if (import.meta.env.DEV) Object.assign(window, { __snow: e });

    const onResize = () => {
      const next = computeLayout(window.innerWidth, window.innerHeight);
      setL(next);
      e.resize(next);
      // room under the page for the whole person, which on phones also has the tab bar beneath it
      document.documentElement.style.setProperty("--winter-pad", `${Math.round(Math.max(330 * next.sc, next.H - next.person.top + 8))}px`);
    };
    onResize();
    window.addEventListener("resize", onResize);

    const dismiss = () => {
      setHint(false);
      try {
        localStorage.setItem(HINT_KEY, "1");
      } catch {
        /* fine */
      }
    };
    const mine = (target: EventTarget | null, x: number, y: number) => {
      const on = target as Element | null;
      // the snow and snowballs on a tile can be picked up, though not through a button
      if ((e.overTileSnow(x, y) || e.overBall(x, y)) && !on?.closest?.(CONTROLS)) return true;
      return !on?.closest?.(PAGE_CONTROLS) && y >= layout.current.surfaceY - 24 * layout.current.sc;
    };
    let dragging = false;
    const down = (ev: PointerEvent) => {
      if (ev.button !== 0 || !mine(ev.target, ev.clientX, ev.clientY)) return;
      if (!e.grab(ev.clientX, ev.clientY)) return;
      ev.preventDefault();
      ev.stopPropagation();
      dragging = true;
      document.body.style.userSelect = "none";
      document.body.style.cursor = "grabbing";
      dismiss();
    };
    const move = (ev: PointerEvent) => {
      e.move(ev.clientX, ev.clientY);
      if (!dragging) document.body.style.cursor = e.overBall(ev.clientX, ev.clientY) || e.overTileSnow(ev.clientX, ev.clientY) ? "grab" : "";
    };
    const up = () => {
      if (!dragging) return;
      dragging = false;
      e.release();
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      // the click that follows the drag must not press whatever is underneath
      const eat = (ev: Event) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      window.addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", eat, { capture: true }), 60);
    };
    // on touch screens, a press on the snow must not scroll the page
    const touch = (ev: TouchEvent) => {
      const t = ev.touches[0];
      if (t && mine(ev.target, t.clientX, t.clientY)) ev.preventDefault();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("touchstart", touch, { passive: false });
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("touchstart", touch);
      document.body.style.cursor = "";
      document.documentElement.style.removeProperty("--winter-pad");
      e.destroy();
      eng.current = null;
    };
  }, [still]);

  const overPerson = (x: number, y: number, p = layout.current.person) => x > p.left - 36 && x < p.left + p.w + 36 && y > p.top - 36 && y < p.top + p.h + 36;
  /** Twirl, and swap the clothes while they can't be seen. */
  const changeTo = (to: Look | null) => {
    clearTimeout(swap.current);
    who.current?.change(to);
    swap.current = window.setTimeout(() => setLook(to), still ? 0 : CHANGE_SWAP_MS);
    setShowing((n) => n + 1);
  };
  // a different profile starts again in everyday clothes
  useEffect(() => {
    clearTimeout(swap.current);
    setLook(null);
  }, [lens]);
  useEffect(() => () => clearTimeout(swap.current), []);
  useEffect(() => {
    const onWear = (ev: Event) => {
      const d = (ev as CustomEvent<WearDrag>).detail;
      setHint(false); // the snowball tip would sit on top of the person
      if (d.phase === "move") return setDrag(d);
      setDrag(null);
      if (d.phase !== "drop" || !overPerson(d.x, d.y)) return;
      changeTo(d.look);
    };
    window.addEventListener(WEAR_EVENT, onWear);
    return () => window.removeEventListener(WEAR_EVENT, onWear);
  }, []);
  useEffect(() => {
    if (!showing) return;
    const t = setTimeout(() => setShowing(0), 2800);
    return () => clearTimeout(t);
  }, [showing]);
  const lob = (x: number, y: number) => eng.current?.lob(x, y);
  const spot = { position: "absolute", left: L.person.left, top: L.person.top, width: L.person.w, height: L.person.h } as const;
  const inFront = !!drag || showing > 0;
  const near = !!drag && overPerson(drag.x, drag.y);

  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(false), 14000);
    return () => clearTimeout(t);
  }, [hint]);

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden>
        <Fir x={L.treeX} ground={L.surfaceY + 6 * L.sc} sc={L.sc} />
        <canvas ref={back} className="absolute left-0 top-0" />
        <LampPost L={L} />
      </div>
      <Robin L={L} away={birdAway} onBack={birdBack} still={still} />
      {/* the person has a layer of their own, which comes to the front while a piece is being brought to them */}
      <div className={`pointer-events-none fixed inset-0 ${inFront ? "z-40" : "z-0"}`} aria-hidden>
        {drag && (
          <div
            className={`absolute rounded-full blur-md transition ${near ? "scale-110 bg-amber-200/90" : "bg-white/85"}`}
            style={{ left: L.person.left - 6, top: L.person.top + 4, width: L.person.w + 12, height: L.person.h - 4 }}
          />
        )}
        {drawn && person === "woman" ? (
          <Character ref={who} kind={person} look={look} still={still} onThrow={lob} style={spot} />
        ) : (
          <PictureCharacter key={person} ref={who} kind={person} look={look} still={still} onThrow={lob} style={spot} onFail={() => person === "woman" && setDrawn(true)} />
        )}
        {drag && (
          <p
            className="absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-brand px-3 py-1 text-xs font-medium text-white shadow-lg"
            style={{ left: Math.max(70, L.person.left + L.person.w / 2), top: L.person.top - 30 }}
          >
            {near ? "Let go to wear it" : "Drop it on me"}
          </p>
        )}
      </div>
      {drag && (
        <div
          className={`pointer-events-none fixed z-50 transition-transform ${near ? "scale-125" : "rotate-6"}`}
          style={{ left: drag.x - 45, top: drag.y - 54, width: 90, height: 108 }}
          data-testid="wear-ghost"
        >
          <GarmentIcon look={drag.look} />
        </div>
      )}
      <canvas ref={front} className="pointer-events-none fixed left-0 top-0 z-30" aria-hidden />
      {/* in two columns without a gutter the person is behind the page, and this button would sit on top of it */}
      {look && !drag && !(L.W >= 1024 && column && column[0] < L.person.left + L.person.w) && (
        <button
          type="button"
          onClick={() => changeTo(null)}
          className="fixed z-40 whitespace-nowrap rounded-full bg-white/80 px-3 py-1.5 text-xs font-medium text-brand-dark"
          style={{ left: Math.max(8, L.person.left + L.person.w / 2 - 58), top: L.person.top + L.person.h - 8 }}
        >
          ↺ Winter clothes
        </button>
      )}
      {hint && (
        <div className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4" style={{ bottom: L.W < 768 ? 140 : 16 }} data-testid="snow-hint">
          <p className="max-w-lg rounded-2xl bg-white/95 px-4 py-2 text-center text-xs text-stone-700 shadow-lg ring-1 ring-sky-100 sm:text-sm">
            ❄️ Drag along the snow, on the ground or on a tile, to roll a snowball. Flick to throw it. Place one on another to make a snowman.
          </p>
        </div>
      )}
    </>
  );
}
