import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import type { Look } from "../wear";
import { bodyUrl, clampTilt, FEET, frameFor, FRAMES, gazeFrame, HEAD_BOX, headUrl, hitsPicture, loadOutfit, MOUTH, NECK, outfitFor, outfitUrls, posesFor, type Frame, type Outfit, type Who } from "./art";
import { Burst } from "./Burst";
import type { CharacterHandle, CharacterProps } from "./Character";
import { SnowStuck } from "./CharacterFx";
import { burstCover, CHANGE_SECONDS, changeMotion, FADE_SECONDS, spring } from "./motion";

/**
 * The person as pictures: a head layer behind a body layer. They breathe, sway, blink, follow the pointer with their eyes,
 * tilt their head, smile, wave, sip something warm, hop into a new outfit, laugh, and flinch, shake and sometimes throw
 * one back when a snowball hits.
 *
 * Every movement is one requestAnimationFrame loop that writes only `transform` and `opacity` straight to the elements:
 * no layout work and no React updates while animating. With reduced motion only the pictures change.
 */
type Act = "idle" | "tilt" | "glance" | "smile" | "wave" | "sip" | "laugh" | "change" | "cheer" | "shocked" | "shake" | "throw";
const LENGTH: Record<Act, number> = { idle: 3.2, tilt: 2.4, glance: 2.6, smile: 1.6, wave: 2, sip: 2.8, laugh: 1.6, change: CHANGE_SECONDS, cheer: 2.2, shocked: 0.8, shake: 1.4, throw: 1.3 };
const IDLE_ACTS: Act[] = ["tilt", "glance", "wave", "sip", "smile", "idle"];

const loaded = new Map<string, { ready: Promise<void>; img: HTMLImageElement }>();
/** Fetch and decode once, and hold on to it, so a picture is ready to paint the moment it is shown. */
export function preload(url: string): Promise<void> {
  let entry = loaded.get(url);
  if (!entry) {
    const img = new Image();
    img.src = url;
    const ready = img.decode().catch((error) => {
      loaded.delete(url);
      throw error;
    });
    loaded.set(url, (entry = { ready, img }));
  }
  return entry.ready;
}

type Reg = (k: string) => (n: HTMLElement | null) => void;
const pc = (v: number, of: number) => `${(v / of) * 100}%`;
const FILL = { position: "absolute", left: 0, top: 0, width: "100%", height: "100%", maxWidth: "none" } as const;
const HEAD_STYLE = {
  position: "absolute",
  left: pc(HEAD_BOX.x, 200),
  top: pc(HEAD_BOX.y, 340),
  width: pc(HEAD_BOX.width, 200),
  height: pc(HEAD_BOX.height, 340),
  transformOrigin: `${pc(NECK.x - HEAD_BOX.x, HEAD_BOX.width)} ${pc(NECK.y - HEAD_BOX.y, HEAD_BOX.height)}`,
  willChange: "transform",
} as const;
const FEET_ORIGIN = `50% ${pc(FEET, 340)}`;

/** One whole outfit: the head frames (one showing) behind the body poses (one showing). `old` is the one being left. */
function Layers({ who, look, poses, reg, old }: Outfit & { who: Who; reg: Reg; old: boolean }) {
  const o = outfitFor(look);
  const r: Reg = old ? () => () => {} : reg;
  return (
    <div ref={reg(old ? "old" : "new")} style={FILL}>
      <div ref={r("head")} data-part="head" style={HEAD_STYLE}>
        {FRAMES.map((f) => (
          <img key={f} ref={r(`f-${f}`)} src={headUrl(o.hat, f, undefined, who)} alt="" decoding="sync" draggable={false} data-frame={f} data-hat={o.hat} style={{ ...FILL, opacity: f === "idle" ? 1 : 0 }} />
        ))}
      </div>
      <div ref={r("torso")} style={{ ...FILL, transformOrigin: FEET_ORIGIN, willChange: "transform" }}>
        {poses.map((p) => (
          <img key={p} ref={r(`p-${p}`)} src={bodyUrl(o.body, p, undefined, who)} alt="" decoding="sync" draggable={false} data-body={o.body} data-pose={p} style={{ ...FILL, opacity: p === "idle" ? 1 : 0 }} />
        ))}
      </div>
    </div>
  );
}

