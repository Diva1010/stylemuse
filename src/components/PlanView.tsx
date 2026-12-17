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
  const tab = (p: Part, label: string) => (
    <button
      type="button"
      aria-pressed={part === p}
      onClick={() => setPart(p)}
      className={`shrink-0 rounded-full px-4 py-2 text-sm transition ${part === p ? "bg-brand text-white shadow" : "bg-white/80 text-stone-700 shadow-sm"}`}
    >
      {label}
    </button>
  );
  return (
    <section className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="hidden items-center gap-1 font-display text-[2rem] leading-tight md:flex">
            Plan <SparkleIcon className="h-5 w-5 text-gold" />
          </h2>
          <p className="font-display text-sm italic text-stone-500">Plan your week, effortlessly.</p>
        </div>
        <button type="button" aria-label="Calendar" data-testid="calendar-button" aria-expanded={calendar} onClick={() => setCalendar(!calendar)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/80 text-brand shadow-sm">
          <CalendarIcon className="h-5 w-5" />
        </button>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {tab("week", "This week")}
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
        <MonthCalendar settings={settings} onCreateLook={onCreateLook} />
      ) : part === "week" ? (
        <WeekPlanner settings={settings} onSettings={onSettings} onCreateLook={onCreateLook} onOpenInsights={onOpenInsights} />
      ) : (
        <TripsView settings={settings} />
      )}
    </section>
  );
}
