import { useState } from "react";
import type { Settings } from "../types";
import { CalendarBar } from "./CalendarBar";
import { CalendarIcon, SparkleIcon } from "./icons";
import { PhotoLog } from "./PhotoLog";
import { TripsView } from "./TripsView";
import { MonthCalendar } from "./MonthCalendar";
import { WeekPlanner } from "./WeekPlanner";
import { localDate } from "../lib/wear";

type Part = "week" | "month" | "trips" | "photo";

export function PlanView({
  settings,
  onSettings,
  onOpenSettings,
  onCreateLook,
  onOpenInsights,
}: {
  settings: Settings;
  onSettings?: (s: Settings) => void;
  onOpenSettings?: () => void;
  onCreateLook?: (date: string, occasion: string) => void;
  onOpenInsights?: () => void;
}) {
  const [part, setPart] = useState<Part>("week");
  const [calendar, setCalendar] = useState(false);
  const [actionSlot, setActionSlot] = useState<HTMLDivElement | null>(null);
  const tab = (p: Part, label: string, icon?: boolean) => (
    <button
      type="button"
      aria-pressed={part === p}
      onClick={() => setPart(p)}
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm transition ${part === p ? "bg-brand-dark text-white shadow" : "bg-white/80 text-stone-700 shadow-sm"}`}
    >
      {icon && <CalendarIcon className="h-4 w-4" />}
      {label}
    </button>
  );
  return (
    <section className={`lg:mx-auto ${part === "month" ? "mc-page space-y-2 md:space-y-4" : "space-y-4"} ${part === "month" || part === "trips" ? "lg:max-w-[62rem]" : "lg:max-w-4xl"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1 font-display text-[1.75rem] leading-tight md:text-[2rem]">
            Plan <SparkleIcon className="h-5 w-5 text-gold" />
          </h2>
          <p className="font-display text-[11px] italic text-stone-500 md:text-sm">
            Plan your {part === "month" ? "month" : part === "trips" ? "trip" : "week"}, effortlessly.<span className="hidden sm:inline"> {part === "trips" ? "Build your capsule suitcase." : "Auto-dress for the forecast."}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div ref={setActionSlot} />
          <button type="button" aria-label="Calendar" data-testid="calendar-button" aria-expanded={calendar} onClick={() => setCalendar(!calendar)} className={`h-11 w-11 items-center justify-center rounded-xl bg-white/80 text-brand shadow-sm ${part === "month" ? "hidden md:flex" : "flex"}`}>
            <CalendarIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {tab("week", "This week", true)}
        {tab("month", "Month")}
        {tab("trips", "Trips & packing")}
        {tab("photo", "Log from photo")}
      </div>
      {calendar && (
        <div className="space-y-3" data-testid="calendar-sheet">
          <CalendarBar settings={settings} today={localDate()} onSettings={onSettings} onOpenSettings={onOpenSettings} />
        </div>
      )}
      {part === "photo" ? (
        <PhotoLog settings={settings} />
      ) : part === "month" ? (
        <MonthCalendar actionSlot={actionSlot} settings={settings} onCreateLook={onCreateLook} />
      ) : part === "week" ? (
        <WeekPlanner actionSlot={actionSlot} settings={settings} onSettings={onSettings} onCreateLook={onCreateLook} onOpenInsights={onOpenInsights} />
      ) : (
        <TripsView settings={settings} />
      )}
    </section>
  );
}