/** Write a style only when it differs, so a still picture costs nothing. */
function put(node: HTMLElement | null | undefined, key: "opacity" | "transform", value: string) {
  if (node && node.style[key] !== value) node.style[key] = value;
}

export const PictureCharacter = forwardRef<CharacterHandle, CharacterProps & { onFail: () => void }>(function PictureCharacter(
  { kind: who, look = null, style, still, onThrow, onFail },
  handle,
) {
  const el = useRef<Record<string, HTMLElement | null>>({});
  const reg: Reg = (k) => (n) => {
    el.current[k] = n;
  };
  /** What is on screen: it follows `look` once that outfit's pictures are ready. */
  const [shown, setShown] = useState<Outfit & { from?: Outfit; ready: boolean }>({ look, poses: posesFor(outfitFor(look).body), ready: false });
  const [snow, setSnow] = useState<{ id: number; x: number; y: number }[]>([]);
  const st = useRef({
    act: "idle" as Act, t: 0, since: 0, queue: [] as Act[], pointer: null as number | null, gaze: "idle" as Frame, glance: "look-left" as Frame,
    blink: 2, thrown: false, id: 0, fade: null as number | null,
    face: "idle" as Frame, was: "idle" as Frame, mix: 1,
    tilt: { x: 0, v: 0 }, lean: { x: 0, v: 0 },
  });
  // where the person stands, from the layout we were given: nothing has to be measured on the page
  const place = { left: Number(style?.left ?? 0), top: Number(style?.top ?? 0), width: Number(style?.width ?? 200), height: Number(style?.height ?? 340) };
  const live = useRef({ onThrow, onFail, place });
  live.current = { onThrow, onFail, place };

  const start = (act: Act, queue: Act[] = []) => Object.assign(st.current, { act, t: 0, since: performance.now(), queue, thrown: false });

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
    change(to) {
      // the new pictures start loading now, so they are decoded by the time the cloud is thickest
      outfitUrls(to, undefined, who).forEach((u) => preload(u).catch(() => {}));
      if (!still) start("change", ["smile"]);
    },
  }));

  useEffect(() => {
    let current = true;
    loadOutfit(who, look, preload).then((next) => {
      if (!current) return;
      if (!next) return live.current.onFail();
      setShown((s) => (!s.ready || still ? { ...next, ready: true } : s.look === next.look ? s : { ...next, from: { look: s.look, poses: s.poses }, ready: true }));
    });
    return () => {
      current = false;
    };
  }, [who, look, still]);
  // once the first outfit is up, fetch the casual one quietly so the first change is instant
  useEffect(() => {
    if (!shown.ready) return;
    const t = setTimeout(() => outfitUrls("casual", undefined, who).forEach((u) => preload(u).catch(() => {})), 1200);
    return () => clearTimeout(t);
  }, [shown.ready, who]);
  // hide the incoming outfit before it is first painted; the loop fades it in
  useLayoutEffect(() => {
    if (shown.from === undefined) return;
    st.current.fade = 0;
    put(el.current.new, "opacity", "0");
  }, [shown]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const { left, width } = live.current.place;
      if (width) st.current.pointer = ((e.clientX - left - width / 2) / width) * 200;
    };
    window.addEventListener("pointermove", onMove);
    let raf = 0;
    let prev = 0;
    let time = 0;
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      const dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0.016;
      prev = ts;
      time += dt;
      const s = st.current;
      const e = el.current;
      // the change is timed by the clock, to stay in step with the swap however slow the frames are
      s.t = s.act === "change" ? (performance.now() - s.since) / 1000 : s.t + dt;
      if (s.t > LENGTH[s.act]) {
        const next = s.queue.shift();
        if (next) Object.assign(s, { act: next, t: 0, thrown: false });
        else if (s.act === "idle" && !still) {
          start(IDLE_ACTS[Math.floor(Math.random() * IDLE_ACTS.length)]);
          s.glance = Math.random() < 0.5 ? "look-left" : "look-right";
        } else start("idle");
      }
      const t = s.t;
      const k = Math.min(1, t / LENGTH[s.act]);
      /** Grows from nothing and dies away again, so a movement neither starts nor ends with a jump. */
      const swell = Math.min(1, t * 4, (LENGTH[s.act] - t) * 3);
      /** A rounded bounce, `rate` times a second: it never has a sharp corner at the bottom. */
      const bounce = (rate: number) => (1 - Math.cos(t * rate * 2 * Math.PI)) / 2;
      const breathe = Math.sin(time * 2.1);
      let tilt = Math.sin(time * 0.8) * 1.2; // where the head and body want to be: springs take them there
      let lean = Math.sin(time * 0.7) * 0.8;
      let wobble = 0; // added on top of the spring
      let hop = 0;
      let dx = 0;
      let sx = 1;
      let sy = 1;
      if (s.act === "tilt") tilt = Math.sin(k * Math.PI) * 3;
      else if (s.act === "change") ({ hop, sx, sy } = changeMotion(k));
      else if (s.act === "cheer") {
        hop = bounce(2) * 9 * swell;
        wobble = Math.sin(t * 5) * 1.8 * swell;
      } else if (s.act === "laugh") {
        // shoulders shaking: small soft bounces with the head rocking slowly
        hop = bounce(3) * 3 * swell;
        sy = 1 + bounce(3) * 0.008 * swell;
        wobble = Math.sin(t * 5.5) * 1.6 * swell;
      } else if (s.act === "shocked") {
        lean = -4 * Math.sin(k * Math.PI); // one soft recoil
      } else if (s.act === "shake") {
        // brushing the snow off: two unhurried sways
        dx = Math.sin(k * 4 * Math.PI) * 1.5 * swell;
        wobble = Math.sin(k * 4 * Math.PI) * 2.2 * swell;
      } else if (s.act === "throw") {
        // lean back, then snap forward and let fly
        lean = k < 0.55 ? 6 * (k / 0.55) : -6 * (1 - (k - 0.55) / 0.45);
        if (k >= 0.55 && !s.thrown) {
          s.thrown = true;
          const p = live.current.place;
          live.current.onThrow?.(p.left + p.width * 0.66, p.top + p.height * 0.4);
        }
      }
      if (s.pointer !== null) tilt += Math.max(-1, Math.min(1, s.pointer / 300));

      s.blink -= dt;
      if (s.blink < -0.13) s.blink = 1.6 + Math.random() * 3.4;
      s.gaze = s.pointer === null ? (s.act === "glance" && k > 0.2 && k < 0.8 ? s.glance : "idle") : gazeFrame(s.pointer, s.gaze);
      const frame = frameFor(s.act, k, s.blink < 0, s.gaze);
      // one face melts into the next (the old one stays solid underneath); a blink is quick enough to just swap
      if (frame !== s.face) Object.assign(s, { was: s.face, face: frame, mix: still || frame === "blink" || s.face === "blink" ? 1 : 0 });
      s.mix = Math.min(1, s.mix + dt / 0.16);
      for (const f of FRAMES) {
        const node = e[`f-${f}`];
        put(node, "opacity", f === s.face ? (s.mix === 1 ? "1" : s.mix.toFixed(3)) : f === s.was && s.mix < 1 ? "1" : "0");
        if (node) node.style.zIndex = f === s.face ? "1" : "0";
      }
      // only outfits that have the picture can take the pose
      const pose = (s.act === "wave" || s.act === "sip") && e[`p-${s.act}`] ? s.act : "idle";
      for (const p of ["idle", "wave", "sip"]) put(e[`p-${p}`], "opacity", p === pose ? "1" : "0");
      put(e.head, "opacity", pose === "sip" ? "0" : "1");

      if (s.fade !== null) {
        s.fade = Math.min(1, s.fade + dt / FADE_SECONDS);
        put(e.new, "opacity", s.fade.toFixed(3));
        put(e.old, "opacity", (1 - s.fade).toFixed(3));
        if (s.fade === 1) {
          s.fade = null;
          setShown((o) => ({ look: o.look, poses: o.poses, ready: true })); // once per change: drop the old outfit
        }
      }
      if (still) return; // reduced motion: the pictures change, nothing moves

      const unit = live.current.place.width / 200; // one drawing unit in screen pixels
      // breathing lifts the chest a touch; the head rides with the neck so the joint stays shut
      const grow = 0.004 * (1 + breathe);
      const angle = clampTilt(spring(s.tilt, tilt, dt) + wobble);
      put(e.head, "transform", `translate3d(0, ${(-(FEET - NECK.y) * grow * unit).toFixed(2)}px, 0) rotate(${angle.toFixed(2)}deg)`);
      put(e.torso, "transform", `scale(1, ${(1 + grow).toFixed(4)})`);
      put(e.all, "transform", `translate3d(${(dx * unit).toFixed(2)}px, ${(-hop * unit).toFixed(2)}px, 0) rotate(${spring(s.lean, lean, dt).toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`);

      const puff = (time % 3.4) / 1.5;
      put(e.breath, "opacity", (puff < 1 ? Math.sin(puff * Math.PI) * 0.55 : 0).toFixed(2));
      if (puff < 1) put(e.breath, "transform", `translate3d(${((8 + puff * 24) * unit).toFixed(1)}px, ${(-puff * 7 * unit).toFixed(1)}px, 0) scale(${(0.5 + puff * 0.7).toFixed(2)})`);

      const cover = s.act === "change" ? burstCover(t) : 0;
      put(e.cloud, "opacity", cover.toFixed(2));
      put(e.flakes, "opacity", cover.toFixed(2));
      put(e.sparks, "opacity", cover.toFixed(2));
      if (cover) {
        const spread = 0.7 + 0.5 * k;
        put(e.cloud, "transform", `scale(${(0.8 + 0.3 * k).toFixed(3)})`);
        put(e.flakes, "transform", `scale(${spread.toFixed(3)})`);
        put(e.sparks, "transform", `scale(${spread.toFixed(3)}) rotate(${(k * 24 - 12).toFixed(1)}deg)`);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, [still]);

  const now = { look: shown.look, poses: shown.poses, old: false };
  const outfits = shown.from === undefined ? [now] : [{ ...shown.from, old: true }, now];
  return (
    <div style={{ ...style, visibility: shown.ready ? "visible" : "hidden" }} aria-hidden data-testid="person" data-art="picture" data-who={who}>
      <div style={{ position: "absolute", left: pc(40, 200), top: pc(FEET - 11, 340), width: pc(120, 200), height: pc(18, 340), background: "radial-gradient(closest-side, rgba(50,50,100,.45), rgba(50,50,100,0))" }} />
      <div ref={reg("all")} data-part="all" style={{ ...FILL, transformOrigin: FEET_ORIGIN, willChange: still ? undefined : "transform" }}>
        {outfits.map((o) => (
          <Layers key={outfitFor(o.look).body} who={who} look={o.look} poses={o.poses} old={o.old} reg={reg} />
        ))}
        {!still && (
          <div ref={reg("breath")} style={{ position: "absolute", left: pc(MOUTH.x, 200), top: pc(MOUTH.y, 340), width: pc(16, 200), height: pc(12, 340), opacity: 0, willChange: "transform, opacity" }}>
            {[[0, 0, 10, 1], [8, -3, 13, 0.7], [20, 4, 8, 0.6]].map(([x, y, d, o]) => (
              <span key={x} style={{ position: "absolute", left: pc(x - d / 2, 16), top: pc(y - d / 2, 12), width: pc(d, 16), aspectRatio: "1", borderRadius: "50%", background: "#fff", opacity: o }} />
            ))}
          </div>
        )}
        {snow.length > 0 && (
          <svg viewBox="0 0 200 340" style={{ ...FILL, overflow: "visible" }}>
            <SnowStuck snow={snow} />
          </svg>
        )}
      </div>
      {!still && <Burst reg={reg} />}
    </div>
  );
});
