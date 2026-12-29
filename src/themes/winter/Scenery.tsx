import { useMemo } from "react";
import type { Layout } from "./engine";

/** The tall lamp post. Drawn 180 x 430; the lantern hangs at x = 102, the foot is at y = 420. */
export function LampPost({ L }: { L: Layout }) {
  const sc = L.sc;
  return (
    <svg className="absolute" style={{ left: L.lampX, top: L.surfaceY + 16 * sc - 420 * sc, overflow: "visible" }} width={180 * sc} height={430 * sc} viewBox="0 0 180 430">
      <defs>
        <linearGradient id="lp-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#17131f" />
          <stop offset="0.35" stopColor="#6d6480" />
          <stop offset="0.55" stopColor="#3a3449" />
          <stop offset="1" stopColor="#15111c" />
        </linearGradient>
        <radialGradient id="lp-halo">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.85" />
          <stop offset="0.4" stopColor="#ffc766" stopOpacity="0.3" />
          <stop offset="1" stopColor="#ffc766" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="lp-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.42" />
          <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="lp-glass" cx="0.5" cy="0.6" r="0.7">
          <stop offset="0" stopColor="#fffdf0" />
          <stop offset="0.45" stopColor="#ffdf8a" />
          <stop offset="1" stopColor="#e8932e" />
        </radialGradient>
        <filter id="lp-soft" x="-40%" y="-20%" width="180%" height="140%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      <path className="wt-flick" d="M86 112 H118 L190 418 H12Z" fill="url(#lp-cone)" filter="url(#lp-soft)" />
      <circle className="wt-flick" cx="102" cy="86" r="92" fill="url(#lp-halo)" />
      {/* post: stepped base, fluted shaft, rings */}
      <path d="M8 420 L12 402 H48 L52 420Z M14 402 L17 386 H43 L46 402Z" fill="url(#lp-metal)" />
      <path d="M20 386 Q18 340 25 318 H35 Q42 340 40 386Z" fill="url(#lp-metal)" />
      <path d="M25 318 L27 66 H33 L35 318Z" fill="url(#lp-metal)" />
      <path d="M28.5 312 L29.4 72 M31.6 312 L31 72" stroke="#0e0b14" strokeWidth="0.8" opacity="0.7" />
      {[384, 316, 232, 92, 66].map((y) => (
        <rect key={y} x={y > 300 ? 18 : 22} y={y} width={y > 300 ? 24 : 16} height="7" rx="3.5" fill="url(#lp-metal)" />
      ))}
      <circle cx="30" cy="54" r="7" fill="url(#lp-metal)" />
      <path d="M30 48 L30 36" stroke="#2a2436" strokeWidth="3" />
      {/* scrolled bracket */}
      <g fill="none" stroke="#2a2436" strokeLinecap="round">
        <path d="M31 72 C34 30 78 22 102 44" strokeWidth="5.5" />
        <path d="M33 108 C50 100 60 72 76 46 C82 36 92 40 88 48 C85 54 78 50 81 46" strokeWidth="3" />
        <path d="M31 74 C44 76 52 66 46 58 C41 52 34 60 40 63" strokeWidth="2.4" />
      </g>
      {/* lantern */}
      <path d="M102 44 V54" stroke="#2a2436" strokeWidth="3" />
      <path d="M74 70 L90 56 Q102 50 114 56 L130 70Z" fill="url(#lp-metal)" />
      <path d="M80 70 H124 L116 112 H88Z" fill="url(#lp-glass)" />
      <path d="M80 70 L88 112 M124 70 L116 112 M94 70 L97 112 M110 70 L107 112 M80 70 H124" stroke="#241d30" strokeWidth="2.6" fill="none" />
      <path d="M84 112 H120 L112 121 H92Z" fill="url(#lp-metal)" />
      <circle cx="102" cy="125" r="4" fill="#2a2436" />
      <ellipse className="wt-flick" cx="102" cy="94" rx="5" ry="10" fill="#fff" opacity="0.9" />
      {/* snow resting on it */}
      <path d="M73 70 Q80 58 90 56 Q102 46 114 56 Q126 60 131 70 Q120 64 112 68 Q102 58 92 68 Q84 64 73 70Z" fill="#fff" />
      <path d="M22 67 q8 -9 16 0 q-8 -3 -16 0Z M36 48 Q60 24 92 36 Q66 32 44 48Z" fill="#fff" />
      <path d="M2 422 Q12 396 30 408 Q50 394 60 422Z" fill="#fff" />
    </svg>
  );
}

/** A snowy fir at the right-hand end of the lights. Drawn 160 x 250, trunk foot at y = 244. */
export function Fir({ x, ground, sc }: { x: number; ground: number; sc: number }) {
  const tiers = [
    [40, 92, 30],
    [70, 130, 46],
    [104, 172, 58],
    [142, 218, 70],
  ];
  return (
    <svg className="absolute" style={{ left: x - 80 * sc, top: ground - 236 * sc, overflow: "visible" }} width={160 * sc} height={250 * sc} viewBox="0 0 160 250">
      <defs>
        <linearGradient id="fir-g" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4f7d6c" />
          <stop offset="0.5" stopColor="#2e5750" />
          <stop offset="1" stopColor="#1b3a3e" />
        </linearGradient>
      </defs>
      <rect x="72" y="208" width="16" height="36" rx="4" fill="#5a3b2c" />
      {[...tiers].reverse().map(([top, bottom, w]) => (
        <g key={top}>
          <path d={`M80 ${top - 20} Q${80 + w * 0.5} ${bottom - 30} ${80 + w} ${bottom} Q${80 + w * 0.5} ${bottom - 10} 80 ${bottom - 2} Q${80 - w * 0.5} ${bottom - 10} ${80 - w} ${bottom} Q${80 - w * 0.5} ${bottom - 30} 80 ${top - 20}Z`} fill="url(#fir-g)" />
          <path d={`M80 ${top - 20} Q${80 + w * 0.2} ${top + (bottom - top) * 0.25} ${80 + w * 0.34} ${top + (bottom - top) * 0.45} q${-w * 0.14} -5 ${-w * 0.24} 2 q${-w * 0.12} -8 ${-w * 0.24} -1 q${-w * 0.1} -5 ${-w * 0.2} 1 Q${80 - w * 0.2} ${top + (bottom - top) * 0.25} 80 ${top - 20}Z`} fill="#f4f7ff" />
          <path d={`M${80 - w} ${bottom} q${w * 0.18} -9 ${w * 0.34} -7 M${80 + w} ${bottom} q${-w * 0.18} -9 ${-w * 0.34} -7`} stroke="#f4f7ff" strokeWidth="5" strokeLinecap="round" fill="none" />
        </g>
      ))}
    </svg>
  );
}

/** Warm fairy lights: a thin twisted wire hung in two swags from the lamp to the fir, with a few turns around the tree. */
/** `gap` is the page's column: the long string passes out of sight behind it, so it never runs under text or see-through tiles. */
export function FairyLights({ L, gap }: { L: Layout; gap: [number, number] | null }) {
  const sc = L.sc;
  const { wires, bulbs } = useMemo(() => {
    const start = { x: L.lampX + 30 * sc, y: L.surfaceY - 312 * sc };
    const end = { x: L.treeX, y: L.surfaceY - 205 * sc };
    const hooks = [start, end];
    const wires: { d: string; long: boolean }[] = [];
    const bulbs: { x: number; y: number; a: number; d: number; dur: number; long: boolean }[] = [];
    const strand = (pt: (t: number) => [number, number], len: number, long = false) => {
      const n = Math.max(12, Math.floor(len / 5));
      for (const phase of [0, Math.PI]) {
        let d = "";
        for (let i = 0; i <= n; i++) {
          const [x, y] = pt(i / n);
          d += `${i ? "L" : "M"}${x.toFixed(1)} ${(y + Math.sin(i * 0.9 + phase) * 1.3 * sc).toFixed(1)} `;
        }
        wires.push({ d, long });
      }
      const count = Math.floor(len / (25 * sc));
      for (let i = 1; i < count; i++) {
        const [x, y] = pt(i / count);
        const k = bulbs.length;
        bulbs.push({ x, y, a: Math.sin(k * 2.7) * 38, d: -((k * 0.23) % 3.4), dur: 2.4 + (k % 5) * 0.35, long });
      }
    };
    for (let h = 0; h < hooks.length - 1; h++) {
      const a = hooks[h];
      const b = hooks[h + 1];
      const sag = Math.min(110 * sc, 26 + Math.abs(b.x - a.x) * 0.09);
      const mid = { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + sag };
      strand((t) => [(1 - t) ** 2 * a.x + 2 * (1 - t) * t * mid.x + t * t * b.x, (1 - t) ** 2 * a.y + 2 * (1 - t) * t * mid.y + t * t * b.y], Math.hypot(b.x - a.x, b.y - a.y) + sag, true);
    }
    // around the fir
    for (const [y, w] of [
      [-168, 24],
      [-122, 36],
      [-76, 48],
      [-34, 58],
    ]) {
      const cy = L.surfaceY + y * sc;
      strand((t) => [L.treeX - w * sc + t * w * 2 * sc, cy + Math.sin(t * Math.PI) * 13 * sc + (t - 0.5) * 10 * sc], w * 2.3 * sc);
    }
    return { wires, bulbs };
  }, [L.lampX, L.surfaceY, L.treeX, L.W, sc]);

  return (
    <svg className="absolute left-0 top-0" width={L.W} height={L.H} style={{ overflow: "visible" }}>
      <defs>
        <radialGradient id="fl-glow">
          <stop offset="0" stopColor="#ffd56b" stopOpacity="0.9" />
          <stop offset="0.3" stopColor="#ffb73d" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ffa01f" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="fl-bulb" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.4" stopColor="#ffeaa6" />
          <stop offset="1" stopColor="#ffa726" />
        </radialGradient>
      </defs>
      {gap && (
        <mask id="fl-behind" maskUnits="userSpaceOnUse" x={0} y={0} width={L.W} height={L.H}>
          <rect width={L.W} height={L.H} fill="#fff" />
          <rect x={gap[0] - 4} width={gap[1] - gap[0] + 8} height={L.H} fill="#000" />
        </mask>
      )}
      {[true, false].map((long) => (
        <g key={String(long)} data-strand={long ? "long" : "fir"} mask={long && gap ? "url(#fl-behind)" : undefined}>
          {wires.filter((w) => w.long === long).map((w, i) => (
            <path key={i} d={w.d} fill="none" stroke="#2f3b33" strokeWidth={0.9 * sc} opacity="0.85" />
          ))}
          {bulbs.filter((b) => b.long === long).map((b, i) => (
            <g key={i} transform={`translate(${b.x} ${b.y}) rotate(${b.a})`}>
          <circle className="wt-glow" cy={6 * sc} r={17 * sc} fill="url(#fl-glow)" style={{ animationDelay: `${b.d}s`, animationDuration: `${b.dur}s` }} />
          <rect x={-1.5 * sc} y={-0.5} width={3 * sc} height={3.4 * sc} rx={sc} fill="#3c4a40" />
          <path d={`M0 ${2.6 * sc} C${3.6 * sc} ${4 * sc} ${3.2 * sc} ${9 * sc} 0 ${11 * sc} C${-3.2 * sc} ${9 * sc} ${-3.6 * sc} ${4 * sc} 0 ${2.6 * sc}Z`} fill="url(#fl-bulb)" />
            </g>
          ))}
        </g>
      ))}
    </svg>
  );
}

/** A robin on the lamp's bracket. It takes off when snowballs start flying, then comes back. */
export function Robin({ L, away }: { L: Layout; away: boolean }) {
  const sc = L.sc;
  return (
    <svg className={`absolute ${away ? "wt-flee" : ""}`} style={{ left: L.lampX + 40 * sc, top: L.surfaceY - 408 * sc, overflow: "visible" }} width={34 * sc} height={30 * sc} viewBox="0 0 34 30">
      <defs>
        <radialGradient id="rb-body" cx="0.4" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#9a7f72" />
          <stop offset="1" stopColor="#4a352f" />
        </radialGradient>
      </defs>
      <g className="wt-peck">
        <path d="M4 16 L-4 11 L3 21Z" fill="#4a352f" />
        <ellipse cx="14" cy="18" rx="12" ry="9.5" fill="url(#rb-body)" />
        <ellipse cx="19" cy="20" rx="7.6" ry="7" fill="#e8743b" />
        <circle cx="23" cy="10" r="7" fill="url(#rb-body)" />
        <circle cx="25" cy="8.6" r="1.7" fill="#120c0a" />
        <circle cx="25.6" cy="8" r="0.6" fill="#fff" />
        <path d="M29 10 L34.5 11.5 L29 13.4Z" fill="#e3a33a" />
        <path className="wt-wing" d="M7 14 Q17 10 21 18 Q13 24 7 14Z" fill="#5d453c" />
      </g>
      <path d="M13 27 v4 M19 27 v4" stroke="#3a2a22" strokeWidth="1.4" />
    </svg>
  );
}
