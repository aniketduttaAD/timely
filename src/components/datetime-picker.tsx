"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { CalendarIcon, X } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type DateTimePickerProps = {
  value?: Date | null;
  onChange: (value: Date | null) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  size?: "sm" | "md";
  align?: "start" | "center" | "end";
};

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

function formatDisplay(value: Date, compact?: boolean): string {
  if (compact) {
    return format(value, "MMM d · h:mm a");
  }
  return format(value, "MMM d, yyyy · h:mm a");
}

export function DateTimePicker({
  value,
  onChange,
  disabled,
  placeholder = "Pick date & time",
  className,
  size = "md",
  align = "start",
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false);

  const selectedDate = value ?? undefined;
  const hour = value?.getHours() ?? 9;
  const minute = value?.getMinutes() ?? 0;

  const minuteValue = useMemo(() => {
    return MINUTES.reduce((prev, curr) =>
      Math.abs(curr - minute) < Math.abs(prev - minute) ? curr : prev
    );
  }, [minute]);

  const updateDatePart = (date: Date | undefined) => {
    if (!date) {
      onChange(null);
      return;
    }
    const next = new Date(date);
    next.setHours(hour, minuteValue, 0, 0);
    onChange(next);
  };

  const updateTime = (h: number, m: number) => {
    const base = value ? new Date(value) : new Date();
    if (!value) {
      base.setHours(0, 0, 0, 0);
    }
    base.setHours(h, m, 0, 0);
    onChange(base);
  };

  const isSm = size === "sm";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 font-medium text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/80 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shrink-0 max-w-full",
          isSm ? "h-8 px-2 text-xs" : "h-10 px-3 text-sm",
          className
        )}
      >
        <CalendarIcon className={cn("shrink-0 text-zinc-400", isSm ? "h-3.5 w-3.5" : "h-4 w-4")} />
        <span className="truncate">{value ? formatDisplay(value, isSm) : placeholder}</span>
        {value && !disabled && (
          <span
            role="button"
            tabIndex={0}
            className="shrink-0 rounded p-0.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onChange(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.stopPropagation();
                e.preventDefault();
                onChange(null);
              }
            }}
            aria-label="Clear date"
          >
            <X className={isSm ? "h-3 w-3" : "h-3.5 w-3.5"} />
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align={align} className="w-auto p-0 gap-0 overflow-hidden">
        <Calendar mode="single" selected={selectedDate} onSelect={updateDatePart} autoFocus />
        <div className="border-t border-zinc-100 dark:border-zinc-800 px-3 py-2.5 flex items-center gap-2">
          <span className="text-xs font-medium text-zinc-500 shrink-0">Time</span>
          <select
            value={hour}
            onChange={(e) => updateTime(Number(e.target.value), minuteValue)}
            className="h-8 flex-1 min-w-0 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 px-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-zinc-300 dark:focus:ring-zinc-600 cursor-pointer"
          >
            {HOURS.map((h) => (
              <option key={h} value={h}>
                {format(new Date(2000, 0, 1, h), "h a")}
              </option>
            ))}
          </select>
          <select
            value={minuteValue}
            onChange={(e) => updateTime(hour, Number(e.target.value))}
            className="h-8 w-16 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 px-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-zinc-300 dark:focus:ring-zinc-600 cursor-pointer"
          >
            {MINUTES.map((m) => (
              <option key={m} value={m}>
                {String(m).padStart(2, "0")}
              </option>
            ))}
          </select>
        </div>
        <div className="border-t border-zinc-100 dark:border-zinc-800 p-2 flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-xs cursor-pointer"
            onClick={() => setOpen(false)}
          >
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function parseDateTimeLocalString(value: string): Date {
  const [datePart, timePart] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hours, minutes] = timePart.split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

export function toDateTimeLocalString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}
