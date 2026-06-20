"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

const CalendarComponent = dynamic(() => import("./CalendarComponent"), {
  ssr: false,
  loading: () => (
    <div className="flex-1 flex items-center justify-center min-h-[480px] bg-white/70 dark:bg-zinc-900/70 border border-zinc-200/60 dark:border-zinc-800/60 rounded-2xl sm:rounded-3xl shadow-sm">
      <div className="flex flex-col items-center gap-3 text-zinc-400">
        <Loader2 className="h-7 w-7 animate-spin" />
        <span className="text-sm font-medium">Loading calendar…</span>
      </div>
    </div>
  ),
});

export default function CalendarClient() {
  const [eventCount, setEventCount] = useState<number | null>(null);

  return (
    <div className="flex flex-col gap-4 sm:gap-8 pb-1">
      <div className="flex flex-col gap-2 sm:gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
            Calendar
          </h1>
          <p className="hidden sm:block text-zinc-500 dark:text-zinc-400 text-sm leading-relaxed max-w-xl">
            Tap a day to see its events or create a new one. In month view, each cell shows how many
            events are scheduled.
          </p>
          <p className="sm:hidden text-zinc-500 dark:text-zinc-400 text-xs">
            Tap a day to view or add events.
          </p>
          {eventCount !== null && (
            <span className="inline-flex items-center rounded-full bg-zinc-100 dark:bg-zinc-800/80 px-2.5 py-0.5 sm:px-3 sm:py-1 text-[11px] sm:text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {eventCount} event{eventCount !== 1 ? "s" : ""} loaded
            </span>
          )}
        </div>
      </div>

      <CalendarComponent onEventCountChange={setEventCount} />
    </div>
  );
}
