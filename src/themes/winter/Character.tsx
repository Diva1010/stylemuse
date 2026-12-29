import type React from "react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Look } from "../wear";

/**
 * The person under the lamp, drawn like an animated-film character: soft volume shading, big glossy eyes, warm lamp rim light.
 * A small behaviour loop picks what they do next (sip, wave, look behind, warm their hands, catch a flake...). Their eyes follow
 * the pointer, and a thrown snowball makes them flinch, laugh, brush off and sometimes throw one back.
 */
export interface CharacterHandle {
  /** A snowball hit at this spot, in the character's own 200x340 drawing space. */
  hit(x: number, y: number): void;
  cheer(): void;
  /** A twirl to change clothes; the new look should be swapped in halfway (CHANGE_SWAP_MS). */
  change(to: Look | null): void;
}

type Act = "idle" | "sip" | "wave" | "back" | "warm" | "catch" | "adjust" | "shocked" | "laugh" | "brush" | "throw" | "cheer" | "change" | "pose" | "swing" | "rush" | "dance" | "twirl" | "watch" | "shades" | "flaunt";
type Pt = [number, number];
const LENGTH: Record<Act, number> = { idle: 3.2, sip: 3.4, wave: 2.6, back: 3.6, warm: 3.2, catch: 3, adjust: 2.4, shocked: 0.8, laugh: 1.6, brush: 1.6, throw: 1.3, cheer: 2.2, change: 1.1, pose: 2.8, swing: 3, rush: 2.6, dance: 3, twirl: 2.2, watch: 2.8, shades: 3, flaunt: 2.6 };
const IDLE_ACTS: Act[] = ["sip", "wave", "back", "warm", "catch", "adjust", "back", "sip"];

export const CHANGE_SWAP_MS = 550;
/** What they get up to in each look. */
const LOOK_ACTS: Record<Look, Act[]> = {
  work: ["sip", "swing", "rush", "sip", "back", "swing", "wave"],
  casual: ["dance", "wave", "back", "dance", "catch"],
  suit: ["twirl", "wave", "back", "dance"],
  dress: ["twirl", "wave", "back", "twirl"],
  luxury: ["watch", "shades", "flaunt", "back", "shades"],
};
/** Where the hands rest. */
const REST: Record<Look, [Pt, Pt]> = {
  work: [[46, 232], [134, 196]],
  casual: [[60, 236], [140, 236]],
  suit: [[56, 238], [144, 238]],
  dress: [[68, 212], [146, 232]],
  luxury: [[46, 230], [140, 228]],
};
const SKIN = ["#ffe0c8", "#f3bd98", "#d58e72"];
const SHOE: Record<Look, "boots" | "sneakers" | "oxfords" | "heels"> = { work: "boots", casual: "sneakers", suit: "oxfords", dress: "heels", luxury: "oxfords" };

const SHOULDER: Record<"l" | "r", Pt> = { l: [68, 164], r: [132, 164] };
const UPPER = 46;
const FORE = 44;

/** Where the elbow and hand go for a hand target: two bones, elbow pointing outwards. */
function solve(side: "l" | "r", [tx, ty]: Pt): { elbow: Pt; hand: Pt } {
  const [sx, sy] = SHOULDER[side];
  const dx = tx - sx;
  const dy = ty - sy;
  const d = Math.max(4, Math.min(UPPER + FORE - 0.5, Math.hypot(dx, dy)));
  const a = Math.atan2(dy, dx);
  const b = Math.acos(Math.max(-1, Math.min(1, (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d))));
  const cands = [a + b, a - b].map((t): Pt => [sx + Math.cos(t) * UPPER, sy + Math.sin(t) * UPPER]);
  const elbow = (side === "l") === cands[0][0] < cands[1][0] ? cands[0] : cands[1];
  return { elbow, hand: [sx + Math.cos(a) * d, sy + Math.sin(a) * d] };
}

const LOOKS = {
  woman: { coat: ["#e9b684", "#c98a55", "#8f5a34"], beanie: ["#e0566c", "#b32a48", "#741531"], scarf: ["#fff6ea", "#ead9c2"], stripe: "#c8456a", hair: ["#9a5a34", "#4a2414"], glove: ["#cdb4ea", "#8a68b8"], legs: "#35304a", boot: ["#b57b50", "#6b3f25"] },
  man: { coat: ["#607099", "#3a4668", "#1f2640"], beanie: ["#f0bd55", "#cf8f22", "#8c5c10"], scarf: ["#e4485a", "#a81e34"], stripe: "#f4e6d4", hair: ["#4a3a34", "#1e1512"], glove: ["#b98a5e", "#6e4a2c"], legs: "#3d5686", boot: ["#7d5438", "#3c2416"] },
};

interface Props {
  kind: "woman" | "man";
  look?: Look | null;
  style?: React.CSSProperties;
  still?: boolean;
  /** The throw leaves the hand at this spot (page coordinates). */
  onThrow?: (x: number, y: number) => void;
}

