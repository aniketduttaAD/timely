"use client";

import { useEffect, useState } from "react";
import { CalendarRange, ChevronDown, Loader2, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type TaskEventOption = {
  id: string;
  title: string;
  start?: string | null;
};

type TaskEventPickerProps = {
  value: string | null;
  linkedTitle?: string | null;
  upcomingEvents: TaskEventOption[];
  onSelect: (eventId: string | null) => void;
  disabled?: boolean;
  size?: "sm" | "md";
};

function formatEventWhen(start?: string | null): string {
  if (!start) return "";
  return new Date(start).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TaskEventPicker({
  value,
  linkedTitle,
  upcomingEvents,
  onSelect,
  disabled,
  size = "sm",
}: TaskEventPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<TaskEventOption[]>([]);
  const [searching, setSearching] = useState(false);

  const activeSearch = query.trim().length >= 2;

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as {
          results?: { id: string; title: string; start?: string }[];
        };
        setSearchResults(
          (data.results ?? []).map((r) => ({
            id: r.id,
            title: r.title,
            start: r.start,
          }))
        );
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  const baseList = activeSearch ? searchResults : upcomingEvents;

  const merged = [...baseList];
  if (value && !merged.some((e) => e.id === value)) {
    merged.unshift({
      id: value,
      title: linkedTitle || "Linked event",
    });
  }

  const isSm = size === "sm";

  if (disabled) {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-800/50 text-zinc-400 shrink-0",
          isSm ? "h-8 px-2 text-xs max-w-[120px]" : "h-10 px-3 text-sm"
        )}
      >
        <CalendarRange className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">—</span>
      </div>
    );
  }

  if (value) {
    return (
      <div
        className={cn(
          "inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-900/40 bg-blue-50/80 dark:bg-blue-950/20 shrink-0 max-w-full",
          isSm ? "h-8 pl-2 pr-1 text-xs" : "h-10 pl-3 pr-1.5 text-sm"
        )}
      >
        <CalendarRange className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
        <span className="font-medium text-blue-700 dark:text-blue-300 truncate flex-1 min-w-0">
          {linkedTitle || "Linked event"}
        </span>
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="p-1 rounded-md text-blue-500 hover:bg-blue-100 dark:hover:bg-blue-900/40 cursor-pointer shrink-0"
          aria-label="Unlink event"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery("");
          setSearchResults([]);
          setSearching(false);
        }
      }}
    >
      <PopoverTrigger
        className={cn(
          "inline-flex items-center justify-between gap-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 hover:border-zinc-300 dark:hover:border-zinc-700 cursor-pointer shrink-0 max-w-full",
          isSm ? "h-8 px-2 text-xs min-w-[7rem]" : "h-10 px-3 text-sm min-w-[9rem]"
        )}
      >
        <span className="flex items-center gap-1 truncate">
          <CalendarRange className="h-3.5 w-3.5 shrink-0" />
          Link event
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(100vw-2rem,18rem)] p-0 gap-0 overflow-hidden">
        <div className="p-2 border-b border-zinc-100 dark:border-zinc-800">
          <input
            type="text"
            value={query}
            onChange={(e) => {
              const v = e.target.value;
              setQuery(v);
              if (v.trim().length < 2) {
                setSearchResults([]);
                setSearching(false);
              }
            }}
            placeholder="Search events…"
            className="w-full h-8 px-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-300 dark:focus:ring-zinc-600"
          />
        </div>
        <div className="max-h-52 overflow-y-auto py-1">
          {activeSearch && searching && (
            <div className="flex items-center justify-center py-6 text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          )}
          {!(activeSearch && searching) && merged.length === 0 && (
            <p className="px-3 py-4 text-xs text-zinc-400 text-center">
              {activeSearch ? "No matching events." : "No events in the next 30 days."}
            </p>
          )}
          {!(activeSearch && searching) &&
            merged.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => {
                  onSelect(ev.id);
                  setOpen(false);
                  setQuery("");
                }}
                className="w-full text-left px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {ev.title}
                </p>
                {ev.start && (
                  <p className="text-[10px] text-zinc-400 mt-0.5">{formatEventWhen(ev.start)}</p>
                )}
              </button>
            ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
