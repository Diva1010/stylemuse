import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Look } from "../wear";
import { bodyUrl, clampTilt, FEET, frameFor, FRAMES, gazeFrame, HEAD_BOX, headUrl, hitsPicture, MOUTH, NECK, outfitFor, outfitUrls, posesFor, type Frame } from "./art";
import type { CharacterHandle, CharacterProps } from "./Character";
import { SnowStuck, Whirl } from "./CharacterFx";

/**
 * The person as pictures: a head layer behind a body layer. They breathe, sway, blink, follow the pointer with their eyes,
 * tilt their head, smile, wave, sip something warm, twirl into a new outfit, laugh, and flinch, shake and sometimes throw
 * one back when a snowball hits.
 */
type Act = "idle" | "tilt" | "glance" | "smile" | "wave" | "sip" | "laugh" | "change" | "cheer" | "shocked" | "shake" | "throw";
const LENGTH: Record<Act, number> = { idle: 3.2, tilt: 2.4, glance: 2.6, smile: 1.6, wave: 2, sip: 2.8, laugh: 1.6, change: 1.1, cheer: 2.2, shocked: 0.8, shake: 1.4, throw: 1.3 };
const IDLE_ACTS: Act[] = ["tilt", "glance", "wave", "sip", "smile", "idle"];

const loaded = new Map<string, Promise<void>>();
/** Fetch and decode once, so swapping frames never flickers. */
export function preload(url: string): Promise<void> {
  let p = loaded.get(url);
  if (!p) {
    p = new Promise<void>((done, fail) => {
      const img = new Image();
      img.onload = () => done();
      img.onerror = () => {
        loaded.delete(url);
        fail(new Error(url));
      };
      img.src = url;
    });
    loaded.set(url, p);
  }
  return p;
}

/** One whole outfit: the head frames (one showing) behind the body poses (one showing). */
function Layers({ look, reg }: { look: Look | null; reg?: (k: string) => (n: SVGElement | null) => void }) {
  const o = outfitFor(look);
  return (
    <>
      <g ref={reg?.("breathHead")}>
        <g ref={reg?.("head")}>
          {FRAMES.map((f) => (
            <image key={f} ref={reg?.(`f-${f}`)} href={headUrl(o.hat, f)} opacity={f === "idle" ? 1 : 0} data-frame={f} data-hat={o.hat} {...HEAD_BOX} />
          ))}
        </g>
      </g>
      <g ref={reg?.("torso")}>
        {posesFor(o.body).map((p) => (
          <image key={p} ref={reg?.(`p-${p}`)} href={bodyUrl(o.body, p)} opacity={p === "idle" ? 1 : 0} x="0" y="0" width="200" height="340" data-body={o.body} data-pose={p} />
        ))}
      </g>
    </>
  );
}

