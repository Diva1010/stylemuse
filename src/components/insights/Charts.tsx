import type { ColourShare } from "../../lib/insightscards";
import { swatchColour } from "../../lib/insightsview";
import { cap, pct, Segments } from "./Card";

export function UtilisationRing({ value }: { value: number }) {
  const r = 56;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 140 140" className="h-36 w-36 shrink-0" role="img" aria-label={`${pct(value)} worn`}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="#efe5f0" strokeWidth="11" />
      {value > 0 && <circle cx="70" cy="70" r={r} fill="none" stroke="#6d2b55" strokeWidth="11" strokeLinecap="round" strokeDasharray={`${value * c} ${c}`} transform="rotate(-90 70 70)" />}
      <text x="70" y="72" textAnchor="middle" className="font-display" fontSize="30" fill="#4f1f40">
        {pct(value)}
      </text>
      <text x="70" y="92" textAnchor="middle" fontSize="13" fill="#6b5868">
        Worn
      </text>
    </svg>
  );
}

const VIBE_COLOURS = ["#5c2347", "#9db6d6", "#b88ab0", "#c9a47c", "#9aab8d"];

/** Donut with a name beside each segment. Labels on one side are pushed apart so they never overlap. */
export function VibeDonut({ parts }: { parts: { name: string; share: number }[] }) {
  const cx = 170;
  const cy = 100;
  let acc = 0;
  const labels = parts.map((p, i) => {
    const mid = (acc + p.share / 2) * 2 * Math.PI;
    acc += p.share;
    const right = Math.sin(mid) >= 0;
    return { ...p, i, right, y: cy - Math.cos(mid) * 76, ax: cx + Math.sin(mid) * 70, ay: cy - Math.cos(mid) * 70 };
  });
  for (const side of [true, false]) {
    const col = labels.filter((l) => l.right === side).sort((a, b) => a.y - b.y);
    col.forEach((l, k) => (l.y = Math.max(l.y, k ? col[k - 1].y + 34 : 20)));
    col.reverse().forEach((l, k) => (l.y = Math.min(l.y, k ? col[k - 1].y - 34 : 178)));
  }
  return (
    <svg viewBox="-14 0 368 200" className="w-full" role="img" aria-label={parts.map((p) => `${p.name} ${pct(p.share)}`).join(", ")}>
      <Segments cx={cx} cy={cy} r={52} width={32} parts={parts.map((p, i) => ({ share: p.share, colour: VIBE_COLOURS[i % VIBE_COLOURS.length] }))} />
      {labels.map((l) => {
        const x = l.right ? 252 : 88;
        const name = cap(l.name);
        return (
          <g key={l.name}>
            <polyline points={`${l.ax},${l.ay} ${x + (l.right ? -6 : 6)},${l.y} ${x + (l.right ? -2 : 2)},${l.y}`} fill="none" stroke={VIBE_COLOURS[l.i % VIBE_COLOURS.length]} strokeWidth="1" />
            <text x={x} y={l.y - 1} textAnchor={l.right ? "start" : "end"} fontSize="11.5" fontWeight="600" fill="#2a1f2e">
              <title>{name}</title>
              {name.length > 16 ? `${name.slice(0, 15)}…` : name}
            </text>
            <text x={x} y={l.y + 12} textAnchor={l.right ? "start" : "end"} fontSize="11" fill="#6b5868">
              {pct(l.share)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const dark = (hex: string | null) => {
  if (!hex) return false;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 < 150;
};

export function Palette({ shares }: { shares: ColourShare[] }) {
  const fill = (c: ColourShare) => c.hex ?? swatchColour(c.name);
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 100 100" className="w-[34%] max-w-[9rem] shrink-0" aria-hidden>
        <Segments cx={50} cy={50} r={36} width={24} parts={shares.map((c) => ({ share: c.share / shares.reduce((s, x) => s + x.share, 0), colour: fill(c) }))} />
      </svg>
      <ul className="min-w-0 grow space-y-1.5 text-[11px]">
        {shares.map((c) => (
          <li key={c.name} className="flex items-center gap-1.5">
            <span className="min-w-[4.25rem] grow truncate rounded-full border-[1px] border-black/10 px-2 py-0.5 text-center font-semibold" style={{ background: fill(c), color: dark(c.hex) ? "#fff" : "#2a1f2e" }}>
              {cap(c.name)}
            </span>
            <span className="shrink-0 whitespace-nowrap text-right tabular-nums text-stone-600">
              {c.hex ? `${c.hex} • ` : ""}
              {pct(c.share)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