export const Character = forwardRef<CharacterHandle, Props>(function Character({ kind, look = null, style, still, onThrow }, handle) {
  const P = LOOKS[kind];
  const woman = kind === "woman";
  const body = look === "work" ? "coat" : look === "casual" ? "tee" : look === "dress" ? "dress" : look ? "suit" : null;
  const sleeve = body === "coat" ? ["#f0d6b4", "#d8b48c", "#96704c"] : body === "suit" ? ["#564a62", "#2c2433", "#150f1a"] : body === "dress" ? ["#ee6172", "#c8283a", "#8a1424"] : body === "tee" ? SKIN : P.coat;
  const tee = woman ? "#f07f9a" : "#3f8f9e";
  const shoes = look ? SHOE[look] : "boots";
  const [change, setChange] = useState(0);
  const lookRef = useRef(look);
  lookRef.current = look;
  const svg = useRef<SVGSVGElement>(null);
  const el = useRef<Record<string, SVGElement | null>>({});
  const reg = (k: string) => (n: SVGElement | null) => {
    el.current[k] = n;
  };
  const [snow, setSnow] = useState<{ id: number; x: number; y: number }[]>([]);
  const st = useRef({ act: "idle" as Act, t: 0, queue: [] as Act[], hand: { l: [54, 242] as Pt, r: [126, 214] as Pt }, turn: 0, gaze: [0, 0] as Pt, pointer: null as Pt | null, blink: 2, thrown: false, id: 0 });
  const throwCb = useRef(onThrow);
  throwCb.current = onThrow;

  const start = (act: Act, queue: Act[] = []) => Object.assign(st.current, { act, t: 0, queue, thrown: false });

  useImperativeHandle(handle, () => ({
    hit(x, y) {
      const id = ++st.current.id;
      setSnow((s) => [...s.slice(-5), { id, x, y }]);
      setTimeout(() => setSnow((s) => s.filter((o) => o.id !== id)), 5200);
      start("shocked", ["laugh", "brush", ...(Math.random() < 0.65 ? (["throw"] as Act[]) : [])]);
    },
    cheer() {
      start("cheer");
    },
    change(to) {
      const id = ++st.current.id;
      setChange(id);
      setTimeout(() => setChange((c) => (c === id ? 0 : c)), 1500);
      start("change", [to ? "pose" : "wave"]);
    },
  }));

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const r = svg.current?.getBoundingClientRect();
      if (!r || !r.width) return;
      st.current.pointer = [((e.clientX - r.left) / r.width) * 200, ((e.clientY - r.top) / r.height) * 340];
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
          const acts = lookRef.current ? LOOK_ACTS[lookRef.current] : IDLE_ACTS;
          start(acts[Math.floor(Math.random() * acts.length)]);
        }
        else start("idle");
      }
      const t = s.t;
      const k = t / LENGTH[s.act];
      const breathe = still ? 0 : Math.sin(time * 2.1);

      // what each act asks for
      const worn = lookRef.current;
      let l: Pt = worn ? [REST[worn][0][0], REST[worn][0][1] + breathe] : [55, 243 + breathe];
      let r: Pt = worn ? [REST[worn][1][0], REST[worn][1][1] + breathe] : [128, 212 + breathe];
      let sx = 1; // squeezed sideways to look like a turn on the spot
      let papers = -1;
      let peek = 0;
      let turn = 0;
      let tilt = Math.sin(time * 0.8) * 1.6;
      let mouth: "smile" | "o" | "laugh" = "smile";
      let brow = 0;
      let shut = 0;
      let cup = !worn || worn === "work" ? 1 : 0;
      let hop = 0;
      let lean = still ? 0 : Math.sin(time * 0.7) * 0.8;
      if (s.act === "sip" && k > 0.12 && k < 0.82) {
        r = [112, 132];
        tilt = -5;
        shut = k > 0.35 && k < 0.7 ? 1 : 0;
      } else if (s.act === "wave") {
        l = [30 + Math.sin(t * 11) * 14, 92];
        tilt = -6;
        mouth = "laugh";
        brow = -2;
      } else if (s.act === "back") {
        turn = k < 0.15 ? k / 0.15 : k < 0.3 ? 1 + (k - 0.15) / 0.15 : k < 0.7 ? 2 : k < 0.85 ? 2 - (k - 0.7) / 0.15 : Math.max(0, 1 - (k - 0.85) / 0.15);
        lean = turn * 1.6;
      } else if (s.act === "warm") {
        const rub = Math.sin(t * 16) * 3;
        l = [92, 140 + rub];
        r = [108, 140 - rub];
        cup = 0;
        tilt = 4;
        mouth = "o";
        shut = 1;
      } else if (s.act === "catch") {
        l = [28, 158 + Math.sin(t * 3) * 5];
        turn = -0.7;
        tilt = -8;
        brow = -3;
      } else if (s.act === "adjust") {
        l = [66, 46 + Math.sin(t * 9) * 3];
        tilt = 5;
      } else if (s.act === "shocked") {
        mouth = "o";
        brow = -7;
        l = [30, 150];
        r = [170, 150];
        cup = 0;
        tilt = Math.sin(t * 34) * 7 * (1 - k);
        lean = -4 * (1 - k);
      } else if (s.act === "laugh") {
        mouth = "laugh";
        shut = 2;
        hop = Math.abs(Math.sin(t * 11)) * 3;
        tilt = Math.sin(t * 8) * 4;
        l = [82, 206];
        r = [118, 206];
        cup = 0;
      } else if (s.act === "brush") {
        const sw = Math.sin(t * 13);
        l = [84 + sw * 10, 186 + sw * 22];
        r = [116 - sw * 10, 186 - sw * 22];
        cup = 0;
        tilt = 7;
      } else if (s.act === "throw") {
        cup = 0;
        brow = 3;
        if (k < 0.55) {
          r = [178, 100];
          l = [34, 170];
          lean = 5;
        } else {
          r = [96, 150];
          lean = -6;
          mouth = "laugh";
          if (!s.thrown) {
            s.thrown = true;
            const box = svg.current!.getBoundingClientRect();
            throwCb.current?.(box.left + box.width * 0.66, box.top + box.height * 0.4);
          }
        }
      } else if (s.act === "cheer") {
        const clap = Math.abs(Math.sin(t * 10));
        l = [90 - clap * 36, 76];
        r = [110 + clap * 36, 76];
        cup = 0;
        hop = Math.abs(Math.sin(t * 8)) * 9;
        mouth = "laugh";
        shut = 2;
      } else if (s.act === "change") {
        sx = Math.cos(k * Math.PI * 6);
        hop = Math.sin(k * Math.PI) * 26;
        shut = 2;
        mouth = "laugh";
        l = [34, 150];
        r = [166, 150];
      } else if (s.act === "pose") {
        mouth = "laugh";
        tilt = Math.sin(t * 4) * 5;
        lean = Math.sin(t * 3.2) * 3;
        if (worn === "work") {
          l = [22, 168 + Math.sin(t * 7) * 6]; // briefcase up, cheers with the coffee
          r = [152, 112 + Math.sin(t * 7) * 4];
        } else if (worn === "luxury") {
          r = [146, 98]; // a finger to the frame
          l = [28, 184];
          mouth = "smile";
          tilt = -6;
        } else if (worn === "casual") {
          l = [26, 180];
          r = [174, 180];
          hop = Math.abs(Math.sin(t * 7)) * 12 * (1 - k);
          shut = 2;
        } else {
          l = [30, 196 + Math.sin(t * 6) * 6];
          r = [172, 182 - Math.sin(t * 6) * 6];
          hop = Math.abs(Math.sin(t * 6)) * 4;
        }
      } else if (s.act === "swing") {
        // one swing too many: the briefcase flies open and the papers get away
        l = [58 - Math.sin(k * Math.PI) * 40, 232 - Math.sin(k * Math.PI) * 120];
        if (k > 0.3) {
          papers = (k - 0.3) / 0.7;
          mouth = "o";
          brow = -7;
          tilt = -7;
        } else mouth = "laugh";
      } else if (s.act === "rush") {
        // late for the meeting
        const step = Math.sin(t * 13);
        l = [46 + step * 22, 220];
        r = [140, 180 + step * 6];
        hop = Math.abs(step) * 8;
        lean = -6;
        brow = 3;
        mouth = "o";
      } else if (s.act === "dance") {
        const beat = Math.sin(t * 8);
        l = [34, 170 - beat * 60];
        r = [166, 170 + beat * 60];
        hop = Math.abs(beat) * 8;
        lean = beat * 4;
        tilt = beat * 7;
        shut = 2;
        mouth = "laugh";
      } else if (s.act === "twirl") {
        const spin = Math.max(0, Math.min(1, (k - 0.15) / 0.7));
        sx = Math.cos(spin * Math.PI * 4);
        l = [24, 188];
        r = [176, 188];
        mouth = "laugh";
        shut = 2;
      } else if (s.act === "watch") {
        r = [96, 178];
        tilt = 8;
        brow = k > 0.55 ? -6 : 0;
        mouth = k > 0.55 ? "o" : "smile";
      } else if (s.act === "shades") {
        // peek over the top of the glasses
        r = [144, 100];
        peek = k > 0.25 && k < 0.8 ? 11 : 0;
        tilt = peek ? 7 : -4;
        brow = peek ? -5 : 0;
      } else if (s.act === "flaunt") {
        l = [22, 170 + Math.sin(t * 5) * 8];
        r = [118, 214];
        tilt = -7;
        lean = Math.sin(t * 3) * 3;
        shut = 2;
      }

      // ease towards it
      const ease = 1 - Math.exp(-dt * (s.act === "shocked" || s.act === "throw" || s.act === "swing" || s.act === "rush" || s.act === "dance" ? 16 : 8));
      for (const side of ["l", "r"] as const) {
        const want = side === "l" ? l : r;
        const h = s.hand[side];
        h[0] += (want[0] - h[0]) * ease;
        h[1] += (want[1] - h[1]) * ease;
        const { elbow, hand } = solve(side, h);
        const d = `M${SHOULDER[side][0]} ${SHOULDER[side][1]} L${elbow[0].toFixed(1)} ${elbow[1].toFixed(1)} L${hand[0].toFixed(1)} ${hand[1].toFixed(1)}`;
        for (const part of ["o", "f", "h"]) set(`arm-${side}-${part}`, "d", d);
        set(`hand-${side}`, "transform", `translate(${hand[0].toFixed(1)} ${hand[1].toFixed(1)})`);
        // the short sleeve of a t-shirt, and a watch on the wrist
        const [ax, ay] = SHOULDER[side];
        set(`arm-${side}-s`, "d", `M${ax} ${ay} L${(ax + (elbow[0] - ax) * 0.62).toFixed(1)} ${(ay + (elbow[1] - ay) * 0.62).toFixed(1)}`);
        if (side === "r") {
          const a = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]);
          set("watch", "transform", `translate(${(hand[0] - Math.cos(a) * 14).toFixed(1)} ${(hand[1] - Math.sin(a) * 14).toFixed(1)}) rotate(${((a * 180) / Math.PI).toFixed(1)})`);
        }
      }
      set("cup", "opacity", cup);
      s.turn += (turn - s.turn) * (1 - Math.exp(-dt * 14));

      // eyes follow the pointer, and the head turns a little after them
      const p = s.pointer;
      const want: Pt = p ? [Math.max(-1, Math.min(1, (p[0] - 100) / 220)), Math.max(-1, Math.min(1, (p[1] - 90) / 220))] : [Math.sin(time * 0.5) * 0.4, 0];
      if (s.act === "catch") want[1] = -1;
      s.gaze[0] += (want[0] - s.gaze[0]) * (1 - Math.exp(-dt * 6));
      s.gaze[1] += (want[1] - s.gaze[1]) * (1 - Math.exp(-dt * 6));
      s.blink -= dt;
      if (s.blink < -0.14) s.blink = 1.6 + Math.random() * 3.4;
      const lid = shut || (s.blink < 0 ? 1 : 0);

      const face = Math.max(-1, Math.min(1, s.turn)) + s.gaze[0] * 0.3;
      const away = s.turn > 1.45 ? 1 : 0; // 1 = we see the back of the head (a clean swap: a cross-fade looks ghostly)
      set("face", "transform", `translate(${(face * 17).toFixed(2)} ${(s.gaze[1] * 3).toFixed(2)})`);
      set("face", "opacity", 1 - away);
      set("fringe", "transform", `translate(${(face * 7).toFixed(2)} 0)`);
      set("fringe", "opacity", 1 - away);
      set("backhead", "opacity", away);
      set("iris", "transform", `translate(${(s.gaze[0] * 3.4).toFixed(2)} ${(s.gaze[1] * 3).toFixed(2)})`);
      set("eyes", "opacity", lid ? 0 : 1);
      set("lids", "opacity", lid === 1 ? 1 : 0);
      set("happy", "opacity", lid === 2 ? 1 : 0);
      for (const m of ["smile", "o", "laugh"]) set(`m-${m}`, "opacity", m === mouth ? 1 : 0);
      set("brows", "transform", `translate(0 ${brow})`);
      set("head", "transform", `rotate(${tilt.toFixed(2)} 100 138)`);
      set("torso", "transform", `translate(0 ${(-breathe * 0.8).toFixed(2)})`);
      const wide = Math.abs(sx) < 0.08 ? 0.08 : sx;
      set("all", "transform", `translate(0 ${-hop}) rotate(${lean.toFixed(2)} 100 332) translate(100 0) scale(${wide.toFixed(3)} 1) translate(-100 0)`);
      set("shades", "transform", `translate(0 ${peek})`);
      set("papers", "opacity", papers < 0 ? 0 : 1 - papers * papers);
      for (let i = 0; i < 3; i++) set(`paper-${i}`, "transform", `translate(${20 + i * 26 + Math.sin(papers * 9 + i * 2) * 14} ${110 - papers * (70 + i * 22) + papers * papers * 60}) rotate(${papers * (260 - i * 190)})`);
      set("tail", "transform", `rotate(${(Math.sin(time * 2.4) * 3 + Math.sin(time * 0.41) * 4).toFixed(2)} 84 150)`);
      set("pom", "transform", `translate(${(Math.sin(time * 3.1) * 1.4).toFixed(2)} ${(-hop * 0.5 + Math.sin(time * 4.2)).toFixed(2)})`);
      // breath in the cold
      const puff = (time % 3.4) / 1.5;
      set("breath", "opacity", puff < 1 && away < 0.3 && !still ? Math.sin(puff * Math.PI) * 0.7 : 0);
      set("breath", "transform", `translate(${puff * 26 + face * 17} ${-puff * 8}) scale(${0.6 + puff * 0.8})`);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, [still]);

  const u = `pc-${kind}`;
  const url = (n: string) => `url(#${u}-${n})`;
  const radial = (id: string, stops: string[], cx = 0.34, cy = 0.28, r = 0.8) => (
    <radialGradient id={`${u}-${id}`} cx={cx} cy={cy} r={r}>
      {stops.map((c, i) => (
        <stop key={i} offset={i / (stops.length - 1)} stopColor={c} />
      ))}
    </radialGradient>
  );
  const hand = url(look ? "skin" : "glove");
  const thin = body === "tee";
  const arm = (side: "l" | "r") => (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path ref={reg(`arm-${side}-o`)} stroke={sleeve[2]} strokeWidth={thin ? 18 : 24} />
      <path ref={reg(`arm-${side}-f`)} stroke={sleeve[1]} strokeWidth={thin ? 15 : 20} />
      <path ref={reg(`arm-${side}-h`)} stroke={sleeve[0]} strokeWidth="7" opacity="0.55" transform="translate(-4 -2)" />
      <path ref={reg(`arm-${side}-s`)} stroke={tee} strokeWidth="25" display={thin ? undefined : "none"} />
      {side === "r" && (
        <g ref={reg("watch")} display={look === "luxury" ? undefined : "none"} data-worn="watch">
          <rect x="-4" y="-11.5" width="8" height="23" rx="2" fill="#150f1a" />
          <circle r="7.6" fill="#e8c27a" />
          <circle r="5" fill="#fff" />
          <path d="M0 0 V-3.6 M0 0 H2.8" stroke="#2a1f2e" strokeWidth="1.3" />
        </g>
      )}
      <g ref={reg(`hand-${side}`)}>
        {side === "l" && look === "work" && (
          <g data-worn="briefcase">
            <path d="M-10 10 V0 Q-10 -8 0 -8 Q10 -8 10 0 V10" stroke="#5c3b22" strokeWidth="4.5" />
            <rect x="-27" y="9" width="54" height="38" rx="6" fill="#b07650" stroke="#5c3b22" strokeWidth="2" />
            <path d="M-27 23 H27" stroke="#5c3b22" strokeWidth="2" />
            <rect x="-6" y="18" width="12" height="10" rx="2" fill="#e8c27a" stroke="#9a7434" strokeWidth="1.6" />
          </g>
        )}
        {side === "l" && look === "luxury" && (
          <g data-worn="bag">
            <path d="M-12 14 Q-12 -8 0 -8 Q12 -8 12 14" stroke="#b79f7e" strokeWidth="4.5" />
            <path d="M-22 13 H22 L28 48 Q0 53 -28 48Z" fill="#efe4d2" stroke="#b79f7e" strokeWidth="2" />
            <path d="M-23 23 H23" stroke="#b79f7e" strokeWidth="1.6" />
            <rect x="-6" y="19" width="12" height="11" rx="2.5" fill="#e8c27a" stroke="#9a7434" strokeWidth="1.6" />
          </g>
        )}
        <ellipse rx={look ? 9.5 : 11.5} ry={look ? 10.5 : 12.5} fill={hand} />
        <ellipse cx={side === "l" ? 8 : -8} cy="-3" rx="4.2" ry="6.2" fill={hand} transform={`rotate(${side === "l" ? 30 : -30} ${side === "l" ? 8 : -8} -3)`} />
        {side === "r" && (
          <g ref={reg("cup")} data-cup>
            <path d="M-13 -16 H11 L8 12 H-10Z" fill={url("cup")} />
            <path d="M-12 -7 H10 L9 4 H-11Z" fill="#a8663c" />
            <ellipse cx="-1" cy="-16" rx="13" ry="3.6" fill="#efe9e4" />
            <path d="M-4 -23 q-5 -7 0 -13 q5 -7 0 -13 M5 -22 q-4 -6 0 -11 q4 -6 0 -11" stroke="#fff" strokeWidth="2.4" opacity="0.7" className="wt-steam" />
          </g>
        )}
      </g>
    </g>
  );
  const eyeAt = (x: number) => (
    <g key={x}>
      <ellipse cx={x} cy="94" rx="12.5" ry="13.5" fill={url("white")} />
      <path d={`M${x - 13.5} 90 Q${x} ${woman ? 72 : 76} ${x + 13.5} 90`} fill="none" stroke={P.hair[1]} strokeWidth={woman ? 3.6 : 2.6} strokeLinecap="round" />
      {woman && <path d={x < 100 ? `M${x - 12} 87 l-6 -4 M${x - 9} 83 l-3 -5` : `M${x + 12} 87 l6 -4 M${x + 9} 83 l3 -5`} stroke={P.hair[1]} strokeWidth="2.2" strokeLinecap="round" />}
    </g>
  );

  return (
    <svg ref={svg} viewBox="0 0 200 340" style={{ overflow: "visible", ...style }} aria-hidden>
      <defs>
        {radial("skin", ["#ffe6d2", "#f8c6a2", "#d58e72"], 0.38, 0.3, 0.75)}
        {radial("coat", P.coat, 0.3, 0.2, 0.95)}
        {radial("trench", ["#f0d6b4", "#d8b48c", "#96704c"], 0.3, 0.2, 0.95)}
        {radial("suit", ["#564a62", "#2c2433", "#150f1a"], 0.3, 0.2, 0.95)}
        {radial("dress", ["#ee6172", "#c8283a", "#8a1424"], 0.35, 0.2, 0.95)}
        {radial("beanie", P.beanie)}
        {radial("scarf", [P.scarf[0], P.scarf[1], P.scarf[1]])}
        {radial("hair", P.hair, 0.4, 0.2, 0.9)}
        {radial("glove", P.glove)}
        {radial("boot", P.boot)}
        {radial("white", ["#ffffff", "#f4f1f6", "#c9c0d4"], 0.5, 0.6, 0.65)}
        {radial("iris", ["#b97a45", "#7a4320", "#2c150a"], 0.5, 0.65, 0.6)}
        {radial("blush", ["rgba(240,110,120,.55)", "rgba(240,110,120,0)"], 0.5, 0.5, 0.5)}
        {radial("fur", ["#ffffff", "#efe6dc", "#c9b9ac"])}
        {radial("cup", ["#ffffff", "#f0ebe8", "#c6bdc4"])}
        {radial("shade", ["rgba(50,50,100,.4)", "rgba(50,50,100,0)"], 0.5, 0.5, 0.5)}
      </defs>
      <ellipse cx="102" cy="330" rx="72" ry="10" fill={url("shade")} />
      <g ref={reg("all")}>
        {/* hair behind */}
        {woman && <path d="M52 84 C40 24 160 24 148 84 C164 130 156 164 140 184 C120 172 80 172 60 184 C44 164 36 130 52 84Z" fill={url("hair")} />}
        {/* legs and feet */}
        {shoes === "heels" ? (
          <path d="M80 250 H96 L90 322 H84Z M104 250 H120 L116 322 H110Z" fill={url("skin")} />
        ) : (
          <>
            <path d="M75 250 H97 L95 310 H78Z M103 250 H125 L122 310 H105Z" fill={body === "tee" ? "#5b7fb4" : body === "suit" ? "#2c2433" : P.legs} />
            <path d="M80 258 L82 306 M108 258 L109 306" stroke="#fff" strokeWidth="3" opacity="0.14" fill="none" />
          </>
        )}
        {[68, 103].map((x) => {
          const out = x < 100 ? "translate(24 0) scale(-1 1)" : undefined; // toes point outwards
          return (
            <g key={x} transform={`translate(${x} 0)`}>
              {shoes === "sneakers" && (
                <g transform={out} data-worn="sneakers">
                  <path d="M2 326 V306 Q10 300 20 305 L26 314 Q40 315 42 325 V327 H2Z" fill="#fff" stroke="#6d6480" strokeWidth="1.6" />
                  <path d="M2 325 H42 Q43 334 34 334 H8 Q1 334 2 325Z" fill="#e4deee" stroke="#6d6480" strokeWidth="1.6" />
                  <path d="M17 309 l-5 5 M22 313 l-5 5" stroke="#6d6480" strokeWidth="2" strokeLinecap="round" />
                  <path d="M3 319 Q18 328 34 317" stroke={woman ? "#d94f70" : "#3a63b8"} strokeWidth="4" fill="none" strokeLinecap="round" />
                </g>
              )}
              {shoes === "oxfords" && (
                <g transform={out} data-worn="oxfords">
                  <path d="M6 309 Q16 304 23 312 Q40 316 41 328 Q41 332 36 332 H6 Q2 332 3 322Z" fill="#1d1622" />
                  <path d="M3 332 H40" stroke="#000" strokeWidth="2.6" strokeLinecap="round" />
                  <path d="M10 313 Q18 312 22 318 M27 319 q7 2 9 7" stroke="#fff" strokeWidth="1.8" fill="none" opacity="0.45" strokeLinecap="round" />
                </g>
              )}
              {shoes === "heels" && (
                <g transform={out} data-worn="heels">
                  <path d="M11 316 Q18 314 23 321 Q34 325 39 332 H23 Q19 325 14 324 L13 333 H10 Q8 322 11 316Z" fill="#c8283a" stroke="#8a1424" strokeWidth="1.4" />
                  <path d="M15 318 Q22 321 29 326" stroke="#fff" strokeWidth="1.6" fill="none" opacity="0.6" />
                </g>
              )}
              {shoes === "boots" && (
                <>
                  <path d="M8 300 H30 L31 316 Q34 332 20 332 H2 Q-8 332 -6 322 Q-2 314 8 312Z" fill={url("boot")} />
                  <path d="M-6 328 H30" stroke="#3a2416" strokeWidth="4" strokeLinecap="round" />
                  {woman && <path d="M5 296 q6 -5 11 0 q6 -5 11 0 q7 0 5 8 q-4 6 -11 3 q-5 5 -11 0 q-8 2 -9 -4 q-1 -6 4 -7Z" fill={url("fur")} />}
                </>
              )}
            </g>
          );
        })}
        <g ref={reg("torso")}>
          {body === "coat" && (
            <g data-worn="coat">
              <path d="M66 148 Q80 138 100 138 Q120 138 134 148 L146 176 L150 294 Q100 306 50 294 L54 176Z" fill={url("trench")} />
              <path d="M82 140 L100 200 L118 140Z" fill="#fff6ea" />
              <path d="M96 156 L100 150 L104 156 L103 190 L100 198 L97 190Z" fill="#7a5236" />
              <path d="M82 140 L70 170 L84 174 L100 204 M118 140 L130 170 L116 174 L100 204 M100 204 V298" fill="none" stroke="#96704c" strokeWidth="2.6" strokeLinejoin="round" />
              <path d="M54 222 Q100 232 146 222 L147 236 Q100 246 53 236Z" fill="#8d6340" />
              <rect x="91" y="225" width="18" height="17" rx="3" fill="none" stroke="#e8c27a" strokeWidth="4" />
              {[208, 260].map((y) => [86, 114].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4" fill="#5c3b22" />))}
              <path d="M62 256 l18 6 M138 256 l-18 6" stroke="#96704c" strokeWidth="3" strokeLinecap="round" />
            </g>
          )}
          {body === "suit" && (
            <g data-worn="suit">
              <path d="M76 244 H124 L126 312 H104 L100 266 L96 312 H74Z" fill="#2c2433" />
              <path d="M66 148 Q80 138 100 138 Q120 138 134 148 L144 180 L140 260 Q100 270 60 260 L56 180Z" fill={url("suit")} />
              <path d="M82 140 L100 214 L118 140Z" fill="#fff" />
              <path d="M95 156 L100 150 L105 156 L104 196 L100 206 L96 196Z" fill="#c8283a" />
              <path d="M82 140 L73 174 L85 177 L100 216 M118 140 L127 174 L115 177 L100 216 M100 216 V262" fill="none" stroke="#6a5c78" strokeWidth="2.4" strokeLinejoin="round" />
              <circle cx="100" cy="226" r="4" fill="#e8c27a" />
              <path d="M116 182 h16 l-3 -8 -5 5 -3 -6Z" fill="#fff" />
            </g>
          )}
          {body === "dress" && (
            <g data-worn="dress">
              <path d="M70 148 Q100 164 130 148 L134 170 L120 214 Q146 252 154 296 Q100 310 46 296 Q54 252 80 214 L66 170Z" fill={url("dress")} />
              <path d="M78 141 Q100 168 122 141 Q100 148 78 141Z" fill={url("skin")} />
              <path d="M80 214 Q100 222 120 214" fill="none" stroke="#e8c27a" strokeWidth="5" strokeLinecap="round" />
              <path d="M86 226 Q76 264 64 296 M100 230 V302 M114 226 Q124 264 136 296" fill="none" stroke="#f58a98" strokeWidth="2.6" opacity="0.6" strokeLinecap="round" />
              {([[84, 182], [116, 190], [70, 274], [128, 266], [104, 284]] as Pt[]).map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r="1.8" fill="#fff" className="wt-glow" />
              ))}
            </g>
          )}
          {body === "tee" && (
            <g data-worn="tee">
              <path d="M72 226 H128 L127 312 H104 L100 264 L96 312 H73Z" fill="#5b7fb4" />
              <path d="M66 150 Q80 138 100 138 Q120 138 134 150 L130 232 Q100 240 70 232Z" fill={tee} />
              <path d="M84 140 Q100 160 116 140 Q100 147 84 140Z" fill={url("skin")} />
              <path d="M70 188 H130 M71 200 H129" stroke="#fff" strokeWidth="5" opacity="0.85" />
              <path d="M72 232 Q100 240 128 232" stroke="#3f5c88" strokeWidth="7" fill="none" />
              <path d="M100 238 V266 M80 240 q4 10 14 8 M120 240 q-4 10 -14 8" stroke="#f4d9a8" strokeWidth="1.6" fill="none" strokeDasharray="3 2" />
            </g>
          )}
          {!body && (
            <>
          <path d={woman ? "M62 160 Q68 142 90 140 H110 Q132 142 138 160 L156 270 Q100 286 44 270Z" : "M54 162 Q60 142 88 140 H112 Q140 142 146 162 L152 270 Q100 282 48 270Z"} fill={url("coat")} />
          <path d="M100 160 V278" stroke={P.coat[2]} strokeWidth="2" opacity="0.7" fill="none" />
          <path d="M64 236 q12 4 22 1 M114 237 q10 3 22 -1" stroke={P.coat[2]} strokeWidth="3" strokeLinecap="round" fill="none" />
          {woman && (
            <>
              <path d="M60 208 Q100 220 140 208 L141 219 Q100 232 59 219Z" fill="#6b4126" />
              <rect x="92" y="209" width="17" height="17" rx="4" fill="#e8c27a" stroke="#9a7434" strokeWidth="2" />
            </>
          )}
          {[178, 195, woman ? 244 : 214].map((y) => (
            <g key={y}>
              <circle cx="110" cy={y} r="4.6" fill="#3c2416" />
              <circle cx="108.6" cy={y - 1.6} r="1.4" fill="#fff" opacity="0.7" />
            </g>
          ))}
            </>
          )}
        </g>

        <g ref={reg("head")}>
          <ellipse cx="55" cy="96" rx="8" ry="11" fill={url("skin")} />
          <ellipse cx="145" cy="96" rx="8" ry="11" fill={url("skin")} />
          <path
            d={woman ? "M54 84 C54 42 146 42 146 84 C148 122 126 142 100 142 C74 142 52 122 54 84Z" : "M54 84 C54 42 146 42 146 84 C149 116 136 144 100 144 C64 144 51 116 54 84Z"}
            fill={url("skin")}
          />
          <path d="M55 84 C54 112 70 136 92 141" stroke="#ffd59a" strokeWidth="3" fill="none" opacity="0.7" strokeLinecap="round" />
          <g ref={reg("face")}>
            {!woman && <path d="M66 112 Q76 122 88 118 Q100 114 112 118 Q124 122 134 112 Q128 143 100 143 Q72 143 66 112Z" fill={P.hair[1]} opacity="0.22" />}
            <ellipse cx="68" cy="112" rx="14" ry="9" fill={url("blush")} />
            <ellipse cx="132" cy="112" rx="14" ry="9" fill={url("blush")} />
            <g ref={reg("eyes")}>
              {[79, 121].map(eyeAt)}
              <g ref={reg("iris")}>
                {[79, 121].map((x) => (
                  <g key={x}>
                    <circle cx={x} cy="95" r="8.4" fill={url("iris")} />
                    <circle cx={x} cy="95" r="4.4" fill="#150b08" />
                    <circle cx={x - 3} cy="91" r="3" fill="#fff" />
                    <circle cx={x + 3.2} cy="98.5" r="1.4" fill="#fff" opacity="0.85" />
                  </g>
                ))}
              </g>
            </g>
            <g ref={reg("lids")} opacity="0" fill="none" stroke={P.hair[1]} strokeWidth="3" strokeLinecap="round">
              <path d="M68 95 Q79 103 90 95 M110 95 Q121 103 132 95" />
            </g>
            <g ref={reg("happy")} opacity="0" fill="none" stroke={P.hair[1]} strokeWidth="3.4" strokeLinecap="round">
              <path d="M68 98 Q79 84 90 98 M110 98 Q121 84 132 98" />
            </g>
            <g ref={reg("brows")} fill="none" stroke={P.hair[1]} strokeLinecap="round" strokeWidth={woman ? 3.4 : 5.4}>
              <path d="M66 75 Q78 68 90 73 M110 73 Q122 68 134 75" />
            </g>
            <ellipse cx="101" cy="111" rx="7.5" ry="5.5" fill="#eea588" />
            <ellipse cx="99" cy="108.5" rx="3.4" ry="2.4" fill="#fff" opacity="0.6" />
            <g ref={reg("m-smile")}>
              <path d="M86 122 Q100 133 114 122 Q100 128 86 122Z" fill={woman ? "#c4485c" : "#b0605c"} stroke={woman ? "#c4485c" : "#9c5250"} strokeWidth="2.6" strokeLinejoin="round" />
            </g>
            <g ref={reg("m-o")} opacity="0">
              <ellipse cx="100" cy="126" rx="7" ry="8.4" fill="#6e2230" />
              <ellipse cx="100" cy="131" rx="4.6" ry="3" fill="#e07080" />
            </g>
            <g ref={reg("m-laugh")} opacity="0">
              <path d="M84 120 Q100 124 116 120 Q112 138 100 138 Q88 138 84 120Z" fill="#6e2230" />
              <path d="M87 121.5 Q100 125 113 121.5 L112 126 Q100 129 88 126Z" fill="#fff" />
              <ellipse cx="100" cy="134" rx="8" ry="3.4" fill="#e07080" />
            </g>
            {look === "luxury" && (
              <g ref={reg("shades")} data-worn="glasses">
                <path d="M63 86 Q79 81 95 86 Q95 110 80 110 Q65 110 63 86Z M105 86 Q121 81 137 86 Q135 110 120 110 Q105 110 105 86Z" fill="#171017" opacity="0.94" stroke="#000" strokeWidth="2.4" strokeLinejoin="round" />
                <path d="M95 89 Q100 84 105 89 M63 87 L55 90 M137 87 L145 90" fill="none" stroke="#171017" strokeWidth="3.4" strokeLinecap="round" />
                <path d="M69 91 L79 88 M111 91 L121 88" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.65" />
                <path d="M62 85.5 h7 M131 85.5 h7" stroke="#e8c27a" strokeWidth="3" strokeLinecap="round" />
              </g>
            )}
          </g>
          <g ref={reg("fringe")} fill={url("hair")}>
            {woman ? (
              <path d="M54 88 C52 58 72 50 104 52 C132 52 150 62 147 92 C140 76 132 68 122 66 C106 80 82 82 68 74 C60 76 56 82 54 88Z" />
            ) : (
              <path d="M54 80 C54 56 74 52 100 52 C128 52 148 58 146 80 C136 68 124 66 112 70 C104 60 96 70 86 68 C76 62 62 68 54 80Z" />
            )}
          </g>
          <g ref={reg("backhead")} opacity="0">
            <path d={woman ? "M52 80 C52 40 148 40 148 80 C156 124 146 150 100 154 C54 150 44 124 52 80Z" : "M54 82 C54 42 146 42 146 82 C148 112 132 134 100 136 C68 134 52 112 54 82Z"} fill={url("hair")} />
            <path d="M76 76 Q70 110 78 140 M100 74 V144 M124 76 Q130 110 122 140" stroke="#fff" strokeWidth="2.4" opacity="0.14" fill="none" />
          </g>
          {/* bare-headed in a new look; the beanie comes back with the winter clothes */}
          {look && (
            <g data-bare>
              {woman && <circle cx="100" cy="34" r="19" fill={url("hair")} />}
              <path
                d={woman ? "M50 94 C42 34 74 38 100 40 C146 36 162 60 150 94 C144 68 128 58 104 58 C76 56 60 70 50 94Z" : "M52 88 C44 40 76 34 100 40 C130 24 162 52 148 88 C142 66 128 58 108 60 C84 64 62 64 52 88Z"}
                fill={url("hair")}
              />
              <path d={woman ? "M72 50 Q92 40 116 46 M90 26 Q100 20 110 26" : "M76 48 Q104 34 132 50"} stroke="#fff" strokeWidth="3" fill="none" opacity="0.22" strokeLinecap="round" />
            </g>
          )}
          <g display={look ? "none" : undefined} data-hat>
          <path d="M52 68 C46 4 154 4 148 68Z" fill={url("beanie")} />
          <path d="M72 24 Q66 40 68 58 M88 16 Q84 36 86 56 M112 16 Q116 36 114 56 M128 24 Q134 40 132 58" stroke="#000" strokeWidth="3" opacity="0.13" fill="none" />
          <path d="M49 58 Q100 42 151 58 L150 76 Q100 60 50 76Z" fill={url("beanie")} />
          {Array.from({ length: 13 }, (_, i) => (
            <path key={i} d={`M${57 + i * 7.2} ${66 - Math.sin((i / 12) * Math.PI) * 13} v13`} stroke="#000" strokeWidth="2.4" opacity="0.18" />
          ))}
          <g ref={reg("pom")}>
            <circle cx="100" cy="16" r={woman ? 17 : 9} fill={woman ? url("fur") : url("beanie")} />
            {woman &&
              Array.from({ length: 14 }, (_, i) => <circle key={i} cx={100 + Math.cos(i * 0.45) * 15} cy={16 + Math.sin(i * 0.45) * 15} r="4" fill={url("fur")} />)}
          </g>
          </g>
        </g>

        {/* scarf (put away once they change) */}
        <g display={body ? "none" : undefined}>
        <path d="M68 134 Q100 158 132 134 Q146 144 138 158 Q100 180 62 158 Q54 144 68 134Z" fill={url("scarf")} />
        <path d="M70 148 Q100 168 130 148" stroke={P.stripe} strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.85" />
        <g ref={reg("tail")}>
          <path d="M74 154 L68 224 Q80 230 92 224 L94 160Z" fill={url("scarf")} />
          <path d="M70 204 Q80 208 93 204 M69 213 Q80 217 93 213" stroke={P.stripe} strokeWidth="3.6" fill="none" />
          <path d="M70 226 v8 M76 228 v8 M82 228 v8 M88 227 v8" stroke={P.scarf[1]} strokeWidth="2.4" strokeLinecap="round" />
        </g>
        </g>

        {arm("l")}
        {arm("r")}

        <g ref={reg("breath")} opacity="0" fill="#fff">
          <circle cx="126" cy="128" r="6" />
          <circle cx="135" cy="124" r="8" opacity="0.7" />
          <circle cx="144" cy="130" r="5" opacity="0.6" />
        </g>

        {snow.map((s) => (
          <g key={s.id} transform={`translate(${s.x} ${s.y})`}>
            <g className="wt-stuck">
              <path d="M-20 -4 Q-24 -16 -10 -15 Q-6 -27 6 -18 Q20 -22 18 -8 Q30 0 18 8 Q22 22 7 17 Q2 30 -7 18 Q-22 22 -18 9 Q-30 4 -20 -4Z" fill="#fff" />
              <circle cx="-5" cy="-5" r="8" fill="#f1f5ff" />
              <circle cx="28" cy="-14" r="3.4" fill="#fff" />
              <circle cx="-27" cy="15" r="4.4" fill="#fff" />
              <circle cx="11" cy="30" r="3" fill="#fff" />
            </g>
          </g>
        ))}
      </g>
      <g ref={reg("papers")} opacity="0">
        {[0, 1, 2].map((i) => (
          <g key={i} ref={reg(`paper-${i}`)}>
            <rect x="-11" y="-14" width="22" height="28" rx="2" fill="#fff" stroke="#9a8aa4" strokeWidth="1.2" />
            <path d="M-6 -6 H6 M-6 0 H6 M-6 6 H2" stroke="#b8a1b0" strokeWidth="1.6" />
          </g>
        ))}
      </g>
      {change > 0 && (
        <g key={change} className="wt-whirl" fill="none" stroke="#fff" strokeLinecap="round">
          {([[60, 62], [120, 76], [180, 86], [240, 92], [300, 80]] as Pt[]).map(([y, rx], i) => (
            <ellipse key={y} cx="100" cy={y} rx={rx} ry={rx / 4.5} stroke={i % 2 ? "#dbe6ff" : "#fff"} strokeWidth={i % 2 ? 7 : 10} strokeDasharray={`${rx} ${rx * 0.7} 6 ${rx * 0.5}`} style={{ animationDirection: i % 2 ? "reverse" : "normal" }} />
          ))}
          {([[30, 80], [176, 120], [22, 220], [180, 260], [100, 18]] as Pt[]).map(([x, y]) => (
            <path key={x} transform={`translate(${x} ${y})`} d="M0 -13 Q2 -2 13 0 Q2 2 0 13 Q-2 2 -13 0 Q-2 -2 0 -13Z" fill="#ffd66b" strokeWidth="1.4" />
          ))}
        </g>
      )}
    </svg>
  );
});