export const PictureCharacter = forwardRef<CharacterHandle, CharacterProps & { onFail: () => void }>(function PictureCharacter(
  { look = null, style, still, onThrow, onFail },
  handle,
) {
  const svg = useRef<SVGSVGElement>(null);
  const el = useRef<Record<string, SVGElement | null>>({});
  const reg = (k: string) => (n: SVGElement | null) => {
    el.current[k] = n;
  };
  /** What is on screen: it follows `look` once that outfit's pictures are ready. */
  const [shown, setShown] = useState<{ look: Look | null; from?: Look | null; ready: boolean }>({ look, ready: false });
  const [snow, setSnow] = useState<{ id: number; x: number; y: number }[]>([]);
  const [whirl, setWhirl] = useState(0);
  const st = useRef({ act: "idle" as Act, t: 0, queue: [] as Act[], pointer: null as number | null, gaze: "idle" as Frame, glance: "look-left" as Frame, blink: 2, thrown: false, id: 0 });
  const cb = useRef({ onThrow, onFail });
  cb.current = { onThrow, onFail };

  const start = (act: Act, queue: Act[] = []) => Object.assign(st.current, { act, t: 0, queue, thrown: false });

  useImperativeHandle(handle, () => ({
    test: hitsPicture,
    hit(x, y) {
      const id = ++st.current.id;
      setSnow((s) => [...s.slice(-5), { id, x, y }]);
      setTimeout(() => setSnow((s) => s.filter((o) => o.id !== id)), 5200);
      start("shocked", ["shake", ...(Math.random() < 0.65 ? (["throw", "laugh"] as Act[]) : [])]);
    },
    cheer() {
      start("cheer");
    },
    change() {
      const id = ++st.current.id;
      setWhirl(id);
      setTimeout(() => setWhirl((w) => (w === id ? 0 : w)), 1500);
      start("change", ["smile"]);
    },
  }));

  useEffect(() => {
    let live = true;
    Promise.all(outfitUrls(look).map(preload)).then(
      () => live && setShown((s) => (!s.ready ? { look, ready: true } : s.look === look ? s : { look, from: s.look, ready: true })),
      () => live && cb.current.onFail(),
    );
    return () => {
      live = false;
    };
  }, [look]);
  // once the first outfit is up, fetch the casual one quietly so the first change is instant
  useEffect(() => {
    if (!shown.ready) return;
    const t = setTimeout(() => outfitUrls("casual").forEach((u) => preload(u).catch(() => {})), 1200);
    return () => clearTimeout(t);
  }, [shown.ready]);
  // drop the old outfit after the cross-fade
  useEffect(() => {
    if (shown.from === undefined) return;
    const t = setTimeout(() => setShown({ look: shown.look, ready: true }), 400);
    return () => clearTimeout(t);
  }, [shown]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const r = svg.current?.getBoundingClientRect();
      if (r && r.width) st.current.pointer = ((e.clientX - r.left) / r.width) * 200 - NECK.x;
    };
    window.addEventListener("pointermove", onMove);
    let raf = 0;
    let prev = 0;
    let time = 0;
    const set = (k: string, attr: string, v: string | number) => el.current[k]?.setAttribute(attr, String(v));
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      const dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0.016;
      prev = ts;
      time += dt;
      const s = st.current;
      s.t += dt;
      if (s.t > LENGTH[s.act]) {
        const next = s.queue.shift();
        if (next) Object.assign(s, { act: next, t: 0, thrown: false });
        else if (s.act === "idle" && !still) {
          start(IDLE_ACTS[Math.floor(Math.random() * IDLE_ACTS.length)]);
          s.glance = Math.random() < 0.5 ? "look-left" : "look-right";
        } else start("idle");
      }
      const t = s.t;
      const k = t / LENGTH[s.act];
      const breathe = still ? 0 : Math.sin(time * 2.1);
      let tilt = still ? 0 : Math.sin(time * 0.8) * 1.2;
      let lean = still ? 0 : Math.sin(time * 0.7) * 0.8;
      let hop = 0;
      let dx = 0;
      let sx = 1; // squeezed sideways to look like a turn on the spot
      if (s.act === "tilt") tilt = Math.sin(k * Math.PI) * 3;
      else if (s.act === "change") {
        sx = Math.cos(k * Math.PI * 6);
        hop = Math.sin(k * Math.PI) * 26;
      } else if (s.act === "cheer") {
        hop = Math.abs(Math.sin(t * 8)) * 12;
        tilt = Math.sin(t * 9) * 3;
      } else if (s.act === "shocked") {
        lean = -5 * (1 - k);
        tilt = Math.sin(t * 34) * 3;
      } else if (s.act === "shake") {
        dx = Math.sin(t * 30) * 3 * (1 - k);
        tilt = Math.sin(t * 22) * 3 * (1 - k);
      } else if (s.act === "throw") {
        // lean back, then snap forward and let fly
        lean = k < 0.55 ? 6 * (k / 0.55) : -6 * (1 - (k - 0.55) / 0.45);
        if (k >= 0.55 && !s.thrown) {
          s.thrown = true;
          const box = svg.current!.getBoundingClientRect();
          cb.current.onThrow?.(box.left + box.width * 0.66, box.top + box.height * 0.4);
        }
      }

      s.blink -= dt;
      if (s.blink < -0.13) s.blink = 1.6 + Math.random() * 3.4;
      s.gaze = s.pointer === null ? (s.act === "glance" && k > 0.2 && k < 0.8 ? s.glance : "idle") : gazeFrame(s.pointer, s.gaze);
      const frame = frameFor(s.act, k, s.blink < 0, s.gaze);
      for (const f of FRAMES) set(`f-${f}`, "opacity", f === frame ? 1 : 0);
      // only outfits that have the picture can take the pose
      const pose = (s.act === "wave" || s.act === "sip") && el.current[`p-${s.act}`] ? s.act : "idle";
      for (const p of ["idle", "wave", "sip"]) set(`p-${p}`, "opacity", p === pose ? 1 : 0);
      set("head", "opacity", pose === "sip" ? 0 : 1);

      set("head", "transform", `rotate(${clampTilt(tilt + (s.pointer === null ? 0 : Math.max(-1, Math.min(1, s.pointer / 300)))).toFixed(2)} ${NECK.x} ${NECK.y})`);
      // breathing lifts the chest a touch; the head rides with the neck so the joint stays shut
      const grow = 0.004 * (1 + breathe);
      set("torso", "transform", `translate(0 ${FEET}) scale(1 ${(1 + grow).toFixed(4)}) translate(0 ${-FEET})`);
      set("breathHead", "transform", `translate(0 ${(-(FEET - NECK.y) * grow).toFixed(2)})`);
      const wide = Math.abs(sx) < 0.08 ? 0.08 : sx;
      set("all", "transform", `translate(${dx.toFixed(2)} ${-hop}) rotate(${lean.toFixed(2)} 100 ${FEET}) translate(100 0) scale(${wide.toFixed(3)} 1) translate(-100 0)`);
      const puff = (time % 3.4) / 1.5;
      set("breath", "opacity", puff < 1 && !still ? Math.sin(puff * Math.PI) * 0.55 : 0);
      set("breath", "transform", `translate(${MOUTH.x + 8 + puff * 24} ${MOUTH.y - puff * 7}) scale(${0.5 + puff * 0.7})`);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, [still]);

  return (
    <svg ref={svg} viewBox="0 0 200 340" style={{ overflow: "visible", ...style, visibility: shown.ready ? "visible" : "hidden" }} aria-hidden data-testid="person" data-art="picture">
      <defs>
        <radialGradient id="pp-shade">
          <stop offset="0" stopColor="rgba(50,50,100,.45)" />
          <stop offset="1" stopColor="rgba(50,50,100,0)" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy={FEET - 2} rx="60" ry="9" fill="url(#pp-shade)" />
      <g ref={reg("all")}>
        {shown.from !== undefined && (
          <g className="wt-fade-out">
            <Layers look={shown.from} />
          </g>
        )}
        <g key={outfitFor(shown.look).body} className={shown.from !== undefined ? "wt-fade-in" : undefined}>
          <Layers look={shown.look} reg={reg} />
        </g>
        <g ref={reg("breath")} opacity="0" fill="#fff">
          <circle cx="0" cy="0" r="5" />
          <circle cx="8" cy="-3" r="6.5" opacity="0.7" />
          <circle cx="16" cy="2" r="4" opacity="0.6" />
        </g>
        <SnowStuck snow={snow} />
      </g>
      {whirl > 0 && <Whirl key={whirl} />}
    </svg>
  );
});
