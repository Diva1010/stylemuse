import { useRef, useState } from "react";

const TIPS = [
  "Pick 2 to 3 shades so most pieces mix with each other.",
  "Layers beat bulk: light layers handle changing temperatures.",
  "One comfortable pair of walking shoes, one dressier pair at most.",
  "Aim for every top to work with at least two bottoms.",
  "Check the forecast two days before and swap a piece or two.",
];

/** One tip at a time: the arrows, the dots or a swipe move on. */
export function Tips() {
  const [n, setN] = useState(0);
  const from = useRef<number | null>(null);
  const go = (d: number) => setN((i) => (i + d + TIPS.length) % TIPS.length);
  const arrow = "flex h-8 w-6 shrink-0 items-center justify-center text-lg text-stone-500";
  return (
    <div
      className="card flex touch-pan-y items-center gap-2 p-3"
      data-testid="packing-tips"
      onPointerDown={(e) => (from.current = e.clientX)}
      onPointerUp={(e) => {
        const d = from.current === null ? 0 : e.clientX - from.current;
        from.current = null;
        if (Math.abs(d) > 40) go(d < 0 ? 1 : -1);
      }}
    >
      <span aria-hidden className="text-xl">💡</span>
      <div className="min-w-0 grow">
        <p className="font-display text-base leading-tight">Packing tip</p>
        <p key={n} className="mc-fade text-xs text-stone-600" data-testid="tip-text" aria-live="polite">{TIPS[n]}</p>
        <p className="mt-1.5 flex gap-1">
          {TIPS.map((t, i) => (
            <button key={t} type="button" aria-label={`Tip ${i + 1} of ${TIPS.length}`} aria-pressed={i === n} onClick={() => setN(i)} className={`h-1.5 rounded-full transition-all ${i === n ? "w-4 bg-brand" : "w-1.5 bg-stone-300"}`} />
          ))}
        </p>
      </div>
      <button type="button" aria-label="Previous tip" onClick={() => go(-1)} className={arrow}>‹</button>
      <button type="button" aria-label="Next tip" onClick={() => go(1)} className={arrow}>›</button>
    </div>
  );
}
