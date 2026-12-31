import type { ReactNode } from "react";
import { CheckIcon } from "../icons";

export const PLUM = "#5c2347";
/** Like `inputCls` without `.card`, so no snow settles on a field. */
export const FIELD = "w-full rounded-lg border-[1px] border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15";
export const PRIMARY = "rounded-lg bg-[#5c2347] px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-[#4a1b39]";

/** A plain white box inside a settings panel. Not a `.card`: the panel around it is the card. */
export function Box({ title, sub, children, testid }: { title: string; sub?: ReactNode; children: ReactNode; testid?: string }) {
  return (
    <div className="space-y-2 rounded-xl border-[1px] border-stone-200 p-3 shadow-sm" style={{ background: "rgba(255,255,255,.88)" }} data-testid={testid}>
      <div>
        <h4 className="text-sm font-semibold leading-tight">{title}</h4>
        {sub && <p className="text-xs text-stone-500">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-full border-[1px] px-3 py-1 text-xs transition ${active ? "border-transparent text-white shadow-sm" : "border-stone-300 text-stone-700 hover:border-lavender"}`}
      style={{ background: active ? PLUM : "#fff", borderColor: active ? PLUM : "#d9c9d6" }}
    >
      {active && <CheckIcon className="h-3 w-3" />}
      {children}
    </button>
  );
}
