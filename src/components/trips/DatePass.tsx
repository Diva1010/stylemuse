import { returnDate, tripLength } from "../../lib/tripview";

const shown = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "2-digit", year: "numeric" });

function Stub({ label, date, min, right, onPick }: { label: string; date: string; min?: string; right?: boolean; onPick: (d: string) => void }) {
  return (
    <label className={`relative block shrink-0 cursor-pointer px-2.5 py-2 ${right ? "text-right" : ""}`}>
      <span className="block text-[11px] text-stone-500">{label}</span>
      <span className="block whitespace-nowrap text-sm font-semibold" data-testid={`pass-${label.toLowerCase()}`}>{shown(date)}</span>
      {/* the real date control, invisible over the ticket stub */}
      <input
        type="date"
        aria-label={label}
        value={date}
        min={min}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker();
          } catch {
            /* already open, or not supported: typing still works */
          }
        }}
        onChange={(e) => /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && onPick(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

/** Trip dates as a boarding pass. `flight` changes whenever the plane should fly its arc again. */
export function DatePass({ start, days, flight, onChange }: { start: string; days: number; flight: string; onChange: (start: string, days: number) => void }) {
  const end = returnDate(start, days);
  const step = "flex h-5 w-5 items-center justify-center rounded-full text-sm leading-none text-stone-500 hover:bg-lavender/60";
  return (
    <div className="tp-pass flex items-stretch rounded-xl" data-testid="date-pass">
      <Stub label="Departure" date={start} onPick={(d) => onChange(d, days)} />
      <div className="relative flex min-w-0 grow flex-col items-center justify-end border-x border-dashed border-stone-300 pb-1">
        <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="absolute inset-x-1 top-1 h-5 w-[calc(100%-0.5rem)] text-stone-300" aria-hidden>
          <path d="M2 22 Q50 -2 98 22" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        </svg>
        <span key={flight} className="tp-plane" aria-hidden data-testid="pass-plane">✈</span>
        <span className="flex items-center gap-1">
          <button type="button" aria-label="One day less" className={step} onClick={() => onChange(start, Math.max(1, days - 1))}>−</button>
          <span key={days} className="tp-badge whitespace-nowrap text-xs font-medium" data-testid="pass-days">{days} Day{days === 1 ? "" : "s"}</span>
          <button type="button" aria-label="One day more" className={step} onClick={() => onChange(start, Math.min(30, days + 1))}>+</button>
        </span>
      </div>
      <Stub label="Return" date={end} min={start} right onPick={(d) => onChange(start, tripLength(start, d))} />
    </div>
  );
}
