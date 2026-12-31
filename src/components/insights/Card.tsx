import type { ReactNode } from "react";

export function InsightCard({ title, sub, footer, children, testid }: { title: string; sub: string; footer?: ReactNode; children: ReactNode; testid: string }) {
  return (
    <section className="card flex min-w-0 flex-col p-4" data-testid={testid}>
      <h3 className="font-display text-lg leading-tight">{title}</h3>
      <p className="mt-0.5 text-xs text-stone-500">{sub}</p>
      <div className="flex grow flex-col justify-center py-3">{children}</div>
      {footer && <div className="flex justify-center">{footer}</div>}
    </section>
  );
}

/** The small pill at the foot of a card. */
export function Note({ icon, children, onClick }: { icon: string; children: ReactNode; onClick?: () => void }) {
  const cls = "rounded-full border-[1px] border-stone-200 px-3 py-1 text-center text-[11px] text-stone-600";
  const body = (
    <>
      <span aria-hidden>{icon}</span> {children}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} transition hover:border-brand`} style={{ background: "#fff" }}>
      {body}
    </button>
  ) : (
    <p className={cls} style={{ background: "#fff" }}>
      {body}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-2 text-center text-sm text-stone-500">{children}</p>;
}

export interface Slice {
  share: number;
  colour: string;
}

/** Ring segments for a donut centred on (cx, cy), starting at twelve o'clock. */
export function Segments({ parts, cx, cy, r, width }: { parts: Slice[]; cx: number; cy: number; r: number; width: number }) {
  const c = 2 * Math.PI * r;
  const gap = parts.length > 1 ? 1.5 : 0;
  let off = 0;
  return (
    <g transform={`rotate(-90 ${cx} ${cy})`}>
      {parts.map((p, i) => {
        const len = p.share * c;
        const el = <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={p.colour} strokeWidth={width} strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-off} />;
        off += len;
        return el;
      })}
    </g>
  );
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
